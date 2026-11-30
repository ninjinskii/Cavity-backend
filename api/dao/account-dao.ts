import { Client } from "../infrastructure/mysql-client.ts";
import { Account } from "../model/account.ts";
import { toSnakeCase } from "../util/transform-data.ts";

type AccountWithEmail = Pick<Account, "email" | "registrationCode" | "lastUser" | "lastUpdateTime">;
type AccountWithId = Pick<Account, "id" | "registrationCode" | "lastUser" | "lastUpdateTime"> & {
  sessionVersion: string;
};
type AccountWithPassword = Pick<
  Account,
  "id" | "registrationCode" | "password" | "lastUser" | "lastUpdateTime"
> & { sessionVersion: string };

export interface AccountDao {
  selectById(
    id: number,
  ): Promise<
    Pick<
      Account,
      "email" | "registrationCode" | "lastUser" | "lastUpdateTime"
    >[]
  >;

  selectByEmail(
    email: string,
  ): Promise<AccountWithId[]>;

  selectByEmailWithPassword(
    email: string,
  ): Promise<AccountWithPassword[]>;

  selectSessionVersion(id: number): Promise<string | null>;

  register(email: string): Promise<never>;

  setPendingRecovery(email: string, token: string): Promise<never>;

  recover(password: string, token: string, sessionVersion: string): Promise<never>;

  insert(
    accounts: { email: string; password: string; registrationCode: number; sessionVersion: string }[],
  ): Promise<void>;

  updateLastUser(
    accountId: number,
    lastUser: string,
    lastUpdateTime: number,
  ): Promise<void>;

  deleteByEmail(email: string): Promise<void>;

  deleteById(id: number): Promise<void>;
}

export class MysqlAccountDao implements AccountDao {
  private readonly table = "account";

  constructor(private client: Client) {}

  async selectById(id: number): Promise<AccountWithEmail[]> {
    const fields = ["email", "registration_code", "last_user", "last_update_time"];
    const { rows } = await this.client.queryObject<AccountWithEmail>({
      args: [id],
      camelCase: true,
      text: `SELECT ${fields.join(", ")} FROM ${this.table} WHERE id = ?;`,
    });

    return rows;
  }

  async selectByEmail(email: string): Promise<AccountWithId[]> {
    const fields = ["id", "registration_code", "last_user", "last_update_time", "session_version"];
    const { rows } = await this.client.queryObject<AccountWithId>({
      args: [email],
      camelCase: true,
      text: `SELECT ${fields.join(", ")} FROM ${this.table} WHERE email = ?;`,
    });

    return rows;
  }

  async selectByEmailWithPassword(email: string): Promise<AccountWithPassword[]> {
    const fields = [
      "id",
      "registration_code",
      "password",
      "last_user",
      "last_update_time",
      "session_version",
    ];
    const { rows } = await this.client.queryObject<AccountWithPassword>({
      args: [email],
      camelCase: true,
      text: `SELECT ${fields.join(", ")} FROM ${this.table} WHERE email = ?;`,
    });

    return rows;
  }

  async selectSessionVersion(id: number): Promise<string | null> {
    const { rows } = await this.client.queryObject<{ sessionVersion: string }>({
      args: [id],
      camelCase: true,
      text: `SELECT session_version FROM ${this.table} WHERE id = ?;`,
    });

    return rows[0]?.sessionVersion ?? null;
  }

  register(email: string): Promise<never> {
    const column = "registration_code";
    return this.client.queryObject({
      args: [email],
      camelCase: true,
      text: `UPDATE ${this.table} SET ${column} = NULL WHERE email = ?;`,
    }) as Promise<never>;
  }

  setPendingRecovery(email: string, token: string): Promise<never> {
    const column = "reset_token";
    return this.client.queryObject({
      args: [token, email],
      camelCase: true,
      text: `UPDATE ${this.table} SET ${column} = ? WHERE email = ?;`,
    }) as Promise<never>;
  }

  recover(password: string, token: string, sessionVersion: string): Promise<never> {
    return this.client.queryObject({
      args: [password, token, sessionVersion],
      camelCase: true,
      text: `UPDATE ${this.table}
             SET password = ?, reset_token = NULL, session_version = ?
             WHERE reset_token = ?;`,
    }) as Promise<never>;
  }

  insert(
    accounts: { email: string; password: string; registrationCode: number; sessionVersion: string }[],
  ): Promise<void> {
    const { statement, actualValues } = this.toSqlInsert(accounts);
    return this.client.queryObject({
      text: `INSERT INTO ${this.table} ${statement};`,
      args: actualValues,
    }) as Promise<never>;
  }

  updateLastUser(
    accountId: number,
    lastUser: string,
    lastUpdateTime: number,
  ): Promise<void> {
    const column1 = "last_user";
    const column2 = "last_update_time";

    return this.client.queryObject({
      args: [lastUser, lastUpdateTime, accountId],
      text: `UPDATE ${this.table} SET ${column1} = ?, ${column2} = ? WHERE id = ?;`,
    }) as Promise<never>;
  }

  deleteByEmail(email: string): Promise<void> {
    return this.client.queryObject({
      args: [email],
      text: `DELETE FROM ${this.table} WHERE email = ?;`,
    }) as Promise<never>;
  }

  deleteById(accountId: number): Promise<void> {
    return this.client.queryObject({
      args: [accountId],
      text: `DELETE FROM ${this.table} WHERE id = ?;`,
    }) as Promise<never>;
  }

  private toSqlInsert(objects: unknown[]): { statement: string; actualValues: unknown[] } {
    const example = toSnakeCase(objects[0]) as object;
    const fields = Object.keys(example).join(", ");

    const values: any[] = [];
    const preparedValuesArray: any[] = [];
    let preparedArgsCounter = 1;

    for (const object of objects) {
      const snakeCasedObject = toSnakeCase(object) as object;
      const objectPreparedValuesArray = [];

      for (const value of Object.values(snakeCasedObject)) {
        objectPreparedValuesArray.push("?");
        values.push(value);
      }

      preparedValuesArray.push(`(${objectPreparedValuesArray.join(", ")})`);
    }

    const preparedValues = preparedValuesArray.join(", ");
    return { statement: `(${fields}) VALUES ${preparedValues}`, actualValues: values };
  }
}
