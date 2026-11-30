import express, { type Request, type Response } from "express";

export type Status = number;

export interface Context {
  request: {
    headers: Headers;
    url: URL;
    body: { json(): Promise<any> };
  };
  response: {
    status: number;
    body: any;
    headers: Headers;
  };
}

type Handler = (ctx: Context) => Promise<unknown> | unknown;

export class Router {
  readonly expressRouter = express.Router();
  private readonly methods = new Map<string, Set<string>>();

  private add(method: "get" | "post" | "put" | "delete", path: string, handler: Handler): this {
    const allowed = this.methods.get(path) ?? new Set<string>();
    allowed.add(method.toUpperCase());
    this.methods.set(path, allowed);
    this.expressRouter[method](path, async (req: Request, res: Response) => {
      const ctx = createContext(req);
      await handler(ctx);
      for (const [name, value] of ctx.response.headers) res.setHeader(name, value);
      if (!res.headersSent) {
        if (ctx.response.body === undefined) res.sendStatus(ctx.response.status);
        else res.status(ctx.response.status).json(ctx.response.body);
      }
    });
    return this;
  }

  get(path: string, handler: Handler): this { return this.add("get", path, handler); }
  post(path: string, handler: Handler): this { return this.add("post", path, handler); }
  put(path: string, handler: Handler): this { return this.add("put", path, handler); }
  delete(path: string, handler: Handler): this { return this.add("delete", path, handler); }

  methodGuard(): express.RequestHandler {
    return (req, res, next) => {
      const allowed = this.methods.get(req.path);
      if (!allowed || allowed.has(req.method) || (req.method === "HEAD" && allowed.has("GET"))) return next();
      res.setHeader("Allow", [...allowed].join(", "));
      res.sendStatus(405);
    };
  }
}

function createContext(req: Request): Context {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value != null) headers.set(name, Array.isArray(value) ? value.join(", ") : String(value));
  }
  let parsedBody: Promise<unknown> | undefined;
  return {
    request: {
      headers,
      url: new URL(req.originalUrl, `${req.protocol}://${req.get("host") || "localhost"}`),
      body: { json: () => parsedBody ??= req.body !== undefined
        ? Promise.resolve(req.body)
        : readJson(req) },
    },
    response: createResponse(),
  };
}

function createResponse(): Context["response"] {
  let status = 404;
  let body: unknown;
  let explicitStatus = false;
  return {
    headers: new Headers(),
    get status() { return status; },
    set status(value: number) { status = value; explicitStatus = true; },
    get body() { return body; },
    set body(value: unknown) {
      body = value;
      if (!explicitStatus && value !== undefined) status = 200;
    },
  };
}

async function readJson(req: Request): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export const testing = {
  createMockContext(options: { headers?: [string, string][] } = {}): Context {
    return {
      request: {
        headers: new Headers(options.headers),
        url: new URL("http://localhost/"),
        body: { json: async () => undefined },
      },
      response: createResponse(),
    };
  },
};
