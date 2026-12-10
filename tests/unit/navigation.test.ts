import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import app from "../../messages/ru/app.json";
import {
  findNavItem,
  getNavItem,
  groupNavItems,
  isNavItemActive,
  NAV_GROUPS,
  NAV_ITEMS,
  NAV_KEYS,
  visibleNavItems,
} from "@/config/navigation";
import { CABINET_PREFIXES, ROUTES } from "@/config/routes";
import { PERMISSIONS } from "@/server/auth/permissions";

const keysOf = (items: ReadonlyArray<{ key: string }>) => items.map((item) => item.key);

describe("меню кабинета", () => {
  it("описывает каждый раздел ровно один раз", () => {
    expect(keysOf(NAV_ITEMS).sort()).toEqual([...NAV_KEYS].sort());
    expect(new Set(NAV_ITEMS.map((item) => item.href)).size).toBe(NAV_ITEMS.length);
  });

  it("берёт адреса из ROUTES, и все они — разделы кабинета", () => {
    const routes = ROUTES as Record<string, unknown>;
    for (const item of NAV_ITEMS) {
      expect(routes[item.key], `ROUTES.${item.key}`).toBe(item.href);
      expect(CABINET_PREFIXES as readonly string[], item.href).toContain(item.href);
    }
  });

  it("у каждого пункта есть существующее право, группа и иконка", () => {
    for (const item of NAV_ITEMS) {
      expect(PERMISSIONS as readonly string[], item.key).toContain(item.permission);
      expect(NAV_GROUPS as readonly string[], item.key).toContain(item.group);
      expect(item.icon, item.key).toBeTruthy();
    }
  });

  it("у каждого пункта и каждой группы есть подпись в текстах", () => {
    const items = app.nav.items as Record<string, string>;
    const groups = app.nav.groups as Record<string, string>;
    for (const item of NAV_ITEMS) expect(items[item.key]?.trim(), `nav.items.${item.key}`).toBeTruthy();
    for (const group of NAV_GROUPS) expect(groups[group]?.trim(), `nav.groups.${group}`).toBeTruthy();
    // Лишних подписей нет: удалённый раздел не оставляет текст-сироту.
    expect(Object.keys(items).sort()).toEqual([...NAV_KEYS].sort());
  });

  it("у каждого пустого раздела есть описание и текст пустого состояния", () => {
    const sections = app.sections as Record<string, { description: string; emptyTitle: string; emptyText: string }>;
    const placeholders = NAV_KEYS.filter((key) => !["home", "billing", "settings"].includes(key));
    expect(Object.keys(sections).sort()).toEqual([...placeholders].sort());
    for (const key of placeholders) {
      expect(sections[key].description.trim(), key).toBeTruthy();
      expect(sections[key].emptyTitle.trim(), key).toBeTruthy();
      expect(sections[key].emptyText.trim(), key).toBeTruthy();
    }
  });

  it("менеджеру не показывает Каналы, Рассылки, Дожимы и Тарифы", () => {
    const visible = keysOf(visibleNavItems("MANAGER"));
    for (const hidden of ["channels", "broadcasts", "followups", "billing"]) expect(visible).not.toContain(hidden);
    expect(visible).toEqual([
      "home",
      "inbox",
      "contacts",
      "pipeline",
      "calls",
      "knowledge",
      "reports",
      "analytics",
      "settings",
    ]);
  });

  it("владельцу показывает все разделы", () => {
    expect(keysOf(visibleNavItems("OWNER"))).toEqual(keysOf(NAV_ITEMS));
  });

  it("раскладывает пункты по группам без потерь и пропускает пустые группы", () => {
    const owner = groupNavItems(visibleNavItems("OWNER"));
    expect(owner.map((entry) => entry.group)).toEqual([...NAV_GROUPS]);
    expect(owner.flatMap((entry) => keysOf(entry.items)).sort()).toEqual([...NAV_KEYS].sort());

    const manager = groupNavItems(visibleNavItems("MANAGER"));
    expect(manager.find((entry) => entry.group === "agent")?.items.map((item) => item.key)).toEqual(["knowledge"]);
    expect(groupNavItems([])).toEqual([]);
  });

  it("определяет активный раздел по адресу, не путая похожие пути", () => {
    expect(findNavItem("/settings/team")?.key).toBe("settings");
    expect(findNavItem("/inbox")?.key).toBe("inbox");
    expect(findNavItem("/inboxes")).toBeUndefined();
    expect(findNavItem("/")).toBeUndefined();
    expect(isNavItemActive(getNavItem("home"), "/home")).toBe(true);
    expect(isNavItemActive(getNavItem("home"), "/homepage")).toBe(false);
  });

  it("страница раздела проверяет то же право, что и пункт меню", () => {
    // Скрытый пункт меню — не защита: сверяем право в самой странице с правом пункта.
    for (const item of NAV_ITEMS) {
      if (item.key === "settings") continue; // раздел «Настройки» проверяет права по своим страницам
      const file = path.resolve(process.cwd(), "src/app/(app)", item.key, "page.tsx");
      const source = fs.readFileSync(file, "utf8");
      expect(source, file).toContain(`requirePagePermission("${item.permission}")`);
      expect(source, file).toContain(`sectionMetadata("${item.key}")`);
    }
  });
});
