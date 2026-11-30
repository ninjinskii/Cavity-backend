import { assertEquals } from "../../util/test-assert.ts";
import { describe, it } from "node:test";
import { checkRateLimit, RateLimiter, type RateLimitRule } from "../rate-limiter.ts";
import { Client } from "../mysql-client.ts";

const rule: RateLimitRule = { name: "test", limit: 2, windowMs: 60_000 };

function fakeClient(): Client {
  const counters = new Map<string, number>();
  return {
    createTransaction() {
      return {
        async begin() {}, async commit() {}, async rollback() {},
        async queryObject({ text, args }: { text: string; args?: unknown[] }) {
          if (text.includes("SELECT count")) {
            const key = JSON.stringify(args);
            return { rows: counters.has(key) ? [{ count: counters.get(key) }] : [] };
          }
          if (text.includes("INSERT INTO rate_limit_counter")) {
            const key = JSON.stringify(args?.slice(0, 4));
            if (!counters.has(key)) counters.set(key, 0);
          }
          if (text.includes("UPDATE rate_limit_counter")) {
            const key = JSON.stringify(args);
            counters.set(key, (counters.get(key) ?? 0) + 1);
          }
          return { rows: [] };
        },
      };
    },
    async queryObject() { return { rows: [] }; },
  } as unknown as Client;
}

describe("RateLimiter", () => {
  it("limits requests by IP and identifier", async () => {
    const limiter = new RateLimiter(fakeClient());
    assertEquals((await limiter.check(rule, "127.0.0.1", "user@example.com")).allowed, true);
    assertEquals((await limiter.check(rule, "127.0.0.1", "user@example.com")).allowed, true);
    const blocked = await limiter.check(rule, "127.0.0.1", "user@example.com");
    assertEquals(blocked.allowed, false);
    assertEquals(blocked.retryAfterSeconds > 0, true);
  });
  it("keeps separate counters for separate identifiers", async () => {
    const limiter = new RateLimiter(fakeClient());
    await limiter.check(rule, "127.0.0.1", "first@example.com");
    await limiter.check(rule, "127.0.0.1", "first@example.com");
    assertEquals((await limiter.check(rule, "127.0.0.2", "second@example.com")).allowed, true);
  });
  it("fails closed when MySQL is unavailable", async () => {
    const failing = { check: () => Promise.reject(new Error("unavailable")) } as unknown as RateLimiter;
    assertEquals((await checkRateLimit(failing, rule, "127.0.0.1", "user@example.com")).allowed, false);
  });
  it("limits concurrent requests atomically in MySQL", { skip: !process.env.RATE_LIMIT_TEST_DATABASE_URL }, async () => {
    const db = new Client({ uri: process.env.RATE_LIMIT_TEST_DATABASE_URL });
    try {
      await db.queryObject({ text: `CREATE TABLE IF NOT EXISTS rate_limit_counter (
        rule varchar(100) NOT NULL, scope varchar(32) NOT NULL, subject_digest char(64) NOT NULL,
        window_start bigint NOT NULL, count int NOT NULL, expires_at datetime(3) NOT NULL,
        PRIMARY KEY (rule, scope, subject_digest, window_start))` });
      const limiter = new RateLimiter(db);
      const sharedRule = { ...rule, name: `test-${crypto.randomUUID()}` };
      const results = await Promise.all(Array.from({ length: 10 }, () =>
        limiter.check(sharedRule, "127.0.0.1")));
      assertEquals(results.filter((result) => result.allowed).length, 2);
    } finally {
      await db.close();
    }
  });
});
