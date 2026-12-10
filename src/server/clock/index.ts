/**
 * Единый источник времени. Код не вызывает `new Date()` и `Date.now()` напрямую —
 * только `now()`: так в автотестах время можно подменить целиком.
 */

let override: (() => Date) | undefined;

export function now(): Date {
  return override ? override() : new Date();
}

/** Только для тестов: зафиксировать время или вернуть настоящее (`undefined`). */
export function setClockForTests(value: Date | (() => Date) | undefined): void {
  if (value === undefined) override = undefined;
  else if (value instanceof Date) {
    // Снимок: дальнейшие изменения переданного объекта не сдвигают «тестовое сейчас».
    const fixed = value.getTime();
    override = () => new Date(fixed);
  }
  else override = value;
}

/** Смещение часового пояса в миллисекундах (местное время минус UTC) в заданный момент. */
export function timeZoneOffsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Начало календарного месяца в часовом поясе воркспейса, как момент в UTC. */
export function startOfMonthInTimeZone(at: Date, timeZone: string): Date {
  const local = new Date(at.getTime() + timeZoneOffsetMs(at, timeZone));
  const localMidnightAsUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1);
  // Смещение берём на момент самой полуночи: при переводе часов оно может отличаться от текущего.
  const guess = new Date(localMidnightAsUtc - timeZoneOffsetMs(at, timeZone));
  return new Date(localMidnightAsUtc - timeZoneOffsetMs(guess, timeZone));
}
