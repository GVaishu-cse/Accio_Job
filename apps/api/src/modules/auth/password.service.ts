import argon2 from "argon2";

/**
 * Argon2id password hashing configuration aligned with OWASP recommendations.
 */
const ARGON2_OPTIONS: argon2.Options & { raw?: false } = {
  type: argon2.argon2id,
  memoryCost: 19456, // 19 MiB
  timeCost: 2,
  parallelism: 1,
};

export interface PasswordService {
  hash(password: string): Promise<string>;
  verify(passwordHash: string, plainPassword: string): Promise<boolean>;
}

export class Argon2PasswordService implements PasswordService {
  async hash(password: string): Promise<string> {
    return argon2.hash(password, ARGON2_OPTIONS);
  }

  async verify(passwordHash: string, plainPassword: string): Promise<boolean> {
    try {
      return await argon2.verify(passwordHash, plainPassword);
    } catch {
      return false;
    }
  }
}
