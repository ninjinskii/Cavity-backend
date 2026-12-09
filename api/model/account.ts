import { randomInt } from "node:crypto";

export class Account {
  constructor(
    public id: number,
    public email: string,
    public password: string,
    public registrationCode: number | null,
    public resetToken: string | null,
    public lastUser: string | null,
    public lastUpdateTime: number | null,
    public sessionVersion?: string,
  ) {
  }

  static generateRegistrationCode(): number {
    return randomInt(100_000, 1_000_000);
  }

  static generateSessionVersion(): string {
    return crypto.randomUUID();
  }
}

export interface AccountDTO {
  email: string;
  password: string;
}

export interface ConfirmAccountDTO {
  email: string;
  registrationCode: string;
}
