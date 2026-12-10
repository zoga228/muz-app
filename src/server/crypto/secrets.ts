/**
 * Шифрование секретов перед записью в базу (токены каналов, ключи интеграций).
 *
 * AES-256-GCM, случайный IV на каждое шифрование. Формат строки:
 *   v1.<keyId>.<iv>.<tag>.<ciphertext>   (iv, tag, ciphertext — base64url)
 *
 * `context` (например, `channel:<id>:token`) привязывается к шифртексту как AAD:
 * строка, переставленная в другую запись или поле, не расшифруется.
 *
 * Смена ключа: новый ключ добавляется в ENCRYPTION_KEYS и становится активным,
 * старый остаётся в списке, пока `needsReencryption` находит зашифрованные им значения.
 *
 * Открытый текст и ключи не попадают ни в журнал, ни в тексты ошибок.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "@/config/env";

const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/_-]+={0,2}$/;
// 12 байт IV — это 16 символов base64url, 16 байт метки — 22 символа.
const ENVELOPE_PATTERN = /^v1\.([A-Za-z0-9_-]{1,64})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]*)$/;

/** Ошибка настройки ключей в `.env`. Текст не содержит самих ключей. */
export class SecretKeyConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SecretKeyConfigError";
  }
}

export type SecretDecryptionReason =
  /** Строка не похожа на зашифрованное значение. */
  | "malformed"
  /** Значение зашифровано ключом, которого нет в ENCRYPTION_KEYS. */
  | "unknown_key"
  /** Проверка подлинности не прошла: данные изменены, другой контекст или другой ключ. */
  | "failed";

/** Единственная ошибка расшифровки. Подробностей о данных в ней нет намеренно. */
export class SecretDecryptionError extends Error {
  readonly reason: SecretDecryptionReason;

  constructor(reason: SecretDecryptionReason) {
    super("Не удалось расшифровать секрет");
    this.name = "SecretDecryptionError";
    this.reason = reason;
  }
}

type KeyRing = { keys: ReadonlyMap<string, Buffer>; activeKeyId: string; activeKey: Buffer };

let cachedKeyRing: KeyRing | undefined;

function parseKeyRing(rawKeys: string, activeKeyId: string): KeyRing {
  const keys = new Map<string, Buffer>();
  const entries = rawKeys
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
  if (entries.length === 0) {
    throw new SecretKeyConfigError("ENCRYPTION_KEYS пуст: нужен хотя бы один ключ в виде id:base64(32 байта)");
  }

  entries.forEach((entry, index) => {
    const position = index + 1;
    const separator = entry.indexOf(":");
    if (separator <= 0) {
      throw new SecretKeyConfigError(`ENCRYPTION_KEYS: запись №${position} должна иметь вид id:base64(32 байта)`);
    }
    const id = entry.slice(0, separator);
    const encoded = entry.slice(separator + 1).trim();
    if (!KEY_ID_PATTERN.test(id)) {
      throw new SecretKeyConfigError(
        `ENCRYPTION_KEYS: id ключа в записи №${position} может состоять только из латинских букв, цифр, «-» и «_» (без точек и запятых)`,
      );
    }
    if (keys.has(id)) {
      throw new SecretKeyConfigError(`ENCRYPTION_KEYS: id «${id}» встречается дважды`);
    }
    if (!BASE64_PATTERN.test(encoded)) {
      throw new SecretKeyConfigError(`ENCRYPTION_KEYS: ключ «${id}» записан не в base64`);
    }
    const key = Buffer.from(encoded, "base64");
    if (key.length !== KEY_BYTES) {
      throw new SecretKeyConfigError(
        `ENCRYPTION_KEYS: ключ «${id}» должен быть длиной ровно ${KEY_BYTES} байта (сейчас ${key.length}). Сгенерировать: openssl rand -base64 32`,
      );
    }
    keys.set(id, key);
  });

  const activeKey = keys.get(activeKeyId);
  if (!activeKey) {
    throw new SecretKeyConfigError("ENCRYPTION_ACTIVE_KEY_ID указывает на ключ, которого нет в ENCRYPTION_KEYS");
  }
  return { keys, activeKeyId, activeKey };
}

