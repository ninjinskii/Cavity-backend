import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { Client } from "../../infrastructure/mysql-client.ts";
import { MysqlSyncDao } from "../sync-dao.ts";
import { dataTables } from "../table-config.ts";

describe("MysqlSyncDao", () => {
  it("ignores unknown fields and forces the authenticated account ID", async () => {
    const statements: { text: string; args?: unknown[] }[] = [];
    let committed = false;
    const client = {
      createTransaction() {
        return {
          async begin() {},
          async queryObject(options: { text: string; args?: unknown[] }) { statements.push(options); return { rows: [] }; },
          async commit() { committed = true; },
          async rollback() {},
        };
      },
    } as unknown as Client;
    const dao = new MysqlSyncDao(client, dataTables);

    await dao.sync(42, {
      county: [{ id: 7, accountId: 999, name: "Bourgogne", prefOrder: 1, unknownField: "ignored", _id: 55 }],
    });

    assert.equal(committed, true);
    assert.equal(statements.length, 2);
    assert.match(statements[1].text, /INSERT INTO `county`/);
    assert.doesNotMatch(statements[1].text, /unknown|`_id`/);
    assert.deepEqual(statements[1].args, [7, 42, "Bourgogne", 1]);
  });
});
