import pg from "pg";
import { toCamelCase } from "../util/transform-data.ts";

export interface QueryOptions {
  text: string;
  args?: unknown[];
  camelCase?: boolean;
}

const { Pool, types } = pg;
types.setTypeParser(20, (value: string) => {
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : BigInt(value);
});

export class Client {
  private pool: pg.Pool;

  constructor(config: pg.PoolConfig & { hostname?: string }) {
    this.pool = new Pool({ ...config, host: config.host ?? config.hostname });
  }

  async queryObject<T = Record<string, unknown>>(options: QueryOptions): Promise<{ rows: T[] }> {
    const result = await this.pool.query(options.text, options.args);
    return { rows: (options.camelCase ? result.rows.map(toCamelCase) : result.rows) as T[] };
  }

  createTransaction(_name: string) {
    const pool = this.pool;
    let client: pg.PoolClient | undefined;
    return {
      async begin() {
        client = await pool.connect();
        try { await client.query("BEGIN"); }
        catch (error) { client.release(); client = undefined; throw error; }
      },
      async queryObject<T = Record<string, unknown>>(options: QueryOptions): Promise<{ rows: T[] }> {
        if (!client) throw new Error("Transaction not started");
        const result = await client.query(options.text, options.args);
        return { rows: (options.camelCase ? result.rows.map(toCamelCase) : result.rows) as T[] };
      },
      async commit() {
        if (!client) throw new Error("Transaction not started");
        const active = client;
        try { await active.query("COMMIT"); active.release(); }
        catch (error) { active.release(true); throw error; }
        finally { client = undefined; }
      },
      async rollback() {
        if (!client) return;
        const active = client;
        try { await active.query("ROLLBACK"); active.release(); }
        catch (error) { active.release(true); throw error; }
        finally { client = undefined; }
      },
    };
  }

  async close() { await this.pool.end(); }
}

export type Transaction = ReturnType<Client["createTransaction"]>;
