import { SignJWT, jwtVerify } from "jose";

export interface JwtHeader { alg: "HS512"; typ?: string; [key: string]: unknown; }
export interface JwtPayload {
  account_id?: number;
  reset_password?: boolean;
  session_version?: string;
}
export interface JwtCreateOptions {
  header: JwtHeader;
  payload: JwtPayload;
  expirationMinutes?: number;
}
export interface JwtService {
  verify<T>(token: string): Promise<T>;
  create(options: JwtCreateOptions): Promise<string>;
}
export class JwtServiceImpl implements JwtService {
  private readonly key: Uint8Array;
  private readonly DEFAULT_JWT_EXPIRATION_DELAY = 60 * 60 * 24 * 30 * 6;
  private constructor(secret: string) { this.key = new TextEncoder().encode(secret); }
  async verify<T>(token: string): Promise<T> {
    const { payload } = await jwtVerify(token, this.key, { algorithms: ["HS512"] });
    return payload as unknown as T;
  }
  create({ header, payload, expirationMinutes }: JwtCreateOptions): Promise<string> {
    // Existing callers pass seconds despite the legacy option name.
    const expiresAt = Math.floor(Date.now() / 1000) + (expirationMinutes || this.DEFAULT_JWT_EXPIRATION_DELAY);
    return new SignJWT(payload as Record<string, unknown>)
      .setProtectedHeader(header)
      .setExpirationTime(expiresAt)
      .sign(this.key);
  }
  static async newInstance(secret: string): Promise<JwtServiceImpl> { return new JwtServiceImpl(secret); }
}
