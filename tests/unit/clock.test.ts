import { afterEach, describe, expect, it } from "vitest";
import { now, setClockForTests, startOfMonthInTimeZone, timeZoneOffsetMs } from "@/server/clock";

const HOUR = 60 * 60 * 1000;
const iso = (value: string): Date => new Date(value);
const startOf = (at: string, timeZone: string): string => startOfMonthInTimeZone(iso(at), timeZone).toISOString();

afterEach(() => {
  setClockForTests(undefined);
});

describe("now() и подмена часов", () => {
  it("без подмены возвращает настоящее время", () => {
    const before = Date.now();
    const value = now().getTime();
    const after = Date.now();
    expect(value).toBeGreaterThanOrEqual(before);
    expect(value).toBeLessThanOrEqual(after);
  });

  it("фиксированная дата возвращается каждый раз новой копией", () => {
    const fixed = iso("2026-12-31T18:30:00.000Z");
    setClockForTests(fixed);
    const first = now();
    const second = now();
    expect(first.toISOString()).toBe("2026-12-31T18:30:00.000Z");
    expect(first).not.toBe(second);
    expect(first).not.toBe(fixed);

    // Изменение полученного значения не сдвигает подменённые часы.
    first.setUTCFullYear(1999);
    expect(now().toISOString()).toBe("2026-12-31T18:30:00.000Z");
  });

  it("функция-источник позволяет двигать время между вызовами", () => {
    let current = iso("2026-01-01T00:00:00Z").getTime();
    setClockForTests(() => new Date(current));
    expect(now().toISOString()).toBe("2026-01-01T00:00:00.000Z");
    current += 25 * HOUR;
    expect(now().toISOString()).toBe("2026-01-02T01:00:00.000Z");
  });

  it("undefined возвращает настоящие часы", () => {
    setClockForTests(iso("2000-01-01T00:00:00Z"));
    expect(now().getUTCFullYear()).toBe(2000);
    setClockForTests(undefined);
    expect(Math.abs(now().getTime() - Date.now())).toBeLessThan(1000);
  });

  it("новая подмена заменяет прежнюю", () => {
    setClockForTests(iso("2000-01-01T00:00:00Z"));
    setClockForTests(iso("2030-06-15T12:00:00Z"));
    expect(now().toISOString()).toBe("2030-06-15T12:00:00.000Z");
  });
});

describe("timeZoneOffsetMs", () => {
  it.each([
    ["Asia/Almaty", "2026-12-05T00:00:00Z", 5],
    // До 1 марта 2024 года Алматы жил по UTC+6.
    ["Asia/Almaty", "2023-06-01T00:00:00Z", 6],
    ["UTC", "2026-12-05T00:00:00Z", 0],
    ["Europe/Berlin", "2026-01-15T12:00:00Z", 1],
    ["Europe/Berlin", "2026-07-15T12:00:00Z", 2],
    ["America/New_York", "2026-01-15T12:00:00Z", -5],
    ["America/New_York", "2026-07-15T12:00:00Z", -4],
    ["Asia/Kolkata", "2026-07-15T12:00:00Z", 5.5],
    ["Asia/Kathmandu", "2026-07-15T12:00:00Z", 5.75],
  ])("%s в %s → UTC%+d ч", (timeZone, at, hours) => {
    expect(timeZoneOffsetMs(iso(at), timeZone)).toBe(hours * HOUR);
  });

  it("доли секунды не искажают смещение", () => {
    expect(timeZoneOffsetMs(iso("2026-12-05T10:20:30.999Z"), "Asia/Almaty")).toBe(5 * HOUR);
    expect(timeZoneOffsetMs(iso("2026-12-05T10:20:30.001Z"), "America/New_York")).toBe(-5 * HOUR);
  });
});

