import { Context, Status } from "../http/context.ts";

export function json(
  ctx: Context,
  response: unknown,
  statusCode?: Status,
): void {
  ctx.response.status = statusCode || 200;
  // Response can actually contain pretty much anything
  ctx.response.body = response as any;
}

export function success(ctx: Context): void {
  ctx.response.body = { ok: true };
}
