import { describe, expect, it } from "vitest";
import { assertCan, can, ForbiddenError, PERMISSIONS, type Permission } from "@/server/auth/permissions";

/**
 * PLAN.md, раздел 4 «Роли». Менеджер: инбокс, контакты, воронка, звонки, просмотр базы знаний,
 * аналитики и отчётов, свои уведомления (плюс первый экран кабинета). Всё остальное — только владелец.
 */
const MANAGER_ALLOWED: Permission[] = [
  "home.view",
  "inbox.use",
  "contacts.use",
  "pipeline.use",
  "calls.use",
  "knowledge.view",
  "reports.view",
  "analytics.view",
  "notifications.self",
];

const OWNER_ONLY: Permission[] = [
  "knowledge.edit",
  "channels.manage",
  "integrations.manage",
  "broadcasts.manage",
  "followups.manage",
  "billing.manage",
  "api.manage",
  "team.manage",
  "workspace.manage",
];

describe("права ролей", () => {
  it("списки в тесте покрывают все права без пропусков и повторов", () => {
    expect([...MANAGER_ALLOWED, ...OWNER_ONLY].sort()).toEqual([...PERMISSIONS].sort());
  });

  it("владелец может всё", () => {
    for (const permission of PERMISSIONS) {
      expect(can("OWNER", permission), permission).toBe(true);
    }
  });

  it("набор прав менеджера — ровно как в плане", () => {
    const actual = PERMISSIONS.filter((permission) => can("MANAGER", permission));
    expect([...actual].sort()).toEqual([...MANAGER_ALLOWED].sort());
  });

  it("менеджеру недоступно всё, что только для владельца", () => {
    for (const permission of OWNER_ONLY) {
      expect(can("MANAGER", permission), permission).toBe(false);
    }
  });

  it("assertCan бросает ForbiddenError с названием права", () => {
    expect(() => assertCan("OWNER", "team.manage")).not.toThrow();
    expect(() => assertCan("MANAGER", "notifications.self")).not.toThrow();
    try {
      assertCan("MANAGER", "team.manage");
      expect.unreachable("менеджер не должен управлять командой");
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenError);
      expect((error as ForbiddenError).permission).toBe("team.manage");
    }
  });
});