describe("startOfMonthInTimeZone: Asia/Almaty (UTC+5, без перевода часов)", () => {
  it.each([
    ["середина месяца", "2026-12-15T10:00:00Z", "2026-11-30T19:00:00.000Z"],
    ["первая секунда месяца по Алматы", "2026-11-30T19:00:00.000Z", "2026-11-30T19:00:00.000Z"],
    ["последняя миллисекунда предыдущего месяца", "2026-11-30T18:59:59.999Z", "2026-10-31T19:00:00.000Z"],
    // 23:30 UTC 31 декабря — в Алматы уже 04:30 1 января: это следующий месяц (и год).
    ["23:30 UTC последнего дня месяца", "2026-12-31T23:30:00Z", "2026-12-31T19:00:00.000Z"],
    ["18:30 UTC последнего дня месяца", "2026-12-31T18:30:00Z", "2026-11-30T19:00:00.000Z"],
    ["19:00 UTC последнего дня месяца", "2026-12-31T19:00:00Z", "2026-12-31T19:00:00.000Z"],
    ["конец февраля невисокосного года", "2027-02-28T18:59:59Z", "2027-01-31T19:00:00.000Z"],
    ["начало марта невисокосного года", "2027-02-28T19:00:00Z", "2027-02-28T19:00:00.000Z"],
    ["29 февраля високосного года", "2028-02-29T12:00:00Z", "2028-01-31T19:00:00.000Z"],
    ["начало марта високосного года", "2028-02-29T19:00:00Z", "2028-02-29T19:00:00.000Z"],
  ])("%s", (_name, at, expected) => {
    expect(startOf(at, "Asia/Almaty")).toBe(expected);
  });

  it("исторический переход Алматы с UTC+6 на UTC+5 (1 марта 2024)", () => {
    // Февраль 2024 начался ещё по UTC+6.
    expect(startOf("2024-02-15T12:00:00Z", "Asia/Almaty")).toBe("2024-01-31T18:00:00.000Z");
    // Март 2024 — уже по UTC+5: полночь 1 марта по новому времени.
    expect(startOf("2024-03-15T12:00:00Z", "Asia/Almaty")).toBe("2024-02-29T19:00:00.000Z");
    expect(startOf("2024-04-15T12:00:00Z", "Asia/Almaty")).toBe("2024-03-31T19:00:00.000Z");
  });

  it("результат — начало месяца: местное время 00:00 первого числа", () => {
    const start = startOfMonthInTimeZone(iso("2026-08-20T03:00:00Z"), "Asia/Almaty");
    const local = new Date(start.getTime() + timeZoneOffsetMs(start, "Asia/Almaty"));
    expect([local.getUTCDate(), local.getUTCHours(), local.getUTCMinutes(), local.getUTCSeconds(), local.getUTCMilliseconds()]).toEqual([
      1, 0, 0, 0, 0,
    ]);
  });

  it("каждый момент месяца даёт одно и то же начало", () => {
    const expected = "2026-05-31T19:00:00.000Z";
    for (let day = 0; day < 30; day += 1) {
      const at = new Date(iso("2026-05-31T19:00:00Z").getTime() + day * 24 * HOUR + 7 * HOUR);
      expect(startOfMonthInTimeZone(at, "Asia/Almaty").toISOString()).toBe(expected);
    }
  });
});

