/**
 * Часовые пояса для настроек воркспейса. Список короткий и осмысленный: Казахстан и страны,
 * где чаще всего работают клиенты. Файл не зависит от сервера — его читает и форма настроек.
 * Подписи — в `messages/ru/settings.json` (`workspace.timezones.<key>`).
 */
export const DEFAULT_WORKSPACE_TIME_ZONE = "Asia/Almaty";

export const WORKSPACE_TIME_ZONES = [
  // С 2024 года весь Казахстан живёт в одном поясе, поэтому города не перечисляем.
  { id: "Asia/Almaty", key: "kazakhstan" },
  { id: "Asia/Bishkek", key: "bishkek" },
  { id: "Asia/Tashkent", key: "tashkent" },
  { id: "Asia/Dushanbe", key: "dushanbe" },
  { id: "Asia/Baku", key: "baku" },
  { id: "Asia/Tbilisi", key: "tbilisi" },
  { id: "Asia/Yerevan", key: "yerevan" },
  { id: "Asia/Dubai", key: "dubai" },
  { id: "Europe/Istanbul", key: "istanbul" },
  { id: "Europe/Moscow", key: "moscow" },
  { id: "Asia/Yekaterinburg", key: "yekaterinburg" },
  { id: "Asia/Novosibirsk", key: "novosibirsk" },
  { id: "Europe/Berlin", key: "berlin" },
  { id: "Europe/London", key: "london" },
  { id: "UTC", key: "utc" },
] as const;

export type WorkspaceTimeZoneKey = (typeof WORKSPACE_TIME_ZONES)[number]["key"];

/** Проверка, что строка — существующий пояс IANA (а не только один из нашего списка). */
export function isValidTimeZone(value: string): boolean {
  if (typeof value !== "string" || value.length === 0 || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Смещение пояса от UTC в заданный момент в виде «UTC+5» или «UTC+5:30». */
export function formatUtcOffset(timeZone: string, at: Date): string {
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value;
  // «GMT+05:00» → «UTC+5», «GMT» → «UTC»
  const match = part?.match(/^GMT([+-])(\d{2}):(\d{2})$/);
  if (!match) return "UTC";
  const hours = String(Number(match[2]));
  return `UTC${match[1] === "-" ? "−" : "+"}${hours}${match[3] === "00" ? "" : `:${match[3]}`}`;
}
