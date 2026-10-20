import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { JwtServiceImpl } from "../jwt-service.ts";
import PasswordService from "../password-service.ts";

function base64url(value: string): string { return Buffer.from(value).toString("base64url"); }

describe("Legacy security data", () => {
  it("verifies an existing HS512 JWT without session_version", async () => {
    const secret = "legacy-secret";
    const header = base64url(JSON.stringify({ alg: "HS512", typ: "JWT" }));
    const payload = base64url(JSON.stringify({ account_id: 42, exp: Math.floor(Date.now() / 1000) + 60 }));
    const content = `${header}.${payload}`;
    const signature = createHmac("sha512", secret).update(content).digest("base64url");
    const jwt = await JwtServiceImpl.newInstance(secret);
    assert.deepEqual(await jwt.verify(`${content}.${signature}`), { account_id: 42, exp: JSON.parse(Buffer.from(payload, "base64url").toString()).exp });
  });
  it("reads preexisting bcrypt hashes", () => {
    const hash = "$2a$10$A8YdN7Z9jUWykFCS69ag4ufdix8qszK.s8FaWQZ92C4BmVlx5JaiS";
    assert.equal(PasswordService.compare("password", hash), true);
    assert.equal(PasswordService.compare("wrong", hash), false);
  });
});