describe("startOfMonthInTimeZone: пояса с переводом часов", () => {
  it.each([
    // Берлин: летнее время с 29 марта 2026 (01:00 UTC) по 25 октября 2026 (01:00 UTC).
    ["зима", "2026-01-20T12:00:00Z", "2025-12-31T23:00:00.000Z"],
    ["март до перевода", "2026-03-10T12:00:00Z", "2026-02-28T23:00:00.000Z"],
    // Сейчас уже UTC+2, но месяц начался по UTC+1.
    ["март после перевода", "2026-03-30T12:00:00Z", "2026-02-28T23:00:00.000Z"],
    ["апрель", "2026-04-10T12:00:00Z", "2026-03-31T22:00:00.000Z"],
    ["октябрь до перевода", "2026-10-10T12:00:00Z", "2026-09-30T22:00:00.000Z"],
    // Сейчас уже UTC+1, но месяц начался по UTC+2.
    ["октябрь после перевода", "2026-10-30T12:00:00Z", "2026-09-30T22:00:00.000Z"],
    ["ноябрь", "2026-11-10T12:00:00Z", "2026-10-31T23:00:00.000Z"],
    ["первая секунда апреля", "2026-03-31T22:00:00Z", "2026-03-31T22:00:00.000Z"],
    ["последняя секунда марта", "2026-03-31T21:59:59Z", "2026-02-28T23:00:00.000Z"],
  ])("Europe/Berlin: %s", (_name, at, expected) => {
    expect(startOf(at, "Europe/Berlin")).toBe(expected);
  });

  it.each([
    // Нью-Йорк: летнее время с 8 марта 2026 (07:00 UTC) по 1 ноября 2026 (06:00 UTC).
    ["зима", "2026-01-20T12:00:00Z", "2026-01-01T05:00:00.000Z"],
    ["март до перевода", "2026-03-05T12:00:00Z", "2026-03-01T05:00:00.000Z"],
    ["март после перевода", "2026-03-20T12:00:00Z", "2026-03-01T05:00:00.000Z"],
    ["апрель", "2026-04-10T12:00:00Z", "2026-04-01T04:00:00.000Z"],
    // Перевод назад — в первый же день ноября: месяц начался по летнему времени.
    ["ноябрь до перевода, 1-го числа", "2026-11-01T05:30:00Z", "2026-11-01T04:00:00.000Z"],
    ["ноябрь после перевода", "2026-11-15T12:00:00Z", "2026-11-01T04:00:00.000Z"],
    ["декабрь", "2026-12-10T12:00:00Z", "2026-12-01T05:00:00.000Z"],
    // 03:59 UTC 1 ноября — в Нью-Йорке ещё 31 октября.
    ["последняя минута октября", "2026-11-01T03:59:00Z", "2026-10-01T04:00:00.000Z"],
    // Вечер по UTC — в Нью-Йорке ещё тот же месяц, хотя по UTC год уже сменился.
    ["новогодняя ночь по UTC", "2027-01-01T03:00:00Z", "2026-12-01T05:00:00.000Z"],
  ])("America/New_York: %s", (_name, at, expected) => {
    expect(startOf(at, "America/New_York")).toBe(expected);
  });

  it.each([
    ["UTC", "2026-12-31T23:30:00Z", "2026-12-01T00:00:00.000Z"],
    ["UTC", "2027-01-01T00:00:00Z", "2027-01-01T00:00:00.000Z"],
    ["Asia/Kolkata", "2026-07-15T12:00:00Z", "2026-06-30T18:30:00.000Z"],
    ["Asia/Kathmandu", "2026-07-15T12:00:00Z", "2026-06-30T18:15:00.000Z"],
    ["Pacific/Kiritimati", "2026-07-31T09:59:00Z", "2026-06-30T10:00:00.000Z"],
    ["Pacific/Kiritimati", "2026-07-31T10:00:00Z", "2026-07-31T10:00:00.000Z"],
    ["Pacific/Pago_Pago", "2026-08-01T10:59:00Z", "2026-07-01T11:00:00.000Z"],
  ])("другие пояса: %s, %s", (timeZone, at, expected) => {
    expect(startOf(at, timeZone)).toBe(expected);
  });

  it("не меняет переданную дату", () => {
    const at = iso("2026-03-30T12:00:00Z");
    startOfMonthInTimeZone(at, "Europe/Berlin");
    expect(at.toISOString()).toBe("2026-03-30T12:00:00.000Z");
  });

  it("неизвестный часовой пояс — ошибка, а не тихий UTC", () => {
    expect(() => startOfMonthInTimeZone(iso("2026-03-30T12:00:00Z"), "Mars/Olympus")).toThrow(RangeError);
  });
});
