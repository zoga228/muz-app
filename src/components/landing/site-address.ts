/**
 * Простая проверка адреса сайта из формы лендинга. Ничего не загружает:
 * настоящая загрузка сайта (этап 3) идёт только через `safeFetch`.
 */

export const SITE_ADDRESS_MAX_LENGTH = 200;

export type SiteAddressResult =
  | { ok: true; url: string; host: string }
  | { ok: false; reason: "empty" | "invalid" };

const HOST_LABEL = /^[\p{L}\p{N}]([\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?$/u;

/**
 * Принимает «salon.kz», «https://salon.kz/price», «instagram.com/salon».
 * Возвращает адрес со схемой и имя сайта для показа. Отклоняет всё, что не похоже на публичный http(s)-адрес.
 */
export function parseSiteAddress(raw: string | null | undefined): SiteAddressResult {
  const text = (raw ?? "").trim();
  if (text === "") return { ok: false, reason: "empty" };
  if (text.length > SITE_ADDRESS_MAX_LENGTH || /\s/.test(text)) return { ok: false, reason: "invalid" };

  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(text);
  // «salon.kz:8080» — это хост с портом, а не схема.
  const candidate = hasScheme && !/^[^/:]+:\d+(\/|$)/.test(text) ? text : `https://${text}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, reason: "invalid" };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, reason: "invalid" };
  if (url.username !== "" || url.password !== "") return { ok: false, reason: "invalid" };

  // URL хранит кириллические домены в punycode; для показа и проверки берём то, что ввёл человек.
  const typedHost = candidate.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split(/[/?#:]/)[0].toLowerCase();
  const labels = typedHost.split(".");
  const topLevel = labels[labels.length - 1];
  const looksPublic =
    labels.length >= 2 &&
    labels.every((label) => HOST_LABEL.test(label)) &&
    topLevel.length >= 2 &&
    !/^\d+$/.test(topLevel);
  if (!looksPublic) return { ok: false, reason: "invalid" };

  return { ok: true, url: url.toString(), host: typedHost.replace(/^www\./, "") };
}
