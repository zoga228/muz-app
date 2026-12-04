import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TENANT_MODELS } from "@/server/db/tenant";

/** Каждая модель с полем workspaceId обязана быть в списке слоя доступа — иначе её можно прочитать без фильтра. */
describe("список моделей воркспейса", () => {
  it("совпадает со схемой базы", () => {
    const schema = fs.readFileSync(path.resolve(process.cwd(), "prisma/schema.prisma"), "utf8");
    const withWorkspaceId: string[] = [];
    for (const match of schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
      if (/^\s*workspaceId\s+String/m.test(match[2])) withWorkspaceId.push(match[1]);
    }
    expect([...TENANT_MODELS].sort()).toEqual(withWorkspaceId.sort());
  });
});
