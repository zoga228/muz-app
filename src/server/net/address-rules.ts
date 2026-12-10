/**
 * Правила «куда серверу нельзя ходить»: внутренние, служебные и зарезервированные адреса.
 * Используются `safeFetch` — и для адреса из ссылки, и для каждого адреса, который вернул DNS.
 *
 * Здесь только чистые функции без сети: их таблично проверяет tests/unit/address-rules.test.ts.
 */
import ipaddr from "ipaddr.js";

type IPv4 = ipaddr.IPv4;
type IPv6 = ipaddr.IPv6;

export type AddressVerdict =
  | { allowed: true; address: string; family: 4 | 6 }
  | { allowed: false; reason: string };

const cidr4 = (value: string): [IPv4, number] => ipaddr.IPv4.parseCIDR(value);
const cidr6 = (value: string): [IPv6, number] => ipaddr.IPv6.parseCIDR(value);

/** Запрещённые диапазоны IPv4 (RFC 6890 и соседние). */
const BLOCKED_V4: ReadonlyArray<{ range: [IPv4, number]; reason: string }> = [
  { range: cidr4("0.0.0.0/8"), reason: "адрес «эта сеть»" },
  { range: cidr4("10.0.0.0/8"), reason: "частная сеть" },
  { range: cidr4("100.64.0.0/10"), reason: "сеть оператора (CGNAT)" },
  { range: cidr4("127.0.0.0/8"), reason: "локальный адрес" },
  { range: cidr4("169.254.0.0/16"), reason: "link-local (в том числе метаданные облака)" },
  { range: cidr4("172.16.0.0/12"), reason: "частная сеть" },
  { range: cidr4("192.0.0.0/24"), reason: "служебный диапазон" },
  { range: cidr4("192.0.2.0/24"), reason: "диапазон для документации" },
  { range: cidr4("192.88.99.0/24"), reason: "устаревший ретранслятор 6to4" },
  { range: cidr4("192.168.0.0/16"), reason: "частная сеть" },
  { range: cidr4("198.18.0.0/15"), reason: "диапазон для тестов производительности" },
  { range: cidr4("198.51.100.0/24"), reason: "диапазон для документации" },
  { range: cidr4("203.0.113.0/24"), reason: "диапазон для документации" },
  { range: cidr4("224.0.0.0/4"), reason: "групповая рассылка" },
  { range: cidr4("240.0.0.0/4"), reason: "зарезервированный диапазон" },
  { range: cidr4("255.255.255.255/32"), reason: "широковещательный адрес" },
];

/** Запрещённые диапазоны IPv6. Способы «завернуть» IPv4 разбираются отдельно, до этого списка. */
const BLOCKED_V6: ReadonlyArray<{ range: [IPv6, number]; reason: string }> = [
  { range: cidr6("::/128"), reason: "неопределённый адрес" },
  { range: cidr6("::1/128"), reason: "локальный адрес" },
  { range: cidr6("fc00::/7"), reason: "частная сеть" },
  { range: cidr6("fe80::/10"), reason: "link-local" },
  { range: cidr6("fec0::/10"), reason: "устаревшая частная сеть" },
  { range: cidr6("ff00::/8"), reason: "групповая рассылка" },
  { range: cidr6("2001:db8::/32"), reason: "диапазон для документации" },
  { range: cidr6("2001::/32"), reason: "туннель Teredo" },
  { range: cidr6("64:ff9b:1::/48"), reason: "локальная трансляция NAT64" },
  { range: cidr6("100::/64"), reason: "диапазон «в никуда»" },
];

const V4_MAPPED = cidr6("::ffff:0:0/96");
const NAT64 = cidr6("64:ff9b::/96");
const SIX_TO_FOUR = cidr6("2002::/16");
/** Всё, что сегодня выдано как глобальные адреса IPv6. */
const GLOBAL_UNICAST_V6 = cidr6("2000::/3");

function ipv4FromParts(high: number, low: number): IPv4 {
  return new ipaddr.IPv4([high >> 8, high & 0xff, low >> 8, low & 0xff]);
}

/**
 * IPv4, спрятанный внутри адреса IPv6 (::ffff:a.b.c.d, NAT64, 6to4), или `undefined`.
 * Прочие «обёртки» (::a.b.c.d, ::ffff:0:a.b.c.d, Teredo) запрещены целиком правилами ниже.
 */
function embeddedIPv4(address: IPv6): IPv4 | undefined {
  const parts = address.parts;
  if (address.match(V4_MAPPED) || address.match(NAT64)) return ipv4FromParts(parts[6], parts[7]);
  if (address.match(SIX_TO_FOUR)) return ipv4FromParts(parts[1], parts[2]);
  return undefined;
}

function classifyIPv4(address: IPv4): AddressVerdict {
  for (const { range, reason } of BLOCKED_V4) {
    if (address.match(range)) return { allowed: false, reason };
  }
  // Второй рубеж: всё, что библиотека не считает обычным публичным адресом.
  if (address.range() !== "unicast") return { allowed: false, reason: "служебный диапазон" };
  return { allowed: true, address: address.toString(), family: 4 };
}

