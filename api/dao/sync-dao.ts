import { Client } from "../infrastructure/mysql-client.ts";
import { filterIgnoredFields, toSnakeCase } from "../util/transform-data.ts";
import { TableConfig } from "./table-config.ts";

export interface SyncAccountContent {
  [table: string]: unknown[];
}

export abstract class AccountSyncDao {
  constructor(
    protected readonly tableConfigs: TableConfig[],
  ) {}

  abstract sync(
    accountId: number,
    payload: SyncAccountContent,
  ): Promise<void>;

  protected formatSyncPayload(
    payload: SyncAccountContent,
  ): SyncAccountContent {
    const configs = Object.fromEntries(
      this.tableConfigs.map((config) => [
        config.table,
        config,
      ]),
    );

    return Object.fromEntries(
      Object.entries(payload).map(([table, rows]) => [
        table,
        rows.map((row) =>
          filterIgnoredFields(
            toSnakeCase(row),
            configs[table]?.ignoredFields ?? [],
          )
        ),
      ]),
    );
  }
}

const syncColumns: Record<string, Set<string>> = {
  bottle: new Set("id account_id wine_id vintage apogee is_favorite price currency other_info buy_location buy_date tasting_taste_comment bottle_size consumed tasting_id selected pdf_path alcohol storage_location".split(" ")),
  county: new Set("id account_id name pref_order".split(" ")),
  f_review: new Set("account_id bottle_id review_id value".split(" ")),
  friend: new Set("id account_id name img_path".split(" ")),
  grape: new Set("id account_id name".split(" ")),
  history_entry: new Set("id account_id date bottle_id tasting_id comment type favorite".split(" ")),
  history_x_friend: new Set("account_id history_entry_id friend_id".split(" ")),
  q_grape: new Set("account_id bottle_id grape_id percentage".split(" ")),
  review: new Set("id account_id contest_name type".split(" ")),
  tag: new Set("id account_id name".split(" ")),
  tag_x_bottle: new Set("account_id tag_id bottle_id".split(" ")),
  tasting: new Set("id account_id date is_midday opportunity done".split(" ")),
  tasting_action: new Set("id account_id type bottle_id done".split(" ")),
  tasting_x_friend: new Set("account_id tasting_id friend_id".split(" ")),
  wine: new Set("id account_id name naming color cuvee is_organic county_id hidden img_path".split(" ")),
};

export class MysqlSyncDao extends AccountSyncDao {
  constructor(private readonly client: Client, configs: TableConfig[]) { super(configs); }

  async sync(accountId: number, payload: SyncAccountContent): Promise<void> {
    const formatted = this.formatSyncPayload(payload);
    const allowed = new Set(this.tableConfigs.map((config) => config.table));
    const tx = this.client.createTransaction("sync_account_content");
    await tx.begin();
    try {
      for (const [table, rows] of Object.entries(formatted)) {
        if (!allowed.has(table)) throw new Error(`Unknown sync table: ${table}`);
        await tx.queryObject({ text: `DELETE FROM \`${table}\` WHERE account_id = ?`, args: [accountId] });
        for (const row of rows) {
          const fields = Object.keys(row as object).filter((field) => syncColumns[table].has(field));
          if (fields.some((field) => !/^[a-z_][a-z0-9_]*$/.test(field))) throw new Error("Invalid column name");
          if (fields.length === 0) continue;
          const values = fields.map((field) => field === "account_id" ? accountId : (row as Record<string, unknown>)[field]);
          await tx.queryObject({
            text: `INSERT INTO \`${table}\` (${fields.map((field) => `\`${field}\``).join(", ")}) VALUES (${fields.map(() => "?").join(", ")})`,
            args: values,
          });
        }
      }
      await tx.commit();
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }
}
