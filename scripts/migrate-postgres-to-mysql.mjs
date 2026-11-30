import pg from "pg";
import mysql from "mysql2/promise";

const tables = [
  "account", "bottle", "county", "f_review", "friend", "grape",
  "history_entry", "history_x_friend", "q_grape", "review", "tasting",
  "tasting_action", "tasting_x_friend", "tag", "tag_x_bottle", "wine",
];
const batchSize = 50;
const mode = process.argv[2];

if (!["--check", "--execute"].includes(mode) || process.argv.length !== 3) {
  console.error("Usage: node scripts/migrate-postgres-to-mysql.mjs --check|--execute");
  process.exitCode = 2;
} else if (!process.env.POSTGRES_URL || !process.env.MYSQL_URL) {
  console.error("POSTGRES_URL and MYSQL_URL are required");
  process.exitCode = 2;
} else {
  await run();
}

function mysqlQuoted(identifier) {
  if (!/^[a-z_][a-z0-9_]*$/.test(identifier)) throw new Error("Invalid SQL identifier");
  return `\`${identifier}\``;
}

function postgresQuoted(identifier) {
  if (!/^[a-z_][a-z0-9_]*$/.test(identifier)) throw new Error("Invalid SQL identifier");
  return `"${identifier}"`;
}

async function run() {
  const source = new pg.Client({ connectionString: process.env.POSTGRES_URL });
  let mysqlConnection;
  let sourceConnected = false;
  let sourceTransaction = false;
  let targetTransaction = false;
  try {
    await source.connect();
    sourceConnected = true;
    mysqlConnection = await mysql.createConnection({
    uri: process.env.MYSQL_URL,
    supportBigNumbers: true,
    bigNumberStrings: true,
    allowPublicKeyRetrieval: process.env.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL === "1",
  });
    await mysqlConnection.query("SET SESSION sql_mode = CONCAT(@@sql_mode, ',STRICT_ALL_TABLES')");
    await mysqlConnection.query("SET SESSION foreign_key_checks = 1");
    await source.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    sourceTransaction = true;

    const plan = [];
    for (const table of tables) {
      const columns = (await source.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`, [table],
      )).rows.map((row) => row.column_name);
      if (columns.length === 0) throw new Error(`Missing PostgreSQL table public.${table}`);
      const [destinationColumns] = await mysqlConnection.execute(
        `SELECT COLUMN_NAME FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = ? ORDER BY ORDINAL_POSITION`, [table],
      );
      const destinationNames = destinationColumns.map((row) => row.COLUMN_NAME);
      if (columns.length !== destinationNames.length || columns.some((column) => !destinationNames.includes(column))) {
        throw new Error(`Column mismatch for ${table}: PostgreSQL [${columns.join(", ")}], MySQL [${destinationNames.join(", ")}]`);
      }
      const primaryKey = table === "account" ? "id" : "_id";
      if (!columns.includes(primaryKey)) throw new Error(`Missing primary key ${table}.${primaryKey}`);
      const sourceCount = Number((await source.query(`SELECT count(*)::text AS count FROM public.${postgresQuoted(table)}`)).rows[0].count);
      const [[{ count: targetCount }]] = await mysqlConnection.execute(`SELECT count(*) AS count FROM ${mysqlQuoted(table)}`);
      if (Number(targetCount) !== 0) throw new Error(`MySQL table ${table} is not empty`);
      plan.push({ table, columns, primaryKey, sourceCount });
      console.log(`${table}: ${sourceCount} rows to copy`);
    }

    const orphanCounts = [];
    for (const { table } of plan) {
      if (table === "account") continue;
      const [[{ hasForeignKey }]] = await mysqlConnection.execute(
        `SELECT count(*) AS hasForeignKey FROM information_schema.key_column_usage
         WHERE table_schema = DATABASE() AND table_name = ?
           AND column_name = 'account_id' AND referenced_table_name = 'account'`, [table],
      );
      if (Number(hasForeignKey) === 0) continue;
      const { rows: [{ count }] } = await source.query(
        `SELECT count(*)::text AS count FROM public.${postgresQuoted(table)} AS content
         LEFT JOIN public.account AS account ON account.id = content.account_id
         WHERE account.id IS NULL`,
      );
      if (Number(count) > 0) orphanCounts.push(`${table}: ${count}`);
    }
    if (orphanCounts.length > 0) {
      throw new Error(`Rows reference missing accounts; MySQL foreign keys would reject them. Counts: ${orphanCounts.join(", ")}`);
    }

    if (mode === "--check") {
      console.log("Preflight passed. No data copied.");
      return;
    }

    await mysqlConnection.beginTransaction();
    targetTransaction = true;
    for (const { table, columns, primaryKey, sourceCount } of plan) {
      let lastKey;
      let copied = 0;
      const mysqlColumns = columns.map(mysqlQuoted).join(", ");
      const postgresColumns = columns.map(postgresQuoted).join(", ");
      while (true) {
        const query = lastKey === undefined
          ? `SELECT ${postgresColumns} FROM public.${postgresQuoted(table)} ORDER BY ${postgresQuoted(primaryKey)} LIMIT $1`
          : `SELECT ${postgresColumns} FROM public.${postgresQuoted(table)} WHERE ${postgresQuoted(primaryKey)} > $1 ORDER BY ${postgresQuoted(primaryKey)} LIMIT $2`;
        const args = lastKey === undefined ? [batchSize] : [lastKey, batchSize];
        const { rows } = await source.query(query, args);
        if (rows.length === 0) break;
        const placeholders = `(${columns.map(() => "?").join(", ")})`;
        const values = rows.flatMap((row) => columns.map((column) => row[column]));
        await mysqlConnection.execute(
          `INSERT INTO ${mysqlQuoted(table)} (${mysqlColumns}) VALUES ${rows.map(() => placeholders).join(", ")}`,
          values,
        );
        copied += rows.length;
        lastKey = rows.at(-1)[primaryKey];
      }
      if (copied !== sourceCount) throw new Error(`Source count changed for ${table}: expected ${sourceCount}, copied ${copied}`);
      const [[{ count: targetCount, maxId }]] = await mysqlConnection.execute(
        `SELECT count(*) AS count, max(${mysqlQuoted(primaryKey)}) AS maxId FROM ${mysqlQuoted(table)}`,
      );
      const [{ max_id: sourceMax }] = (await source.query(
        `SELECT max(${postgresQuoted(primaryKey)})::text AS max_id FROM public.${postgresQuoted(table)}`,
      )).rows;
      if (Number(targetCount) !== sourceCount || String(maxId ?? "") !== String(sourceMax ?? "")) {
        throw new Error(`Verification failed for ${table}: count or maximum primary key differs`);
      }
      console.log(`${table}: copied and verified ${copied} rows`);
    }
    await mysqlConnection.commit();
    targetTransaction = false;
    console.log("Migration committed. Preserve TOKEN_SECRET to retain existing JWT sessions.");
  } catch (error) {
    if (targetTransaction && mysqlConnection) {
      try { await mysqlConnection.rollback(); } catch (rollbackError) { console.error("MySQL rollback failed:", rollbackError.message); }
    }
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (sourceTransaction) {
      try { await source.query("ROLLBACK"); } catch (error) { console.error("PostgreSQL transaction cleanup failed:", error.message); }
    }
    if (sourceConnected) await source.end();
    if (mysqlConnection) await mysqlConnection.end();
  }
}
