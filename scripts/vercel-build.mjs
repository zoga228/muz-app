/**
 * Сборка на Vercel (`vercel-build` в package.json — Vercel запускает его вместо `build`).
 *
 * Перед сборкой основной выкладки (production) применяются новые миграции: `prisma migrate deploy`
 * только добавляет недостающие миграции и ничего не удаляет. Пробные выкладки (preview) базу не трогают:
 * у них та же база, и ветка с незаконченной миграцией не должна её менять.
 */
import { spawnSync } from "node:child_process";

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit", shell: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (process.env.VERCEL_ENV === "production") {
  run("npx", ["prisma", "migrate", "deploy"]);
} else {
  console.log("[vercel-build] не production — миграции пропущены");
}
run("npm", ["run", "build"]);
