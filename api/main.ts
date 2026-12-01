import express from "express";
import { fileURLToPath } from "node:url";
import { Client } from "./infrastructure/mysql-client.ts";
import * as logger from "./util/logger.ts";
import { AuthController } from "./controller/auth.ts";
import { DataController, type DaoMapper } from "./controller/rest.ts";
import { EnTranslations, FrTranslations } from "./i18n/translatable.ts";
import { AccountController } from "./controller/account.ts";
import { JwtServiceImpl } from "./infrastructure/jwt-service.ts";
import { MysqlAccountDao, type AccountDao } from "./dao/account-dao.ts";
import { createRestDao } from "./dao/rest-dao.ts";
import { LogErrorReporter, SentryErrorReporter } from "./infrastructure/error-reporter.ts";
import { BaseAuthenticator } from "./infrastructure/authenticator.ts";
import { Environment } from "./infrastructure/environment.ts";
import { dataTables } from "./dao/table-config.ts";
import { MysqlSyncDao, type AccountSyncDao } from "./dao/sync-dao.ts";
import { NoopRateLimiter, RateLimiter } from "./infrastructure/rate-limiter.ts";
import { Router } from "./http/context.ts";
import { runWithTranslation } from "./controller/controller.ts";

BigInt.prototype.toJSON = function () { return Number(this); };

const app = express();
app.disable("x-powered-by");
app.use((req, _res, next) => {
  runWithTranslation(req.headers["accept-language"]?.includes("fr-") ? new FrTranslations() : new EnTranslations(), next);
});

async function start(): Promise<void> {
  const isDev = Environment.isDevelopmentMode();
  const jwtService = await JwtServiceImpl.newInstance(Environment.tokenSecret());
  const errorReporter = isDev ? LogErrorReporter.getInstance() : SentryErrorReporter.getInstance();
  const rateLimiter = await openRateLimiter();
  const { accountDao, syncDao, mapper } = createDaos();
  const authenticator = new BaseAuthenticator(jwtService, errorReporter, accountDao);
  const router = new Router();

  new AccountController({ router, accountDao, errorReporter, authenticator, rateLimiter });
  new AuthController({ router, accountDao, errorReporter, authenticator, rateLimiter });
  new DataController({ router, mapper, syncDao, errorReporter, authenticator });

  app.use(router.expressRouter);
  app.use(router.methodGuard());
  app.use(express.static(fileURLToPath(new URL("../public", import.meta.url)), { index: "index.html" }));
  app.use((error: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    errorReporter.captureException(error);
    if (res.headersSent) return;
    res.status(error instanceof SyntaxError ? 400 : 500).json({ message: error instanceof SyntaxError ? "Invalid JSON" : "Internal server error" });
  });

  const port = Number(process.env.PORT || 8000);
  app.listen(port, () => logger.info(`Node version: ${process.version}; listening on ${port}`));
}

void start().catch((error: unknown) => {
  logger.error(error);
  process.exitCode = 1;
});

async function openRateLimiter(): Promise<RateLimiter> {
  const client = new Client(process.env.RATE_LIMIT_DATABASE_URL || Environment.mysqlDatabaseUrl());
  await client.queryObject({ text: "SELECT 1" });
  return new RateLimiter(client);
}

function createRouteDaoMapper(client: Client): DaoMapper {
  return Object.fromEntries(dataTables.map((config) => [config.route, createRestDao({
    client, table: config.table, ignoredFields: config.ignoredFields, booleanFields: config.booleanFields,
  })]));
}

function createDaos(): { accountDao: AccountDao; syncDao: AccountSyncDao; mapper: DaoMapper } {
  const client = new Client(Environment.mysqlDatabaseUrl());
  return {
    accountDao: new MysqlAccountDao(client),
    syncDao: new MysqlSyncDao(client, dataTables),
    mapper: createRouteDaoMapper(client),
  };
}

declare global { interface BigInt { toJSON(): number; } }
