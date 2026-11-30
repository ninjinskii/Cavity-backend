import * as logger from "../util/logger.ts";

export class Environment {
  private static readonly TOKEN_SECRET_MIN_LENGTH = 100;
  static isDevelopmentMode(): boolean { return process.env.DEVELOPMENT_MODE === "1"; }
  static tokenSecret(): string {
    const secret = process.env.TOKEN_SECRET || "";
    if (secret.length < this.TOKEN_SECRET_MIN_LENGTH && !this.isDevelopmentMode()) {
      throw new Error(`JWT token secret env variable is empty or smaller than ${this.TOKEN_SECRET_MIN_LENGTH} chars`);
    }
    return secret;
  }
  static mysqlDatabaseUrl(): string {
    if (!process.env.DATABASE_URL) logger.warn("Empty database url");
    return process.env.DATABASE_URL || "";
  }
  static brevoApiKey(): string { return process.env.BREVO_API_KEY || ""; }
}
