import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { PasswordHasher } from "@/src/domain/account/password-hasher.gateway";

const PARAMS = { N: 16384, r: 8, p: 5 };
const SALT_BYTES = 16;
const KEY_BYTES = 32;
const DECOY_SALT = Buffer.alloc(SALT_BYTES);

function derive(
  password: string,
  salt: Buffer,
  length: number,
  params: { N: number; r: number; p: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, length, params, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

/** Formato guardado: `scrypt$N$r$p$salt$hash`, com salt e hash em base64. */
export class ScryptPasswordHasherGateway implements PasswordHasher {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const key = await derive(password, salt, KEY_BYTES, PARAMS);
    return [
      "scrypt",
      PARAMS.N,
      PARAMS.r,
      PARAMS.p,
      salt.toString("base64"),
      key.toString("base64"),
    ].join("$");
  }

  async verify(password: string, hash: string | null): Promise<boolean> {
    if (hash === null) {
      await derive(password, DECOY_SALT, KEY_BYTES, PARAMS);
      return false;
    }

    const [algorithm, N, r, p, salt, key] = hash.split("$");
    if (algorithm !== "scrypt" || !salt || !key) {
      throw new Error("Unknown password hash format");
    }
    const expected = Buffer.from(key, "base64");
    const actual = await derive(password, Buffer.from(salt, "base64"), expected.length, {
      N: Number(N),
      r: Number(r),
      p: Number(p),
    });
    return timingSafeEqual(actual, expected);
  }
}