function classifyIPv6(address: IPv6): AddressVerdict {
  if (address.zoneId) return { allowed: false, reason: "адрес с зоной интерфейса" };

  const embedded = embeddedIPv4(address);
  if (embedded) {
    const inner = classifyIPv4(embedded);
    if (!inner.allowed) return { allowed: false, reason: `IPv4 внутри IPv6: ${inner.reason}` };
    return { allowed: true, address: address.toRFC5952String(), family: 6 };
  }

  for (const { range, reason } of BLOCKED_V6) {
    if (address.match(range)) return { allowed: false, reason };
  }
  if (!address.match(GLOBAL_UNICAST_V6)) return { allowed: false, reason: "адрес вне глобального диапазона" };
  if (address.range() !== "unicast") return { allowed: false, reason: "служебный диапазон" };
  return { allowed: true, address: address.toRFC5952String(), family: 6 };
}

/**
 * Можно ли соединяться с адресом. Принимает IPv4 и IPv6 в любой записи, включая
 * восьмеричную и шестнадцатеричную (`0177.0.0.1`, `0x7f.1`), — они приводятся к обычной.
 * Всё, что не разбирается как IP-адрес, запрещено.
 */
export function classifyAddress(input: string): AddressVerdict {
  const text = input.trim().replace(/^\[(.*)\]$/, "$1");
  // Библиотека читает «::a.b.c.d» как «::ffff:a.b.c.d», а система соединится с другим адресом
  // (::/96). Чтобы проверенный и настоящий адрес не расходились, такая запись запрещена целиком.
  if (/^::\d{1,3}(\.\d{1,3}){3}(%.*)?$/.test(text)) return { allowed: false, reason: "устаревшая IPv4-совместимая запись" };
  let parsed: IPv4 | IPv6;
  try {
    parsed = ipaddr.parse(text);
  } catch {
    return { allowed: false, reason: "не IP-адрес" };
  }
  return parsed.kind() === "ipv4" ? classifyIPv4(parsed as IPv4) : classifyIPv6(parsed as IPv6);
}

export function isPublicAddress(input: string): boolean {
  return classifyAddress(input).allowed;
}

/** Имена, которые по определению ведут внутрь сети. Проверяется само имя и любой его поддомен. */
const BLOCKED_HOST_SUFFIXES = [
  "localhost",
  "localdomain",
  "local",
  "internal",
  "intranet",
  "lan",
  "home",
  "corp",
  "home.arpa",
] as const;

export type HostVerdict =
  /** В адресе записан IP — его нужно проверить `classifyAddress`. */
  | { kind: "ip"; address: string }
  /** Обычное доменное имя — его нужно разрешить и проверить каждый полученный адрес. */
  | { kind: "name"; name: string }
  | { kind: "blocked"; reason: string };

const HOST_LABEL = /^[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?$/;
const NUMERIC_LABEL = /^(0x[0-9a-f]*|[0-9]+)$/;

/**
 * Разбор имени хоста из адреса. Ожидается `URL.hostname` (WHATWG уже привёл десятичную,
 * восьмеричную и шестнадцатеричную записи IPv4 к обычной), но функция безопасна и для сырой строки:
 * хвостовая точка снимается, а всё похожее на IP-адрес в нестандартной записи проверяется как адрес.
 */
export function inspectHostname(rawHostname: string): HostVerdict {
  let host = rawHostname.trim().toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  if (host.endsWith(".")) host = host.slice(0, -1);
  if (host === "") return { kind: "blocked", reason: "пустое имя хоста" };
  if (host.length > 253) return { kind: "blocked", reason: "слишком длинное имя хоста" };

  if (host.includes(":")) {
    return ipaddr.IPv6.isValid(host) ? { kind: "ip", address: host } : { kind: "blocked", reason: "некорректный адрес IPv6" };
  }

  const labels = host.split(".");
  const last = labels[labels.length - 1];
  if (NUMERIC_LABEL.test(last)) {
    // Имя заканчивается числом — это IPv4 в какой-то записи (127.1, 0x7f000001, 2130706433) либо мусор.
    if (!ipaddr.IPv4.isValid(host)) return { kind: "blocked", reason: "некорректный IP-адрес" };
    return { kind: "ip", address: ipaddr.IPv4.parse(host).toString() };
  }

  if (labels.some((label) => label.length > 63 || !HOST_LABEL.test(label))) {
    return { kind: "blocked", reason: "некорректное имя хоста" };
  }
  if (labels.length < 2) return { kind: "blocked", reason: "имя без домена ведёт во внутреннюю сеть" };
  for (const suffix of BLOCKED_HOST_SUFFIXES) {
    if (host === suffix || host.endsWith(`.${suffix}`)) {
      return { kind: "blocked", reason: `имена «${suffix}» ведут во внутреннюю сеть` };
    }
  }
  return { kind: "name", name: host };
}
