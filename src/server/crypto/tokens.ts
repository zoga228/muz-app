/**
 * Одноразовые секреты (ссылки-приглашения, ключи API): в базе хранится только хеш,
 * сам секрет показывается один раз.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** Случайный секрет, безопасный для адреса страницы. По умолчанию 32 байта (256 бит). */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** SHA-256 в hex. Подходит только для длинных случайных секретов, не для паролей. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Сравнение секрета с хешем за постоянное время. */
export function verifyTokenHash(token: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashToken(token), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
