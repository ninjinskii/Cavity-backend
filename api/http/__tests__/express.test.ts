import express from "express";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { once } from "node:events";
import { Router } from "../context.ts";

const router = new Router();
router.post("/probe", async (ctx) => {
  const body = await ctx.request.body.json();
  ctx.response.status = 201;
  ctx.response.headers.set("Retry-After", "5");
  ctx.response.body = { received: body.value };
});
const app = express();
app.use(router.expressRouter);
app.use(router.methodGuard());
let server: Server;

async function address(): Promise<string> {
  if (!server) {
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
  }
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No TCP address");
  return `http://127.0.0.1:${address.port}`;
}
after(() => server?.close());

describe("Express adapter", () => {
  it("preserves response status, JSON and headers", async () => {
    const response = await fetch(`${await address()}/probe`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: 7 }),
    });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get("Retry-After"), "5");
    assert.deepEqual(await response.json(), { received: 7 });
  });
  it("rejects an unsupported method on an existing route", async () => {
    const response = await fetch(`${await address()}/probe`, { method: "DELETE" });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("Allow"), "POST");
  });
});
