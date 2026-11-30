import * as logger from "../util/logger.ts";
import { Client } from "../infrastructure/mysql-client.ts";
import { toCamelCase, toSnakeCase } from "../util/transform-data.ts";

export interface RestDaoConfig {
  client: Client;
  table: string;
  ignoredFields?: string[];
  booleanFields?: string[];
}

export interface RestDao<T> {
  selectByAccountId(accountId: number): Promise<T[]>;
  insert(objects: T[]): Promise<void>;
  deleteAllForAccount(accountId: number): Promise<void>;
  replaceAllForAccount(accountId: number, objects: T[]): Promise<void>;
}

export function createRestDao<T>(config: RestDaoConfig): RestDao<T> {
  return new MysqlRestDao<T>(config);
}

export interface MysqlRestDaoConfig {
  client: Client;
  table: string;
  ignoredFields?: string[];
  booleanFields?: string[];
}

export class MysqlRestDao<T> implements RestDao<T> {
  private readonly client: Client;
  private readonly table: string;
  private readonly ignoredFields: string[];
  private readonly booleanFields: string[];

  constructor(config: MysqlRestDaoConfig) {
    this.client = config.client;
    this.table = config.table;
    this.ignoredFields = config.ignoredFields || [];
    this.booleanFields = config.booleanFields || [];
  }

  async selectByAccountId(accountId: number): Promise<T[]> {
    const { rows } = await this.client.queryObject<T>({
      args: [accountId],
      camelCase: true,
      text: `SELECT * FROM ${this.table} WHERE account_id = ?;`,
    });

    return rows.map((row) => {
      const result = row as Record<string, unknown>;
      for (const field of this.booleanFields) {
        if (result[field] !== null && result[field] !== undefined) result[field] = Boolean(result[field]);
      }
      return row;
    });
  }

  insert(objects: T[]): Promise<void> {
    const { statement, actualValues } = this.toSqlInsert(objects);
    return this.client.queryObject<T>({
      text: `INSERT INTO ${this.table} ${statement};`,
      args: actualValues,
    }) as Promise<unknown> as Promise<void>;
  }

  deleteAllForAccount(accountId: number): Promise<void> {
    return this.client.queryObject<T>({
      args: [accountId],
      text: `DELETE FROM ${this.table} WHERE account_id = ?;`,
    }) as Promise<unknown> as Promise<void>;
  }

  async replaceAllForAccount(accountId: number, objects: T[]): Promise<void> {
    const transaction = this.client.createTransaction(
      `replace_all_for_account_${accountId}_${this.table}`,
    );

    try {
      await transaction.begin();
      await transaction.queryObject({
        args: [accountId],
        text: `DELETE FROM ${this.table} WHERE account_id = ?;`,
      });

      if (objects.length > 0) {
        const { statement, actualValues } = this.toSqlInsert(objects);
        await transaction.queryObject({
          text: `INSERT INTO ${this.table} ${statement};`,
          args: actualValues,
        });
      }

      await transaction.commit();
    } catch (error) {
      try {
        await transaction.rollback();
      } catch (error) {
        logger.warn("Fail to rollback transaction with error:");
        logger.error(error);
      }
      throw error;
    }
  }

  private toSqlInsert(objects: unknown[]): { statement: string; actualValues: unknown[] } {
    const example = toSnakeCase(objects[0]) as object;

    // Filter out ignored fields
    const allFields = Object.keys(example);
    const filteredFields = allFields.filter((field) => !this.ignoredFields.includes(field));
    const fields = filteredFields.map((field) => {
      if (!/^[a-z_][a-z0-9_]*$/.test(field)) throw new Error("Invalid column name");
      return `\`${field}\``;
    }).join(", ");

    const values: unknown[] = [];
    const preparedValuesArray: string[] = [];
    let preparedArgsCounter = 1;

    for (const object of objects) {
      const snakeCasedObject = toSnakeCase(object) as Record<string, unknown>;
      const objectPreparedValuesArray = [];

      // Only use filtered fields
      for (const field of filteredFields) {
        objectPreparedValuesArray.push("?");
        values.push(snakeCasedObject[field]);
      }

      preparedValuesArray.push(`(${objectPreparedValuesArray.join(", ")})`);
    }

    const preparedValues = preparedValuesArray.join(", ");
    return { statement: `(${fields}) VALUES ${preparedValues}`, actualValues: values };
  }
}