/** Ключи читаются и проверяются при первом использовании, дальше берутся из кэша. */
function keyRing(): KeyRing {
  if (!cachedKeyRing) {
    const config = env();
    cachedKeyRing = parseKeyRing(config.ENCRYPTION_KEYS, config.ENCRYPTION_ACTIVE_KEY_ID.trim());
  }
  return cachedKeyRing;
}

/** Только для тестов: забыть ключи после изменения process.env (вместе с `resetEnvCache`). */
export function resetSecretKeysForTests(): void {
  cachedKeyRing = undefined;
}

/** Проверить настройки ключей заранее (например, при старте воркера). Бросает `SecretKeyConfigError`. */
export function assertSecretKeysConfigured(): void {
  keyRing();
}

/** Версия и id ключа входят в AAD вместе с контекстом: заголовок строки тоже нельзя подменить. */
function additionalData(keyId: string, context: string | undefined): Buffer {
  return Buffer.from(`${VERSION}\n${keyId}\n${context ?? ""}`, "utf8");
}

type Envelope = { keyId: string; iv: Buffer; tag: Buffer; ciphertext: Buffer };

function decodeCanonical(part: string): Buffer {
  const bytes = Buffer.from(part, "base64url");
  // Неканоничная запись (лишние биты в последнем символе) считается повреждением.
  if (bytes.toString("base64url") !== part) throw new SecretDecryptionError("malformed");
  return bytes;
}

function parseEnvelope(value: unknown): Envelope {
  if (typeof value !== "string") throw new SecretDecryptionError("malformed");
  const match = ENVELOPE_PATTERN.exec(value);
  if (!match) throw new SecretDecryptionError("malformed");
  const iv = decodeCanonical(match[2]);
  const tag = decodeCanonical(match[3]);
  const ciphertext = decodeCanonical(match[4]);
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw new SecretDecryptionError("malformed");
  return { keyId: match[1], iv, tag, ciphertext };
}

/** Похоже ли значение на строку, созданную `encryptSecret`. Ключи и подлинность не проверяются. */
export function isEncrypted(value: unknown): value is string {
  return typeof value === "string" && ENVELOPE_PATTERN.test(value);
}

/** Зашифровать строку активным ключом. */
export function encryptSecret(plaintext: string, context?: string): string {
  if (typeof plaintext !== "string") throw new TypeError("encryptSecret: ожидается строка");
  const { activeKeyId, activeKey } = keyRing();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, activeKey, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(additionalData(activeKeyId, context));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, activeKeyId, iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

/**
 * Расшифровать строку. `context` должен совпадать с тем, что был при шифровании.
 * Любая неудача — `SecretDecryptionError`.
 */
export function decryptSecret(value: string, context?: string): string {
  const envelope = parseEnvelope(value);
  const key = keyRing().keys.get(envelope.keyId);
  if (!key) throw new SecretDecryptionError("unknown_key");
  try {
    const decipher = createDecipheriv(ALGORITHM, key, envelope.iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(additionalData(envelope.keyId, context));
    decipher.setAuthTag(envelope.tag);
    return Buffer.concat([decipher.update(envelope.ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new SecretDecryptionError("failed");
  }
}

/** Зашифровать значение, которое сериализуется в JSON (набор полей доступа к интеграции). */
export function encryptJson(value: unknown, context?: string): string {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) throw new TypeError("encryptJson: значение не сериализуется в JSON");
  return encryptSecret(serialized, context);
}

/** Обратная операция к `encryptJson`. Форму результата проверяет вызывающий код. */
export function decryptJson<T = unknown>(value: string, context?: string): T {
  const serialized = decryptSecret(value, context);
  try {
    return JSON.parse(serialized) as T;
  } catch {
    throw new SecretDecryptionError("failed");
  }
}

/**
 * Зашифровано ли значение не активным ключом (пора перешифровать).
 * Для строки, которая не является зашифрованным значением, бросает `SecretDecryptionError`.
 */
export function needsReencryption(value: string): boolean {
  return parseEnvelope(value).keyId !== keyRing().activeKeyId;
}

/**
 * Перешифровать активным ключом. Значение всегда сначала расшифровывается (проверка целостности);
 * если оно уже зашифровано активным ключом — возвращается как есть.
 */
export function reencryptSecret(value: string, context?: string): string {
  const plaintext = decryptSecret(value, context);
  return needsReencryption(value) ? encryptSecret(plaintext, context) : value;
}
