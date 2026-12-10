<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Правила проекта muz.app

Источники истины: `docs/brief.md` (задание владельца), `PLAN.md` (план и решения), `DESIGN.md` (дизайн-система), `FEATURES.md` (чек-лист функций). Документы и комментарии в коде — на русском.

**Запрещено**
- Открывать, скачивать или копировать сайт и приложение Pleep (pleep.app): тексты, вёрстку, код, картинки. Все тексты пишем сами.
- Писать название продукта строкой. Только `BRAND_NAME` из `src/config/brand.ts`; в текстах интерфейса — подстановка `{brand}`.
- Сырые цвета в компонентах: никаких hex / rgb / hsl / oklch и классов палитры Tailwind (`bg-violet-500`, `text-gray-600`, `bg-white`, `bg-black`). Только семантические токены: `bg-background`, `bg-card`, `bg-muted`, `bg-primary`, `bg-accent`, `bg-inverse`, `text-foreground`, `text-muted-foreground`, `text-primary-foreground`, `text-accent-foreground`, `text-inverse-foreground`, `border-border`, `border-input`, `ring-ring`, `text-success` / `bg-success`, `text-warning` / `bg-warning`, `text-destructive` / `bg-destructive`, `shadow-float`. Все цвета заданы в `src/styles/tokens.css`. Проверка: `npm run lint:tokens`.
- Передавать статус одним цветом: статус — это иконка + слово.
- Секреты в коде и в git. Секреты — только в `.env`; токены каналов в базе — только зашифрованными (`src/server/crypto`).
- Останавливаться из-за отсутствия ключа или аккаунта: делаем интерфейс провайдера + настоящую реализацию + мок, выбор через `.env`.
- Запускать `prisma migrate reset` и удалять данные.

**Данные и права**
- Данные воркспейса читаются и пишутся только через `tenantDb(workspaceId)` из `src/server/db/tenant.ts`. `prisma` напрямую — только для глобальных таблиц (пользователи, сессии) и поиска канала по внешнему id в вебхуке.
- Каждая страница кабинета и каждое серверное действие начинается с `requireWorkspace()` или `requirePermission(...)` из `src/server/auth/session.ts`. Скрытый пункт меню — не защита.
- Права ролей — в `src/server/auth/permissions.ts` (`can`, `assertCan`).
- Время — только через `now()` из `src/server/clock`; в базе UTC.
- Любой адрес, полученный от пользователя, загружается только через `safeFetch` (`src/server/net/safe-fetch.ts`).
- Учёт использования — `recordUsage` / `hasCapacity` из `src/server/usage`; лимиты — в `src/config/plans.ts`.
- Секреты каналов и интеграций перед записью в базу — `encryptSecret(value, context)` / `encryptJson`, при чтении — `decryptSecret` / `decryptJson` из `src/server/crypto/secrets.ts`. `context` привязывает шифртекст к месту хранения (например, `channel:<id>`).
- Фоновая работа — только через очередь: очередь описывается в `src/server/queue/queues.ts` (имя + zod-схема данных), задача ставится `enqueue(...)`, обработчик лежит в `src/worker/handlers`. Проверки «пора ли» (дожимы, сводки, напоминания) — `registerDueCheck(...)`: они вызываются раз в минуту. Обработчик должен переживать повторный запуск той же задачи.
- Страница кабинета, закрытая правом роли, начинается с `requirePagePermission(...)` из `src/components/app-shell/page-guard.ts`: без права отвечает «не найдено».
- Переменные окружения — через `env()` из `src/config/env.ts`; новая переменная добавляется в схему и в `.env.example`. `env()` нельзя вызывать при отрисовке статических страниц: на сборке базы и секретов нет.

**Интерфейс**
- Тексты — только через next-intl: `messages/ru/<раздел>.json`, `useTranslations("<раздел>")` в клиентских компонентах, `getTranslations("<раздел>")` в серверных. Строк на русском в JSX быть не должно.
- Адреса страниц — из `src/config/routes.ts` (`ROUTES`).
- Затемнение под окном — `bg-overlay`; кольцо фокуса — класс `focus-ring`; типографика — `text-display`, `text-h1`…`text-h3`, `text-lead`, `text-body`, `text-small`; радиусы карточек — `rounded-card`, `rounded-hero`. Классы склеиваются через `cn` из `src/lib/utils.ts` — она знает эти имена.
- Компоненты — из `src/components/ui` (shadcn/ui на Base UI: у триггеров проп `render`, а не `asChild`). Иконки — `lucide-react`.
- Next.js 16: `proxy.ts` вместо `middleware.ts`; `cookies()`, `headers()`, `params`, `searchParams` — асинхронные. Перед тем как писать код на незнакомом API, читайте `node_modules/next/dist/docs/`.

**Команды**
- `npm run dev` — всё сразу (встроенный PostgreSQL, миграции, сайт, воркер). `npm run db` — только база.
- `npm run typecheck`, `npm run lint`, `npm run lint:tokens`, `npm test`, `npm run test:e2e` (сам поднимает отдельный сервер на порту 3100 с базой `muz_e2e`), `npm run build`.
- Снимок экрана: `npx tsx scripts/shot.ts <путь> <файл.png> [--dark] [--mobile] [--auth=owner|manager|user]` при запущенном `npm run dev`.
- Версии закреплены: TypeScript 5.9, Prisma 7.10 (не 8), embedded-postgres 18.x. Не обновлять без причины.
