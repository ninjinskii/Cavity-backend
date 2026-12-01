import mysql, { type Pool, type PoolConnection, type PoolOptions, type RowDataPacket } from "mysql2/promise";
import { toCamelCase } from "../util/transform-data.ts";

export interface QueryOptions { text: string; args?: unknown[]; camelCase?: boolean; }

export class Client {
  private readonly pool: Pool;
  constructor(config: PoolOptions | string) {
    this.pool = mysql.createPool({
      ...(typeof config === "string" ? { uri: config } : config),
      decimalNumbers: true,
      supportBigNumbers: true,
      bigNumberStrings: false,
      allowPublicKeyRetrieval: process.env.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL === "1",
    });
  }
  async queryObject<T = Record<string, unknown>>(options: QueryOptions): Promise<{ rows: T[] }> {
    const [rows] = await this.pool.execute<RowDataPacket[]>(options.text, (options.args ?? []).map((value) => value === undefined ? null : value) as never[]);
    const resultRows = Array.isArray(rows) ? rows : [];
    return { rows: (options.camelCase ? resultRows.map(toCamelCase) : resultRows) as T[] };
  }
  createTransaction(_name: string) {
    const pool = this.pool;
    let connection: PoolConnection | undefined;
    return {
      async begin() { connection = await pool.getConnection(); try { await connection.beginTransaction(); } catch (error) { connection.release(); connection = undefined; throw error; } },
      async queryObject<T = Record<string, unknown>>(options: QueryOptions): Promise<{ rows: T[] }> {
        if (!connection) throw new Error("Transaction not started");
        const [rows] = await connection.execute<RowDataPacket[]>(options.text, (options.args ?? []).map((value) => value === undefined ? null : value) as never[]);
        const resultRows = Array.isArray(rows) ? rows : [];
        return { rows: (options.camelCase ? resultRows.map(toCamelCase) : resultRows) as T[] };
      },
      async commit() { if (!connection) throw new Error("Transaction not started"); const active = connection; connection = undefined; try { await active.commit(); } finally { active.release(); } },
      async rollback() { if (!connection) return; const active = connection; connection = undefined; try { await active.rollback(); } finally { active.release(); } },
    };
  }
  async close() { await this.pool.end(); }
}
export type Transaction = ReturnType<Client["createTransaction"]>;
