import { assertEquals, assertRejects } from "../../util/test-assert.ts";
import { describe, it } from "node:test";
import { returnsNext, stub } from "../../util/test-mocks.ts";
import { Client, Transaction } from "../../infrastructure/mysql-client.ts";
import { MysqlRestDao } from "../rest-dao.ts";
import { simpleStubAsync, spyContext } from "../../util/test-utils.ts";

const client = {} as Client;

describe("MysqlRestDao", () => {
  describe("selectByAccountId", () => {
    it("converts configured MySQL boolean columns in API rows", async () => {
      const dao = new MysqlRestDao({ client, table: "bottle", booleanFields: ["selected"] });
      const clientSpy = simpleStubAsync(client, "queryObject", {
        rows: [{ id: 1, selected: 1, isFavorite: 1 }, { id: 2, selected: 0, isFavorite: 0 }],
      });

      const value = await dao.selectByAccountId(1);

      spyContext([clientSpy], () => {
        assertEquals(value, [
          { id: 1, selected: true, isFavorite: 1 },
          { id: 2, selected: false, isFavorite: 0 },
        ]);
      });
    });
    it("returns appropriate data", async () => {
      const dao = new MysqlRestDao({ client, table: "wine" });
      const mockWines = [
        { id: 1, name: "Château Margaux", accountId: 1 },
        { id: 2, name: "Penfolds Grange", accountId: 1 },
      ];

      const clientSpy = simpleStubAsync(client, "queryObject", {
        rows: mockWines,
      });

      const value = await dao.selectByAccountId(1);

      spyContext([clientSpy], () => {
        assertEquals(value, mockWines);
      });
    });
  });

  describe("insert", () => {
    it("should insert objects correctly", async () => {
      const dao = new MysqlRestDao({ client, table: "wine" });
      const winesData = [
        { name: "Château Margaux", accountId: 1 },
        { name: "Penfolds Grange", accountId: 1 },
      ];

      const clientSpy = simpleStubAsync(client, "queryObject", {});

      await dao.insert(winesData);

      spyContext([clientSpy], () => {
        assertEquals(clientSpy.calls.length, 1);
      });
    });
  });

  describe("replaceAllForAccount", () => {
    it("should replace all data with new data", async () => {
      const dao = new MysqlRestDao({ client, table: "wine" });
      const winesData = [
        { name: "Château Margaux", accountId: 1 },
        { name: "Penfolds Grange", accountId: 1 },
      ];

      const mockTransaction = {
        begin: () => Promise.resolve(),
        queryObject: () => Promise.resolve({}),
        commit: () => Promise.resolve(),
        rollback: () => Promise.resolve(),
      };

      const createTransactionSpy = stub(
        client,
        "createTransaction",
        returnsNext([mockTransaction as unknown as Transaction]),
      );

      await dao.replaceAllForAccount(1, winesData);

      spyContext([createTransactionSpy], () => {
        // Vérifie que la transaction a été créée
        assertEquals(createTransactionSpy.calls.length, 1);
      });
    });

    it("should delete all data when empty array is provided", async () => {
      const dao = new MysqlRestDao({ client, table: "wine" });
      const emptyData: unknown[] = [];

      const mockTransaction = {
        begin: () => Promise.resolve(),
        queryObject: () => Promise.resolve({}),
        commit: () => Promise.resolve(),
        rollback: () => Promise.resolve(),
      };

      const createTransactionSpy = stub(
        client,
        "createTransaction",
        returnsNext([mockTransaction as unknown as Transaction]),
      );

      await dao.replaceAllForAccount(1, emptyData);
      spyContext([createTransactionSpy], () => {
        // Vérifie que la transaction a été créée et que tout s'est bien passé
        assertEquals(createTransactionSpy.calls.length, 1);
      });
    });

    it("should rethrow original error when rollback fails", async () => {
      const dao = new MysqlRestDao({ client, table: "wine" });
      const winesData = [
        { name: "Château Margaux", accountId: 1 },
      ];

      const originalError = new Error("Database error");
      const rollbackError = new Error("Rollback failed");

      const mockTransaction = {
        begin: () => Promise.resolve(),
        queryObject: () => Promise.reject(originalError),
        commit: () => Promise.resolve(),
        rollback: () => Promise.reject(rollbackError),
      };

      const createTransactionSpy = stub(
        client,
        "createTransaction",
        returnsNext([mockTransaction as unknown as Transaction]),
      );

      await assertRejects(
        () => dao.replaceAllForAccount(1, winesData),
        Error,
        "Database error",
      );

      spyContext([createTransactionSpy], () => {
        assertEquals(createTransactionSpy.calls.length, 1);
      });
    });

    it("should rollback transaction when an error occurs", async () => {
      const dao = new MysqlRestDao({ client, table: "wine" });
      const winesData = [
        { name: "Château Margaux", accountId: 1 },
      ];

      let rollbackCalled = false;
      const mockTransaction = {
        begin: () => Promise.resolve(),
        queryObject: () => Promise.reject(new Error("Database error")),
        commit: () => Promise.resolve(),
        rollback: () => {
          rollbackCalled = true;
          return Promise.resolve();
        },
      };

      const createTransactionSpy = stub(
        client,
        "createTransaction",
        returnsNext([mockTransaction as unknown as Transaction]),
      );

      try {
        await dao.replaceAllForAccount(1, winesData);
      } catch (_error) {
        // L'erreur est attendue
      }

      spyContext([createTransactionSpy], () => {
        assertEquals(rollbackCalled, true);
      });
    });
  });

  describe("deleteAllForAccount", () => {
    it("should delete all records for an account", async () => {
      const dao = new MysqlRestDao({ client, table: "wine" });

      const clientSpy = simpleStubAsync(client, "queryObject", {});

      await dao.deleteAllForAccount(1);

      spyContext([clientSpy], () => {
        assertEquals(clientSpy.calls.length, 1);
      });
    });
  });
});
