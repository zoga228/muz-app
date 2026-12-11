/**
 * Подпись вебхуков Meta: заголовок `X-Hub-Signature-256: sha256=<hex>` — HMAC-SHA256
 * от сырого тела запроса на секрете приложения.
 *
 * Симулятор подписывает события своим секретом, выведенным из AUTH_SECRET. Событие с такой
 * подписью попадает только в каналы-симуляторы: подделать сообщение в настоящий канал им нельзя.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/config/env";
import type { ChannelTypeName } from "./types";

export const SIGNATURE_HEADER = "x-hub-signature-256";

export function signBody(body: string, secret: string): string {
  return `sha256=${createHmac("sha256", secret).update(body, "utf8").digest("hex")}`;
}

export function verifySignature(body: string, header: string | null | undefined, secret: string): boolean {
  if (!header || !secret) return false;
  const expected = Buffer.from(signBody(body, secret), "utf8");
  const given = Buffer.from(header.trim(), "utf8");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Секрет симулятора: свой у каждой установки, отдельно не хранится. */
export function simulatorSecret(): string {
  return createHmac("sha256", env().AUTH_SECRET).update("muz.channels.simulator.v1").digest("hex");
}

/** Секреты настоящих приложений Meta, которыми может быть подписан вебхук канала. */
export function realSecrets(type: ChannelTypeName): string[] {
  const config = env();
  const secrets = type === "INSTAGRAM" ? [config.INSTAGRAM_APP_SECRET, config.META_APP_SECRET] : [config.META_APP_SECRET];
  return secrets.filter((secret): secret is string => Boolean(secret));
}

/** Чья подпись: настоящего приложения Meta, симулятора или ничья. */
export function signatureOrigin(type: ChannelTypeName, body: string, header: string | null): "REAL" | "MOCK" | null {
  if (realSecrets(type).some((secret) => verifySignature(body, header, secret))) return "REAL";
  if (verifySignature(body, header, simulatorSecret())) return "MOCK";
  return null;
}
