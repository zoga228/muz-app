import { describe, expect, it } from "vitest";
import { CABINET_PREFIXES, isCabinetPath, ROUTES, safeNextPath } from "@/config/routes";

describe("safeNextPath: куда вести после входа", () => {
  it("внутренний путь возвращается как есть, вместе с параметрами", () => {
    expect(safeNextPath("/inbox")).toBe("/inbox");
    expect(safeNextPath("/settings/team?tab=invites#list")).toBe("/settings/team?tab=invites#list");
    expect(safeNextPath(ROUTES.invite("abc_DEF-123"))).toBe("/invite/abc_DEF-123");
  });

  it("пустое значение ведёт на запасной путь", () => {
    expect(safeNextPath(undefined)).toBe(ROUTES.home);
    expect(safeNextPath(null)).toBe(ROUTES.home);
    expect(safeNextPath("")).toBe(ROUTES.home);
    expect(safeNextPath("", ROUTES.welcome)).toBe(ROUTES.welcome);
  });

  it("внешние адреса отклоняются", () => {
    for (const value of [
      "https://evil.example",
      "http://evil.example/home",
      "//evil.example",
      "//evil.example/home",
      "javascript:alert(1)",
      "data:text/html,x",
      "mailto:a@b.c",
      "evil.example",
      "home",
      " /home",
    ]) {
      expect(safeNextPath(value), value).toBe(ROUTES.home);
    }
  });

  it("обратные косые отклоняются: браузер читает их как прямые", () => {
    for (const value of ["/\\evil.example", "\\\\evil.example", "/home\\..\\x", "\\/evil.example"]) {
      expect(safeNextPath(value), value).toBe(ROUTES.home);
    }
  });

  it("пробелы и управляющие символы отклоняются: браузер выбрасывает их и склеивает «//»", () => {
    for (const value of ["/\t/evil.example", "/\n/evil.example", "/\r/evil.example", "/\u0000/evil.example", "/ /evil.example", "/home\u007f"]) {
      expect(safeNextPath(value), JSON.stringify(value)).toBe(ROUTES.home);
    }
  });

  it("путь возвращается нормализованным", () => {
    expect(safeNextPath("/home/../inbox")).toBe("/inbox");
  });

  it("точки в пути не схлопываются в «//»", () => {
    for (const value of ["/.//evil.example", "/%2e//evil.example", "/%2E//evil.example", "/a/..//evil.example", "/./%2e//evil.example"]) {
      expect(safeNextPath(value), value).toBe(ROUTES.home);
    }
  });

  it("результат всегда остаётся на нашем сайте", () => {
    const origin = "https://app.example";
    for (const value of ["/home", "//evil.example", "/\\evil.example", "/\t/evil.example", "/.//evil.example", "/%2e//evil.example", "https://evil.example", "/invite/x?next=//evil.example"]) {
      expect(new URL(safeNextPath(value), origin).origin, value).toBe(origin);
    }
  });
});

describe("isCabinetPath: что требует входа", () => {
  it("разделы кабинета и всё, что внутри них", () => {
    for (const prefix of CABINET_PREFIXES) {
      expect(isCabinetPath(prefix), prefix).toBe(true);
      expect(isCabinetPath(`${prefix}/anything/deeper`), prefix).toBe(true);
    }
    expect(isCabinetPath(ROUTES.settingsTeam)).toBe(true);
    expect(isCabinetPath(ROUTES.welcome)).toBe(true);
  });

  it("публичные страницы не требуют входа", () => {
    for (const path of [
      ROUTES.landing,
      ROUTES.start,
      ROUTES.login,
      ROUTES.signup,
      ROUTES.forgotPassword,
      ROUTES.resetPassword,
      ROUTES.invite("token"),
      "/api/auth/sign-in/email",
      "/dev/outbox",
      "/a/salon",
    ]) {
      expect(isCabinetPath(path), path).toBe(false);
    }
  });

  it("совпадение только по целому сегменту пути", () => {
    expect(isCabinetPath("/homepage")).toBe(false);
    expect(isCabinetPath("/inbox-archive")).toBe(false);
    expect(isCabinetPath("/settingsx/team")).toBe(false);
    expect(isCabinetPath("/x/home")).toBe(false);
  });
});
