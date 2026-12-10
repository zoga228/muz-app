import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { resetEnvCache } from "@/config/env";
import {
  decryptJson,
  decryptSecret,
  encryptJson,
  encryptSecret,
  isEncrypted,
  needsReencryption,
  reencryptSecret,
  resetSecretKeysForTests,
  SecretDecryptionError,
  SecretKeyConfigError,
  assertSecretKeysConfigured,
} from "@/server/crypto/secrets";

const ORIGINAL_KEYS = process.env.ENCRYPTION_KEYS;
const ORIGINAL_ACTIVE = process.env.ENCRYPTION_ACTIVE_KEY_ID;

/** Подменить настройки ключей и сбросить оба кэша. */
function useKeys(keys: string | undefined, active: string | undefined): void {
  if (keys === undefined) delete process.env.ENCRYPTION_KEYS;
  else process.env.ENCRYPTION_KEYS = keys;
  if (active === undefined) delete process.env.ENCRYPTION_ACTIVE_KEY_ID;
  else process.env.ENCRYPTION_ACTIVE_KEY_ID = active;
  resetEnvCache();
  resetSecretKeysForTests();
}

const newKey = (): string => randomBytes(32).toString("base64");

function expectDecryptionError(action: () => unknown, reason?: SecretDecryptionError["reason"]): void {
  let caught: unknown;
  try {
    action();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(SecretDecryptionError);
  if (reason) expect((caught as SecretDecryptionError).reason).toBe(reason);
}

afterEach(() => {
  useKeys(ORIGINAL_KEYS, ORIGINAL_ACTIVE);
});

describe("шифрование секретов: туда и обратно", () => {
  it.each([
    ["обычный токен", "123456:AAE-token_value"],
    ["юникод", "Құпия сөз — пароль 🔐 密码"],
    ["пустая строка", ""],
    ["длинная строка", "x".repeat(10_000)],
    ["строка с точками и переводами строк", "a.b.c\nd\te"],
  ])("%s", (_name, plaintext) => {
    const encrypted = encryptSecret(plaintext, "channel:1:token");
    expect(encrypted).not.toContain(plaintext === "" ? "\u0000" : plaintext);
    expect(decryptSecret(encrypted, "channel:1:token")).toBe(plaintext);
  });

  it("работает без контекста", () => {
    expect(decryptSecret(encryptSecret("секрет"))).toBe("секрет");
  });

  it("формат строки: v1.<keyId>.<iv>.<tag>.<ciphertext> в base64url", () => {
    const parts = encryptSecret("секрет", "ctx").split(".");
    expect(parts).toHaveLength(5);
    expect(parts[0]).toBe("v1");
    expect(parts[1]).toBe("t1");
    expect(Buffer.from(parts[2], "base64url")).toHaveLength(12);
    expect(Buffer.from(parts[3], "base64url")).toHaveLength(16);
    for (const part of parts.slice(2)) expect(part).toMatch(/^[A-Za-z0-9_-]*$/);
  });

  it("одинаковый текст шифруется по-разному (случайный IV)", () => {
    const values = new Set(Array.from({ length: 50 }, () => encryptSecret("один и тот же текст", "ctx")));
    expect(values.size).toBe(50);
    const ivs = new Set([...values].map((value) => value.split(".")[2]));
    expect(ivs.size).toBe(50);
  });

  it("encryptJson / decryptJson", () => {
    const value = { token: "abc", nested: { list: [1, 2, 3], text: "Сәлем" }, flag: true, nothing: null };
    const encrypted = encryptJson(value, "integration:7:credentials");
    expect(isEncrypted(encrypted)).toBe(true);
    expect(decryptJson(encrypted, "integration:7:credentials")).toEqual(value);
    expect(() => encryptJson(undefined)).toThrow(TypeError);
  });

  it("decryptJson на расшифрованном не-JSON даёт ту же ошибку расшифровки", () => {
    expectDecryptionError(() => decryptJson(encryptSecret("не json", "ctx"), "ctx"), "failed");
  });
});

describe("шифрование секретов: подмена и чужой контекст", () => {
  /** Заменить один символ base64url на другой, чтобы изменились значащие биты. */
  function flipChar(part: string, index: number): string {
    const replacement = part[index] === "A" ? "B" : "A";
    return part.slice(0, index) + replacement + part.slice(index + 1);
  }

  it("подмена любой части строки приводит к ошибке", () => {
    const encrypted = encryptSecret("секретный токен канала", "channel:1:token");
    const parts = encrypted.split(".");
    const tampered: string[] = [
      ["v2", ...parts.slice(1)].join("."),
      [parts[0], "t2", ...parts.slice(2)].join("."),
      [parts[0], "unknown", ...parts.slice(2)].join("."),
      [parts[0], parts[1], flipChar(parts[2], 0), parts[3], parts[4]].join("."),
      [parts[0], parts[1], parts[2], flipChar(parts[3], 0), parts[4]].join("."),
      [parts[0], parts[1], parts[2], parts[3], flipChar(parts[4], 0)].join("."),
      [parts[0], parts[1], parts[2], parts[3], parts[4].slice(0, -4)].join("."),
      [parts[0], parts[1], parts[2], parts[3], `${parts[4]}AAAA`].join("."),
      parts.slice(0, 4).join("."),
      `${encrypted}.extra`,
    ];
    for (const value of tampered) {
      expect(value).not.toBe(encrypted);
      expectDecryptionError(() => decryptSecret(value, "channel:1:token"));
    }
  });

  it("каждый символ IV, метки и шифртекста защищён", () => {
    const encrypted = encryptSecret("abc", "ctx");
    const parts = encrypted.split(".");
    for (const partIndex of [2, 3, 4]) {
      for (let index = 0; index < parts[partIndex].length; index += 1) {
        const copy = [...parts];
        copy[partIndex] = flipChar(parts[partIndex], index);
        expectDecryptionError(() => decryptSecret(copy.join("."), "ctx"));
      }
    }
  });

  it("шифртекст, переставленный в другую запись, не расшифровывается", () => {
    const encrypted = encryptSecret("токен", "channel:1:token");
    expectDecryptionError(() => decryptSecret(encrypted, "channel:2:token"), "failed");
    expectDecryptionError(() => decryptSecret(encrypted, "channel:1:secret"), "failed");
    expectDecryptionError(() => decryptSecret(encrypted), "failed");
    expectDecryptionError(() => decryptSecret(encryptSecret("токен"), "channel:1:token"), "failed");
  });

  it("не зашифрованные значения дают ошибку расшифровки, а не исключение другого типа", () => {
    for (const value of ["", "plain-token", "v1.t1", "v1.t1.a.b.c", "v1..x.y.z", null, undefined, 42, {}]) {
      expectDecryptionError(() => decryptSecret(value as string), "malformed");
    }
  });

  it("текст ошибки не содержит ни данных, ни ключей", () => {
    const encrypted = encryptSecret("очень-секретный-токен", "ctx");
    try {
      decryptSecret(encrypted, "другой");
      expect.unreachable();
    } catch (error) {
      const text = `${(error as Error).message} ${(error as Error).stack ?? ""} ${JSON.stringify(error)}`;
      expect(text).not.toContain("очень-секретный-токен");
      expect(text).not.toContain(encrypted.split(".")[4]);
      expect((error as Error).cause).toBeUndefined();
    }
  });

  it("isEncrypted отличает зашифрованное от обычной строки", () => {
    expect(isEncrypted(encryptSecret("x"))).toBe(true);
    expect(isEncrypted(encryptSecret(""))).toBe(true);
    for (const value of ["", "токен", "v1.t1.short.tag.data", "a.b.c.d.e", 5, null, undefined]) {
      expect(isEncrypted(value)).toBe(false);
    }
  });
});

describe("шифрование секретов: смена ключа", () => {
  it("значение, зашифрованное старым ключом, читается после смены активного", () => {
    const first = encryptSecret("токен", "ctx");
    expect(first.split(".")[1]).toBe("t1");
    expect(needsReencryption(first)).toBe(false);

    useKeys(ORIGINAL_KEYS, "t2");
    expect(decryptSecret(first, "ctx")).toBe("токен");
    expect(needsReencryption(first)).toBe(true);

    const second = encryptSecret("токен", "ctx");
    expect(second.split(".")[1]).toBe("t2");
    expect(needsReencryption(second)).toBe(false);
  });

  it("reencryptSecret переводит значение на активный ключ и сохраняет контекст", () => {
    const old = encryptSecret("токен", "ctx");
    useKeys(ORIGINAL_KEYS, "t2");

    const fresh = reencryptSecret(old, "ctx");
    expect(fresh).not.toBe(old);
    expect(fresh.split(".")[1]).toBe("t2");
    expect(needsReencryption(fresh)).toBe(false);
    expect(decryptSecret(fresh, "ctx")).toBe("токен");
    // Повторный вызов ничего не меняет.
    expect(reencryptSecret(fresh, "ctx")).toBe(fresh);
    // Чужой контекст не позволяет «перешифровать» значение в свою запись.
    expectDecryptionError(() => reencryptSecret(old, "другой"), "failed");
  });

  it("после удаления старого ключа из списка значение не читается: unknown_key", () => {
    const old = encryptSecret("токен", "ctx");
    useKeys(`t2:${newKey()}`, "t2");
    expectDecryptionError(() => decryptSecret(old, "ctx"), "unknown_key");
    expect(needsReencryption(old)).toBe(true);
  });

  it("тот же id с другим ключом не расшифровывает", () => {
    const old = encryptSecret("токен", "ctx");
    useKeys(`t1:${newKey()}`, "t1");
    expectDecryptionError(() => decryptSecret(old, "ctx"), "failed");
  });

  it("needsReencryption на обычной строке — ошибка, а не «false»", () => {
    expectDecryptionError(() => needsReencryption("plain"), "malformed");
  });
});

describe("шифрование секретов: проверка настроек ключей", () => {
  const good = newKey();

  it.each([
    ["ключ короче 32 байт", `k1:${randomBytes(16).toString("base64")}`, "k1"],
    ["ключ длиннее 32 байт", `k1:${randomBytes(33).toString("base64")}`, "k1"],
    ["не base64", "k1:это не base64!", "k1"],
    ["нет разделителя", good, "k1"],
    ["пустой id", `:${good}`, "k1"],
    ["точка в id", `k.1:${good}`, "k.1"],
    ["пробел в id", `k 1:${good}`, "k 1"],
    ["повтор id", `k1:${good},k1:${newKey()}`, "k1"],
    ["активного ключа нет в списке", `k1:${good}`, "k2"],
    ["список из одних запятых", " , ,", "k1"],
  ])("%s", (_name, keys, active) => {
    useKeys(keys, active);
    expect(() => encryptSecret("x")).toThrow(SecretKeyConfigError);
    expect(() => assertSecretKeysConfigured()).toThrow(SecretKeyConfigError);
  });

  it("сообщение об ошибке не содержит самих ключей", () => {
    const short = randomBytes(16).toString("base64");
    useKeys(`k1:${good},k2:${short}`, "k1");
    try {
      encryptSecret("x");
      expect.unreachable();
    } catch (error) {
      expect((error as Error).message).not.toContain(good);
      expect((error as Error).message).not.toContain(short);
      expect((error as Error).message).toContain("k2");
    }
  });

  it("незаданные переменные — понятная ошибка настроек", () => {
    useKeys(undefined, undefined);
    expect(() => encryptSecret("x")).toThrow(/ENCRYPTION_KEYS/);
  });

  it("принимает несколько ключей, пробелы вокруг записей и base64url", () => {
    const urlSafe = randomBytes(32).toString("base64url");
    useKeys(` k1:${good} , k2:${urlSafe} `, "k2");
    const encrypted = encryptSecret("токен", "ctx");
    expect(encrypted.split(".")[1]).toBe("k2");
    expect(decryptSecret(encrypted, "ctx")).toBe("токен");
  });

  it("ключи кешируются до явного сброса", () => {
    const encrypted = encryptSecret("токен");
    process.env.ENCRYPTION_ACTIVE_KEY_ID = "t2";
    expect(encryptSecret("токен").split(".")[1]).toBe("t1");
    expect(decryptSecret(encrypted)).toBe("токен");
  });
});
