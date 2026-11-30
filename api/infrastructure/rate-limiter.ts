import * as logger from "../util/logger.ts";
import { Client } from "./mysql-client.ts";

export interface RateLimitRule { name: string; limit: number; windowMs: number; }
export interface RateLimitResult { allowed: boolean; retryAfterSeconds: number; }

export class RateLimiter {
  constructor(private readonly db: Client) {}

  async check(rule: RateLimitRule, ip: string, identifier?: string): Promise<RateLimitResult> {
    const now = Date.now();
    const windowStart = Math.floor(now / rule.windowMs) * rule.windowMs;
    const windowEnd = windowStart + rule.windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((windowEnd - now) / 1000));
    const subjects = [{ scope: "ip", digest: await digest(ip) }];
    if (identifier) subjects.push({ scope: "identifier", digest: await digest(identifier) });
    subjects.sort((a, b) => `${a.scope}:${a.digest}`.localeCompare(`${b.scope}:${b.digest}`));

    const tx = this.db.createTransaction(`rate_limit_${rule.name}`);
    try {
      await tx.begin();
      for (const subject of subjects) {
        await tx.queryObject({
          text: `INSERT INTO rate_limit_counter (rule, scope, subject_digest, window_start, count, expires_at)
                 VALUES (?, ?, ?, ?, 0, FROM_UNIXTIME(? / 1000))
                 ON DUPLICATE KEY UPDATE count = count`,
          args: [rule.name, subject.scope, subject.digest, windowStart, windowEnd + 60_000],
        });
      }
      for (const subject of subjects) {
        const result = await tx.queryObject<{ count: number }>({
          text: `SELECT count FROM rate_limit_counter
                 WHERE rule = ? AND scope = ? AND subject_digest = ? AND window_start = ? FOR UPDATE`,
          args: [rule.name, subject.scope, subject.digest, windowStart],
        });
        if ((result.rows[0]?.count ?? 0) >= rule.limit) {
          await tx.commit();
          return { allowed: false, retryAfterSeconds };
        }
      }
      for (const subject of subjects) {
        await tx.queryObject({
          text: `UPDATE rate_limit_counter SET count = count + 1
                 WHERE rule = ? AND scope = ? AND subject_digest = ? AND window_start = ?`,
          args: [rule.name, subject.scope, subject.digest, windowStart],
        });
      }
      await tx.commit();
      if (Math.random() < 0.001) {
        this.db.queryObject({ text: "DELETE FROM rate_limit_counter WHERE expires_at < NOW(3)" })
          .catch((error) => logger.warn(`Rate limit cleanup failed: ${error}`));
      }
      return { allowed: true, retryAfterSeconds };
    } catch (error) {
      try { await tx.rollback(); }
      catch (rollbackError) { logger.error(`Rate limit rollback failed: ${rollbackError}`); }
      throw error;
    }
  }
}

export class NoopRateLimiter extends RateLimiter {
  constructor() { super(null as unknown as Client); }
  override check(_rule: RateLimitRule, _ip: string, _identifier?: string): Promise<RateLimitResult> {
    return Promise.resolve({ allowed: true, retryAfterSeconds: 0 });
  }
}

export async function checkRateLimit(rateLimiter: RateLimiter, rule: RateLimitRule, ip: string, identifier: string | undefined): Promise<RateLimitResult> {
  try { return await rateLimiter.check(rule, ip, identifier); }
  catch (error) {
    logger.error(`Rate limiter unavailable for ${rule.name}: ${error}`);
    return { allowed: false, retryAfterSeconds: 60 };
  }
}

export function clientIp(headers: Headers): string {
  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0].trim();
  return headers.get("x-real-ip")?.trim() || "unknown";
}

export function normalizeIdentifier(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.trim().toLowerCase() || undefined;
}

export async function digest(value: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function rateLimitResponse(response: { headers: Headers; status: number; body: unknown }, retryAfterSeconds: number, message: string): void {
  response.status = 429;
  response.headers.set("Retry-After", retryAfterSeconds.toString());
  response.body = { message };
}
