import bcrypt from "bcryptjs";

export default class PasswordService {
  static encrypt(password: string): string { return bcrypt.hashSync(password); }
  static compare(password: string, hash: string): boolean { return bcrypt.compareSync(password, hash); }
}
