# Fixed stack: exact versions and gotchas (checked 2026-12-04)

Method: `npm view` against the live registry plus official docs fetched today. Nothing was installed or run, so every "works together" claim is from docs and metadata, not from a spike. Items I could not confirm are in `unverified`.

## 0. Version table (npm `latest` unless noted)

| Package | Version to pin | Notes |
|---|---|---|
| next / create-next-app / eslint-config-next | 16.5.0 | Released 2026-12-02. engines `node >=20.9.0`. A security release is announced for 2026-12-15, so expect 16.5.x. |
| react / react-dom | 19.3.1 | `@types/react` 19.3.3 |
| typescript | **5.9.3, not `latest`** | `latest` is 7.0.2 (native compiler, no JS compiler API). `typescript-eslint` 8.74.0 and `eslint-config-next` 16.5.0 declare peer `typescript >=4.8.4 <6.1.0`. The create-next-app 16.5.0 bundle pins `typescript: "^5"`. 6.0.3 is the last 6.x. |
| tailwindcss / @tailwindcss/postcss | 4.3.5 | create-next-app bundle pins 4.3.3 |
| prisma (CLI) | **7.10.1 (dist-tag `prev`), not `latest`** | `latest` is `8.0.0-rc.40`, a release candidate with a different architecture. engines for 7.10.1: `^20.19 \|\| ^22.12 \|\| >=24`. |
| @prisma/client / @prisma/adapter-pg | 7.10.1 | `latest` is still 7.10.1 for both. adapter-pg depends on `pg ^8.16.3`. |
| pg | 8.23.1 | |
| pg-boss | 12.41.0 | Published 2026-12-04. ESM-only (`"type":"module"`), node >=22.12, PostgreSQL >=13. `maint-v10` is 10.4.2. |
| next-auth | 4.24.15 (`latest`), **5.0.0-beta.32 (`beta`)** | v5 is still beta; last publish 2026-07-20. Peers: `next ^14 \|\| ^15 \|\| ^16`, `nodemailer ^7.0.7 \|\| ^8.0.5`. |
| @auth/core / @auth/prisma-adapter | 0.41.3 / 2.11.3 | Adapter peer is `@prisma/client >=2.26.0 \|\| ... \|\| >=6`. |
| better-auth (comparison) | 1.7.29 | Peers: `next ^14\|\|^15\|\|^16`, `prisma` and `@prisma/client ^5\|\|^6\|\|^7`, `pg ^8`. |
| @anthropic-ai/sdk | 1.17.0 | 1.0.0 shipped 2026-10-21. Peer `zod ^3.25.0 \|\| ^4.0.0`. |
| vitest | 5.1.2 | node `^22.12 \|\| ^24 \|\| >=26`; peer `vite ^6.4 \|\| ^7 \|\| ^8` (vite is 8.4.1). |
| @playwright/test | 1.65.2 | node >=20 |
| next-intl | 4.16.3 | Peer `next ^12..^16` |
| zod | 4.6.7 | |
| embedded-postgres | **18.7.0-beta.19, not `latest`** | `latest` is 19.0.0-beta.20 (PostgreSQL 19.0). Every release carries a `-beta.N` suffix. ESM-only. |
| @electric-sql/pglite / pglite-socket | 0.6.1 / 0.3.1 | |
| nodemailer | 10.6.3 | node >=20. Use 8.0.11 if staying on next-auth (peer cap). |
| tsx | 4.23.15 | |
| lucide-react | 1.87.0 | Now 1.x |
| recharts | 3.11.3 | Now 3.x |
| @dnd-kit/core / sortable | 6.3.1 / 10.0.0 | core last published 2024-12. Successor `@dnd-kit/react` is 0.5.3 (pre-1.0). |
| pdf-parse | 2.4.5 | Last published 2025-10-29. Pins `pdfjs-dist 5.4.296` and `@napi-rs/canvas 0.1.80`. |
| unpdf | 2.2.3 | Published 2026-11-26; bundles PDF.js 6.5.438. |
| mammoth | 1.13.0 | |
| cheerio | 1.2.0 | node >=20.18.1 |
| @mozilla/readability | 0.6.0 | |
| jsdom | 31.0.1 | **Requires node `^22.22.2 \|\| ^24.15 \|\| >=26`, so it does not install cleanly on Node 22.18.** jsdom 29 needs ^22.13. |
| linkedom | 0.18.15 | node >=16 |
| Extras checked | next-themes 0.4.6, shadcn CLI 4.24.1, radix-ui 1.8.1, @base-ui/react 1.9.0, ipaddr.js 2.5.0, robots-parser 3.0.3, file-type 22.3.0, eslint 10.16.0 | `undici` 8.14.1 needs node >=22.19; undici 7 needs >=20.18.1. `@elevenlabs/ui` is not an npm package (404). |

Node on the dev machine (22.18) satisfies everything recommended below. It fails only jsdom 30+ and undici 8. Current Node lines: 22.23.5, 24.23.0, 26.14.0 (https://nodejs.org/dist/index.json).

## 1. Next.js 16.5

Sources: https://nextjs.org/docs/app/guides/upgrading/version-16, https://nextjs.org/blog/next-16-4, https://nextjs.org/blog/next-16-5, https://nextjs.org/docs/app/api-reference/file-conventions/proxy, https://nextjs.org/docs/app/api-reference/config/typescript, https://nextjs.org/docs/app/api-reference/cli/create-next-app

- **Requirements:** Node >=20.9, TypeScript >=5.1.
- **TypeScript 7:** it has no JS compiler API, so `next build` shells out to the project-local `tsc` and loses Next's route-aware error rewriting.
- **`middleware.ts` is now `proxy.ts`** (root or `src/`). Export `proxy` (named or default). It runs on the Node.js runtime only; setting `runtime` throws. `skipMiddlewareUrlNormalize` became `skipProxyUrlNormalize`.
  - Without a `matcher` it runs on every request, including `_next/static`.
  - Server Functions are POSTs to their page route, so a matcher exclusion also skips them. Always re-check auth inside each Server Function and Route Handler.
- **Async request APIs:** sync access is removed. `cookies()`, `headers()`, `draftMode()`, `params` and `searchParams` must be awaited. Use the generated global helpers `PageProps<'/x/[id]'>`, `LayoutProps`, `RouteContext` (`npx next typegen`).
- **Turbopack is the default** for `dev` and `build`. A custom `webpack` config fails the build unless you pass `--webpack`. Config lives at top-level `turbopack`. Dev output goes to `.next/dev`, and a lockfile blocks a second `next dev` on the same project.
- **Cache Components:** `cacheComponents: true` (plus `partialPrefetching: true`) replaces `experimental.ppr`, `dynamicIO` and `useCache`.
  - Recommended for every app since 16.4, enabled by default in new create-next-app projects, and due to become the default in Next 17.
  - Caching is opt-in via `'use cache'` with `cacheLife()` and `cacheTag()` (now stable, no `unstable_` prefix).
  - Uncached or request-time data outside `<Suspense>` is a build error. `cookies()` cannot be called inside `'use cache'`.
  - Official auth guide: https://nextjs.org/docs/app/guides/authentication-with-cache-components
- **Cache invalidation:** `revalidateTag(tag)` with one argument is a type error; use `revalidateTag(tag, 'max')`. For read-your-writes in Server Actions use `updateTag(tag)`. `refresh()` from `next/cache` refreshes the client router.
- **Typed routes:** top-level `typedRoutes: true` (not experimental). Types go to `.next/types`; cast non-literal hrefs with `as Route`.
- **Removed:** `next lint` (and lint during build), the `eslint` config key, AMP, `serverRuntimeConfig` / `publicRuntimeConfig`, `unstable_rootParams`. Parallel route slots need an explicit `default.tsx`. `next-env.d.ts` should be gitignored.
- **Version-matched docs:** `node_modules/next/dist/docs/` (for example `01-app/02-guides/...`). `AGENTS.md` points there and `next dev` keeps that block current.
- **Non-interactive scaffold** (flags are from the docs; the command was not executed):
  `npx create-next-app@16.5.0 . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --cache-components --no-react-compiler --agents-md --no-agent-feedback --yes`
  - `--yes` means "previous preferences or defaults", so pass every flag explicitly.
  - Other flags: `--biome`, `--no-linter`, `--skip-install`, `--disable-git`, `--empty`, `--api`, `--rspack`, `--reset-preferences`.

## 2. Prisma: pin 7.10.1

Sources: https://www.prisma.io/docs/orm/release-status, https://www.prisma.io/docs/orm/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7, https://www.prisma.io/docs/v7/prisma-orm/quickstart/postgresql, https://www.prisma.io/docs/orm/v7/reference/prisma-config-reference

- **Trap:** `npm i prisma` or `npx prisma@latest` installs Prisma ORM 8 RC. It has a different client API and "no compatibility between release candidates is promised". Use `npm i -D prisma@7.10.1`, and `npx prisma@7` in CI. The v7 docs live under `/docs/orm/v7`, `/docs/v7/getting-started` and `/docs/cli/v7`; the default docs now describe v8.
- **Support window:** v7 gets fixes for 18 months after 8.0 GA. v6 support ended 2026-11-19.
- **Generator:** `provider = "prisma-client"` (not `prisma-client-js`), and `output` is required, for example `output = "../src/generated/prisma"`. Import from `@/generated/prisma/client`, not `@prisma/client`. Gitignore the folder and run `prisma generate` in `postinstall`.
- **Datasource:** the `datasource db` block has only `provider`. `url`, `directUrl` and `shadowDatabaseUrl` moved to the config file.
- **Config file:** `prisma.config.ts`; projects initialised with 7.10+ get `prisma7.config.ts`.
  ```ts
  import "dotenv/config";
  import { defineConfig } from "prisma/config";
  export default defineConfig({
    schema: "prisma/schema.prisma",
    migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
    datasource: { url: process.env.DATABASE_URL! },
  });
  ```
  - `.env` is not auto-loaded any more.
  - `env("DATABASE_URL")` throws on every CLI command, including `generate`, when the variable is unset. Use `process.env` instead.
- **Driver adapter is mandatory:**
  `new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })`
  - `datasources` and `datasourceUrl` constructor options are gone.
  - Pool defaults are node-pg's (connection timeout 0); set timeouts explicitly.
  - Invalid TLS certificates are no longer ignored (P1010).
- **Seed:** configured in `migrations.seed`, not `package.json#prisma.seed`. `migrate dev` and `migrate reset` no longer seed, and `migrate dev` / `db push` no longer run `generate`. Run `npx prisma generate` and `npx prisma db seed` yourself. `--skip-generate` and `--skip-seed` are removed.
- **Removed:** `$use` middleware (use `$extends`), Metrics, MongoDB.
- **ESM:** docs require `"type": "module"`, `module: ESNext`, `moduleResolution: bundler`, `target: ES2023`.
- **Local migrations:** `npx prisma migrate dev --name init` needs a role that can create the shadow database (the embedded superuser can). Use `npx prisma migrate deploy` in the automated dev start and in production.

## 3. Auth

Sources: https://better-auth.com/blog/authjs-joins-better-auth, https://authjs.dev/getting-started/installation, https://authjs.dev/reference/core/errors, https://authjs.dev/getting-started/providers/nodemailer, https://authjs.dev/getting-started/adapters/prisma, https://better-auth.com/docs/adapters/prisma, https://better-auth.com/docs/plugins/magic-link, https://better-auth.com/docs/integrations/next

- **Status:** Auth.js v5 never went stable; `next-auth@beta` is 5.0.0-beta.32 and the install docs still say `npm install next-auth@beta`. On 2025-09-22 the project became "part of Better Auth". It receives security and urgent fixes only, and the maintainers "strongly recommend new projects to start with Better Auth". The stated exception is stateless sessions with no database, which does not apply here.
- **Next 16:** supported (peer `^16`). Docs show `export { auth as proxy } from "@/auth"` in `proxy.ts`.
- **Prisma 7:** the adapter's peer range admits v7, but its docs do not mention the `prisma-client` generator or driver adapters.
- **Magic link + password on Auth.js:**
  - The Nodemailer provider requires a database adapter ("not possible to enable email sign in without using a database"). Token lifetime is 24 h.
  - Dev mode: override `sendVerificationRequest({ identifier, url, provider })` to `console.log(url)`.
  - Credentials requires JWT sessions. `UnsupportedStrategy` is "Thrown when a Credentials provider is present but the JWT strategy is not enabled". With an adapter you must set `session: { strategy: "jwt" }`.
  - Credentials "does not persist data in the database"; you own hashing, reset and rate limiting.
  - `nodemailer` must be 7.x or 8.x.
- **Better Auth 1.7.29:**
  - `emailAndPassword: { enabled: true }` plus `magicLink({ sendMagicLink: async ({ email, url, token }) => ... })`. Link lifetime defaults to 300 s.
  - `prismaAdapter(prisma, { provider: "postgresql" })` from `better-auth/adapters/prisma`. Docs cover Prisma 7 and say Prisma 8 is not supported yet.
  - Schema: `npx auth@latest generate`, then `prisma migrate dev`.
  - Route: `app/api/auth/[...all]/route.ts` with `toNextJsHandler(auth)`. Session: `auth.api.getSession({ headers: await headers() })`. Put `nextCookies()` last in the plugin list.
  - `getSessionCookie()` in `proxy.ts` is for optimistic redirects only; the docs label it "NOT SECURE".
  - Gotcha: a magic link that verifies an account whose email was never confirmed removes its existing password and revokes its sessions.

## 4. pg-boss 12.41

Sources: https://pgboss.io/introduction, https://pgboss.io/api/constructor, https://pgboss.io/api/queues, https://pgboss.io/api/jobs, https://pgboss.io/api/workers, https://pgboss.io/api/scheduling, https://pgboss.io/api/ops, https://pgboss.io/api/adapters, https://unpkg.com/pg-boss@12.41.0/dist/index.d.ts

- **Import:** `import { PgBoss } from 'pg-boss'`. It is a named export only; there is no default export.
- **Setup:** `new PgBoss(connectionString | options)`, then `boss.on('error', ...)`, then `await boss.start()`. Start creates and migrates schema `pgboss` under advisory locks.
- **Queues must exist.** `send()` to an unknown queue rejects with `Queue <name> does not exist`.
  - `createQueue(name, { policy, deadLetter, retryLimit, retryDelay, retryBackoff, retryDelayMax, expireInSeconds, retentionSeconds, deleteAfterSeconds, partition })`.
  - Defaults: retryLimit 2, retryDelay 0 s, no backoff, expire 15 min, retention 14 days, deleteAfter 7 days.
  - Policies: `standard`, `short`, `singleton`, `stately`, `exclusive`, `key_strict_fifo`. The last gives FIFO per `singletonKey`, which fits one-conversation-at-a-time processing.
  - The dead-letter queue must be created first.
- **Send:** `send(name, data?, options?)` returns `Promise<string | null>`. Null means it was deduplicated or throttled.
  - Options: `priority`, `id`, `startAfter`, `singletonKey`, `singletonSeconds`, `singletonNextSlot`, `group`, retry and expiry overrides, `db`.
  - Helpers: `sendAfter(name, data, options, value)`, `sendThrottled(name, data, options, seconds, key)`, `sendDebounced(...)`.
- **Work:** `work(name, options?, handler)`. The handler receives an array of jobs. Each job has `id`, `name`, `data`, `retryCount` and `signal` (an AbortSignal). Throwing fails the job and triggers retry.
  - Options: `batchSize` (1), `pollingIntervalSeconds` (2), `localConcurrency` (1), `includeMetadata`, `perJobResults`.
  - `teamSize` no longer exists. `priority` and `orderByCreatedOn` are ignored since 12.30.
- **Schedule:** `schedule(name, cron, data?, options?)` with `tz` (default UTC), `key` (several schedules per queue), `missed: 'skip' | 'once'`, `precision`. Cron takes 5 fields, or 6 with seconds first. Schedules are checked every 30 s (`cronMonitorIntervalSeconds`) and are safe with multiple instances.
  - Daily 19:00 Almaty: `await boss.createQueue('daily-report'); await boss.schedule('daily-report', '0 19 * * *', null, { tz: 'Asia/Almaty' })`.
- **Transactional enqueue:** `boss.send(q, data, { db: fromPrisma(tx) })` inside `prisma.$transaction`. Requires Prisma 7 and `@prisma/adapter-pg`. `fromPrisma` cannot be the constructor `db`.
- **Shutdown:** `stop({ graceful: true, timeout: 30000, close: true })`.
- **Web process:** a send-only instance can set `supervise: false, schedule: false`. `useListenNotify` (default false) needs a session-pinned connection, so it does not work through PgBouncer in transaction mode.
- **Worker process:** `"worker": "tsx --env-file=.env src/worker/index.ts"` and `"worker:dev": "tsx watch --env-file=.env src/worker/index.ts"`.

## 5. Postgres on Windows without Docker

Sources: https://github.com/leinelissen/embedded-postgres, https://pglite.dev/docs/pglite-socket, https://pgboss.io/database-backends, https://neon.com/pricing, `winget search PostgreSQL.PostgreSQL`

| Option | Verdict |
|---|---|
| **embedded-postgres 18.7.0-beta.19** | Real PostgreSQL binaries (zonky builds) pulled in through an npm optional dependency. `@embedded-postgres/windows-x64` exists for 18.7 (112 MB unpacked). Options: `databaseDir` (default `./data/db`), `port`, `user`, `password`, `persistent: true`. Methods: `initialise()`, `start()`, `createDatabase()`, `stop()`. The Windows package has a `postinstall` step, so `--ignore-scripts` breaks it. Being real Postgres over TCP, it suits Prisma migrate (shadow DB) and pg-boss with separate web and worker processes. |
| PGlite + pglite-socket | Single-connection engine behind a multiplexer; "not all use cases are guaranteed"; no SSL. pg-boss supports PGlite in-process only (`backend: 'pglite'`, `fromPglite`), which does not fit two processes. Not recommended as the dev database. |
| winget / EDB | `winget install PostgreSQL.PostgreSQL.18` (18.7-2 is available; 17.12-2 as well). Robust, but it is an installer with a Windows service and admin rights. Documented fallback. |
| Neon free | $0, no card. 100 CU-hours and 1 GB per project. Compute suspends after 5 idle minutes and cannot be kept on. A worker polling every 2 s keeps it awake, so the monthly compute allowance will not last a full month of continuous running (my inference). Fine for staging or as a fallback. |

Recommended `npm run dev` flow:
1. `scripts/dev-db.ts`: if `DATABASE_URL` is set, use it (Docker compose, winget or Neon). Otherwise start embedded Postgres on a non-default port (for example 54329) with data in `.data/pg`, and write the URL into the child environment.
2. Run `prisma migrate deploy`, then the seed.
3. Start `next dev` and the worker (for example with `concurrently`).

Still ship `docker-compose.yml` (postgres:18, web, worker) for people who have Docker.

## 6. Tailwind v4 + shadcn

Sources: https://tailwindcss.com/docs/installation/framework-guides/nextjs, https://ui.shadcn.com/docs/theming, https://ui.shadcn.com/docs/cli, https://ui.shadcn.com/docs/dark-mode/next

- **Tailwind setup:** `npm install tailwindcss @tailwindcss/postcss postcss`. `postcss.config.mjs` has `plugins: { "@tailwindcss/postcss": {} }`. CSS starts with `@import "tailwindcss";`. `components.json` sets `tailwind.config: ""`.
- **Token location in `globals.css`:**
  - `@import "tailwindcss"; @import "shadcn/tailwind.css"; @custom-variant dark (&:is(.dark *));`
  - `@theme inline { --color-background: var(--background); ... --radius-lg: var(--radius); }` maps tokens to utilities.
  - `:root { ... }` and `.dark { ... }` hold the raw values in `oklch()`.
  - `@layer base { * { @apply border-border outline-ring/50 } body { @apply bg-background text-foreground } }`.
  - Token set: background, foreground, card, popover, primary, secondary, muted, accent (each with `-foreground`), destructive, border, input, ring, chart-1..5, sidebar-*, radius.
  - New colour: add `--warning` to `:root` and `.dark`, then `--color-warning: var(--warning)` in `@theme inline`.
- **shadcn CLI 4.x:** `npx shadcn@latest init` (alias `create`).
  - Flags: `-t next`, `-b base|radix|aria`, `-p <preset>`, `-d` (same as `--template=next --preset=nova`), `-y`, `--css-variables`, `--rtl`.
  - The docs example style is `base-nova`. The remembered `new-york` style and `tw-animate-css` import no longer match the docs.
- **Dark mode:** `next-themes` 0.4.6. Client `ThemeProvider` wrapper; `<html lang="ru" suppressHydrationWarning>`; `<ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>`.

## 7. next-intl 4.16 without locale routing

Source: https://next-intl.dev/docs/getting-started/app-router/without-i18n-routing

- `messages/ru.json` (later `kk.json`).
- `next.config.ts`: `export default createNextIntlPlugin()(nextConfig)` from `next-intl/plugin`.
- `src/i18n/request.ts`: `export default getRequestConfig(async () => { const locale = 'ru'; return { locale, messages: (await import(`../../messages/${locale}.json`)).default }; })`.
- Root layout wraps children in `<NextIntlClientProvider>`.
- Use `useTranslations('Ns')` in sync components and `await getTranslations('Ns')` in async ones.
- No `[locale]` segment and no proxy are needed.
- Adding kk later: read a `locale` cookie in `request.ts` via `await cookies()`. That makes the config request-time, so with Cache Components it must sit under `<Suspense>` and outside `'use cache'`.
- Set `timeZone: 'Asia/Almaty'` in the request config; the default is the server's zone.

## 8. Text extraction and site crawling

**Documents** (run in the worker, not in a Next route):

| Format | Library | Notes |
|---|---|---|
| PDF | `unpdf` 2.2.3 | `const pdf = await getDocumentProxy(new Uint8Array(buf)); const { totalPages, text } = await extractText(pdf, { mergePages: true })`. No canvas needed for text. Parses on the event loop, so wrap in a timeout and check `pdf.numPages` first. https://github.com/unjs/unpdf |
| PDF (alternative) | `pdf-parse` 2.4.5 | v2 is class-based: `const p = new PDFParse({ data }); const r = await p.getText(); await p.destroy()`. The v1 `pdf(buffer)` function is gone. Pulls a native `@napi-rs/canvas`. |
| Scanned PDF | Claude `document` block | Base64 PDF, limits 32 MB per request and 600 pages. |
| DOCX | `mammoth` 1.13.0 | `mammoth.extractRawText({ buffer })`. Legacy `.doc` is not supported. |
| TXT | `TextDecoder` | Try `new TextDecoder('utf-8', { fatal: true })`, fall back to `windows-1251` (common for RU/KZ files). |

Verify type by magic bytes (`file-type`), and cap size and page count.

**Crawling:**
- `fetch` + `cheerio` 1.2.0 for links and meta.
- `@mozilla/readability` 0.6.0 over `linkedom` 0.18.15 (`parseHTML(html).document`) for main text. jsdom 31 will not install on Node 22.18.
- `robots-parser` 3.0.3 for robots.txt, including its `Sitemap:` lines.
- Parse `/sitemap.xml` and sitemap indexes with cheerio in `xmlMode`.
- Caps: about 30-50 pages, depth 2, same host, concurrency 2-3, HTML only.

**SSRF rules to implement** (https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html). Apply them to the crawler, to tenant-configured outbound webhooks (at save time and at send time), and to any media URL fetch.

1. **URL shape:** parse with WHATWG `URL`. Allow only `http:` and `https:`, ports 80 and 443, no userinfo. Reject `localhost`, `*.localhost`, `*.local`, `*.internal` and single-label hosts.
2. **Resolve and check every A and AAAA record;** reject if any is non-public.
   - IPv4: 0.0.0.0/8, 10/8, 100.64/10, 127/8, 169.254/16 (cloud metadata), 172.16/12, 192.0.0/24, 192.0.2/24, 192.168/16, 198.18/15, 198.51.100/24, 203.0.113/24, 224/4, 240/4.
   - IPv6: `::`, `::1`, `::ffff:0:0/96` (unwrap and re-check), `64:ff9b::/96`, `2001:db8::/32`, `fc00::/7`, `fe80::/10`, `ff00::/8`, plus 6to4 and Teredo embeddings.
   - Check after URL parsing so decimal, octal and hex IP forms are normalised. `ipaddr.js` `range() !== 'unicast'` or Node `net.BlockList` both work.
3. **DNS rebinding:** validate inside the connection's own `lookup` so the checked IP is the connected IP. Use an undici `Agent({ connect: { lookup } })` with `fetch` from the same undici package (undici 7 on Node 22.18).
4. **Redirects:** `redirect: 'manual'`, at most 3-5 hops, and re-run rules 1-3 on every `Location`.
5. **Limits:** connect 5 s, headers 10 s, total 15-20 s (`AbortSignal.timeout`). Cap the body at 2-5 MB while streaming, counting decompressed bytes; do not trust `Content-Length`. Allow only expected content types.
6. **Request hygiene:** never forward tenant cookies or auth headers. Send a fixed User-Agent. Never echo raw upstream bodies or errors back to the tenant.
7. **Defence in depth:** egress firewall on the worker in production. Next's image optimiser already blocks local IPs (`images.dangerouslyAllowLocalIP` is false by default; `maximumRedirects` is 3).

## 9. Encrypting channel tokens at rest

Sources: https://nodejs.org/api/crypto.html, https://csrc.nist.gov/pubs/sp/800/38/d/final, https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html

- **Cipher:** `crypto.createCipheriv('aes-256-gcm', key32, iv)` with a fresh `randomBytes(12)` IV per value and the 16-byte tag from `getAuthTag()`.
- **AAD:** `setAAD(Buffer.from(`${tenantId}:${channelId}:${field}`))`, so a ciphertext cannot be copied to another row.
- **Stored format (TEXT column):** `v1.<keyId>.<iv b64url>.<tag b64url>.<ciphertext b64url>`.
- **Keys:** `ENCRYPTION_KEYS="k1:<base64 32 bytes>,k2:..."` and `ENCRYPTION_ACTIVE_KEY_ID=k1`. Validate length at boot. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
- **Rotation:**
  1. Add k2 and make it active. Writes use k2; reads select the key by the stored `keyId`.
  2. A pg-boss job re-encrypts rows whose `keyId` is not active.
  3. Remove k1.
  Per-tenant data keys wrapped by a KMS key can come later without changing the format (bump `v`).
- **Related:** store API keys and webhook secrets you only need to verify as SHA-256 hashes, not ciphertext. Never log plaintext. Decrypt only in the provider layer.

## 10. Anthropic SDK 1.x

Source: the Claude API reference bundled with the CLI (cached 2026-11-03) and the registry; migration guide https://platform.claude.com/docs/en/api/migration-2026-10-21

- `@anthropic-ai/sdk` 1.0.0 is the first release that sends API version `2026-10-21` by default. On that version, `temperature`, `top_p` and `top_k` return 400 on every model.
- Tool loop: `client.beta.messages.toolRunner({...})` with `betaZodTool` from `@anthropic-ai/sdk/helpers/beta/zod`, or a manual loop on `stop_reason === 'tool_use'`. Return all `tool_result` blocks in one user message.
- Changed on current models:
  - Forced `tool_choice` of `any` or `tool` returns 400 on Opus 5.5, Sonnet 5.5 and Fable 5.1/5.2. Use `auto` plus `strict: true`.
  - Assistant prefill is removed.
  - `thinking: { type: 'enabled', budget_tokens }` is removed. Use `{ type: 'adaptive' }` and `output_config.effort`.
  - Structured output goes in `output_config.format`.
  - Check for `stop_reason: 'refusal'` before reading content.
- Current model IDs, with no date suffix: `claude-opus-5-5` ($4/$20 per MTok), `claude-sonnet-5-5` ($2/$10), `claude-haiku-5-5` ($0.10/$0.50 up to 100K-token prompts). Make the ID an env var.

## 11. Commonly remembered APIs that are now wrong

| Remembered | Now |
|---|---|
| `middleware.ts`, `export function middleware`, edge runtime | `proxy.ts`, `export function proxy`, Node runtime only |
| `params.id`, sync `cookies()` / `headers()` | Promises; must be awaited |
| `next dev --turbopack`, `next lint`, `experimental.ppr` / `dynamicIO`, `experimental.typedRoutes` | Turbopack is default; lint removed; `cacheComponents`; top-level `typedRoutes` |
| `revalidateTag('x')`, `unstable_cacheLife` / `unstable_cacheTag` | `revalidateTag('x', 'max')` or `updateTag`; `cacheLife` / `cacheTag` |
| `npm i typescript` gives 5.x | Gives 7.0.2; pin `^5` |
| `npm i prisma` gives the stable ORM | Gives 8.0.0-rc; pin 7.10.1 |
| `provider = "prisma-client-js"`, `url = env(...)` in schema, `new PrismaClient()`, import from `@prisma/client`, `package.json#prisma.seed`, auto-seed and auto-generate on migrate, auto `.env` | `prisma-client` with required `output`; URL in `prisma.config.ts`; mandatory `PrismaPg` adapter; import from the generated path; `migrations.seed`; explicit `generate` and `db seed`; `import "dotenv/config"` |
| "Auth.js v5 is stable" / "actively developed" | Still `5.0.0-beta.32`; security-only under Better Auth |
| next-auth email provider with any nodemailer | Peer is `^7.0.7 \|\| ^8.0.5`; latest nodemailer is 10 |
| `import PgBoss from 'pg-boss'`, implicit queues, single-job handler, `teamSize`, `onComplete` | Named `{ PgBoss }`; `createQueue` first; handler gets an array; `localConcurrency` and `batchSize`; dead-letter queues |
| `tailwind.config.js` with `darkMode: 'class'`, `@tailwind base` | CSS-first: `@import "tailwindcss"`, `@theme inline`, `@custom-variant dark` |
| shadcn `new-york` style, `tw-animate-css`, Radix only | `base-nova` in docs, `@import "shadcn/tailwind.css"`, `--base base\|radix\|aria` |
| `const pdf = require('pdf-parse'); pdf(buf)` | `new PDFParse({ data }).getText()` then `destroy()` |
| jsdom for Readability on any Node 22 | jsdom 30+ needs Node >=22.22.2; use linkedom |
| Anthropic `temperature`, `budget_tokens`, forced `tool_choice`, prefill, dated model IDs | See section 10 |


---

## Decisions

- **Pin exact versions and never install `latest` blindly. In particular: typescript 5.9.3 (what create-next-app 16.5 scaffolds as ^5), prisma 7.10.1, embedded-postgres 18.7.0-beta.19.** — The `latest` tags for these three are a native TS 7 that typescript-eslint and eslint-config-next do not accept (peer <6.1.0), a Prisma 8 release candidate with a different API, and PostgreSQL 19.0. All were confirmed in the registry today.
- **Stay on Prisma ORM 7.10.1 with generator `prisma-client`, output `src/generated/prisma`, `@prisma/adapter-pg`, a config file with `import "dotenv/config"` and `migrations.seed: "tsx prisma/seed.ts"`. Do not adopt Prisma 8 until it is GA and the auth adapter supports it.** — Prisma's own release-status page calls v8 a release candidate with no compatibility promised between RCs. Better Auth's Prisma adapter says v8 is not supported. v7 is supported for 18 months after 8.0 GA.
- **Auth: recommend Better Auth 1.7.x (email+password built in, magic-link plugin, Prisma 7 adapter, database sessions) instead of next-auth v5 beta. This deviates from the literal 'Auth.js' in the fixed stack, so the owner must confirm it. Hide auth behind a thin `getSession()` / `requireUser()` module either way.** — Auth.js v5 is still beta (5.0.0-beta.32, last publish July 2026), is security-fix-only since joining Better Auth, and its maintainers recommend Better Auth for new projects. On Auth.js, password login forces JWT sessions with no server-side revocation, hashing and reset are hand-rolled, and nodemailer is capped at 8.x. Better Auth covers 'email link or password' natively with revocable sessions.
- **If the owner insists on literal Auth.js: next-auth@5.0.0-beta.32, @auth/prisma-adapter@2.11.3, nodemailer@8.0.11, `session: { strategy: 'jwt' }`, Nodemailer provider plus Credentials, and `export { auth as proxy }` in proxy.ts.** — This is the only configuration the docs support for magic link and password together: the email provider needs the adapter, and Credentials throws UnsupportedStrategy without JWT.
- **Magic-link email goes through an `EmailSender` interface with two implementations: `ConsoleEmailSender` (logs the link; default in dev) and `SmtpEmailSender` (nodemailer), selected by `EMAIL_PROVIDER`.** — Matches the project's two-implementation rule and lets login work today with no SMTP account. Both auth libraries expose a send hook (`sendMagicLink` / `sendVerificationRequest`) that receives the URL.
- **Scaffold with create-next-app 16.5.0 and keep Cache Components on. Wrap the authenticated subtree in `<Suspense>`, keep session and tenant reads out of `'use cache'`, and add `'use cache'` only on public pages. Fallback if a library blocks: set `cacheComponents: false`.** — Next recommends it for all apps since 16.4, enables it by default in new projects, and makes it the default in Next 17. Starting greenfield avoids a later migration. Compatibility of the auth library and next-intl with it is not yet proven, hence the fallback.
- **Use `proxy.ts` only for optimistic redirects (cookie presence). Enforce authentication and tenant authorisation inside every Server Function, Route Handler and data-access function.** — Next docs: Server Functions are POSTs to their page route, so a matcher change can silently drop proxy coverage, and proxy is described as a last resort.
- **Local database: `npm run dev` starts embedded-postgres (PG 18, data in `.data/pg`, non-default port) when `DATABASE_URL` is unset, then runs `prisma migrate deploy` and the seed, then web and worker. Use it for tests as well. Ship docker-compose.yml, and document winget PostgreSQL 18 and Neon as fallbacks.** — It is the only no-Docker, no-installer option that is real multi-connection Postgres, which Prisma's shadow database and a two-process pg-boss setup need. PGlite is single-connection and pg-boss supports it in-process only. This path is not yet run on the machine, so the fallbacks stay documented.
- **pg-boss 12.41 in a separate `npm run worker` (tsx) process. Define all queues in one `ensureQueues()` module, with dead-letter queues and explicit retry/backoff per queue. Use `key_strict_fifo` or `singletonKey` per conversation, `sendDebounced` for message bursts, `sendAfter` for follow-ups, `schedule(..., { tz: 'Asia/Almaty' })` for the 19:00 job, and `fromPrisma(tx)` for transactional enqueue.** — Queues must exist before `send`, and the defaults (2 retries, no backoff, 15-minute expiry) are wrong for external channel APIs. Per-key FIFO and transactional enqueue map directly onto chat ordering and outbox needs.
- **Keep one `.env` file as the single source for Next, the Prisma CLI and the worker. Load it with `tsx --env-file=.env` in the worker and `import "dotenv/config"` in the Prisma config. Validate env with zod at boot.** — Prisma 7 no longer auto-loads `.env`. Next additionally reads `.env.local`, which the worker and the Prisma CLI would not see, so the processes would drift.
- **Set `"type": "module"` and tsconfig `moduleResolution: bundler`, and confirm with a first-day spike that Next 16.5, the Prisma 7 generated client, pg-boss and embedded-postgres build and run on Windows.** — Prisma 7 docs require ESM, and pg-boss and embedded-postgres are ESM-only. The combination was verified from metadata only, not executed.
- **Document extraction runs in the worker: unpdf for PDF (pinned, with timeout and page cap), mammoth for DOCX, TextDecoder with a windows-1251 fallback for TXT, and Claude PDF document blocks for scanned PDFs. Fall back to pdf-parse 2.4.5 if unpdf 2.x misbehaves on Node 22.18.** — unpdf is actively released and needs no native canvas for text. pdf-parse has had no release in 13 months and pulls a native canvas binary. Keeping parsers out of Next routes avoids bundling issues and event-loop blocking.
- **Crawler: fetch + cheerio + @mozilla/readability over linkedom, robots-parser, hard page/time/size caps, and one shared `safeFetch` module implementing the SSRF rules (IP-range blocklist, lookup-pinned undici 7 Agent, manual redirects re-validated per hop, streaming size cap). Reuse `safeFetch` for tenant webhooks and media downloads.** — jsdom 31 and undici 8 do not install cleanly on Node 22.18. A single guarded fetch path closes SSRF for every tenant-supplied URL, not only the onboarding crawler.
- **Channel tokens: AES-256-GCM with a random 12-byte IV, AAD bound to tenant/channel/field, stored as `v1.<keyId>.<iv>.<tag>.<ct>`. Keys come from `ENCRYPTION_KEYS` with `ENCRYPTION_ACTIVE_KEY_ID`; rotation is a background re-encryption job. API keys and verification-only secrets are stored as SHA-256 hashes.** — Standard authenticated encryption using node:crypto only. The key id in the envelope makes rotation zero-downtime, and AAD prevents moving a ciphertext between tenants.
- **Build for Node 22.18+ now (`engines: >=22.18`) and run CI and production on Node 24 LTS.** — Everything recommended installs on 22.18. Several newer packages (jsdom 30+, undici 8) already require later 22.x or 24, so 24 LTS is the safer production target.
- **Anthropic: @anthropic-ai/sdk 1.17.0 direct, model ID from env, no sampling parameters, no forced `tool_choice`, no prefill, adaptive thinking with `output_config.effort`, tool loop via `toolRunner` + `betaZodTool` or a manual loop, and explicit handling of `stop_reason: 'refusal'`.** — SDK 1.x defaults to API version 2026-10-21, where the commonly remembered parameters return 400 on current models.

## Owner steps

1. Decide the auth library: approve Better Auth (recommended, but a deviation from the literal 'Auth.js' in the stack) or insist on next-auth v5 beta with JWT sessions.
2. Confirm Cache Components stays enabled (the Next 16.5 default for new apps), with the agreed fallback of turning it off if a library blocks.
3. On the dev machine, run the terminal as a normal (non-Administrator) user and allow the Windows Firewall / antivirus prompt for the bundled postgres.exe the first time `npm run dev` starts.
4. Only if embedded Postgres fails on this machine: approve the fallback, either `winget install PostgreSQL.PostgreSQL.18` (needs admin/UAC and a superuser password) or a free Neon project (account, region, connection string).
5. Decide whether to upgrade Node on the dev machine (latest 22.x is 22.23.5; LTS is 24.23.0) and approve Node 24 LTS for CI and production.
6. Create an Anthropic Console account with billing, issue an API key, and choose the model tier for the sales agent (cost against quality).
7. Choose an SMTP or transactional email provider, create the account, and add SPF/DKIM DNS records on the sending domain. Until then, login links are printed to the console.
8. Generate the production secrets (auth secret and the 32-byte token-encryption key) and keep an offline backup of the encryption key. Losing it makes every stored channel token unrecoverable.
9. Choose production Postgres hosting (PostgreSQL 17 or 18; pg-boss needs 13+) and provide a direct connection string for the worker.
10. Allow the one-time Playwright browser download (`npx playwright install chromium`) on the dev machine.

## Unverified

- Nothing was installed or executed. That Next 16.5 + Prisma 7.10.1 generated client + pg-boss 12.41 + embedded-postgres build and run together on this Windows 11 machine is inferred from docs and registry metadata only.
- embedded-postgres on Windows: the README support matrix lists Windows x64 only up to PostgreSQL 17.0, although `@embedded-postgres/windows-x64@18.7.0-beta.19` exists on npm. Behaviour under an Administrator shell, with spaces or non-ASCII characters in the user path, with antivirus, and stale `postmaster.pid` after a crash were not found in docs.
- Whether `"type": "module"` is actually required in a Next.js app using Prisma 7 (the docs state it for plain Node projects), and whether the Prisma 7 generated client compiles cleanly under Turbopack.
- Whether `@auth/prisma-adapter` 2.11.3 type-checks against a Prisma 7 client generated to a custom output path. The peer range allows v7, but the adapter docs do not cover the new generator or driver adapters; a type mismatch is my inference.
- next-auth 5.0.0-beta.32 and Better Auth 1.7.29 behaviour with `cacheComponents: true`. No library-specific confirmation was found, only Next's generic authentication-with-cache-components guide, which I did not read in full.
- next-intl 4.16.3 with Cache Components when the locale comes from a cookie and there is no `[locale]` segment. Sources only cover the root-params approach; next-intl's Turbopack compatibility on Next 16.5 was also not checked.
- unpdf 2.2.3 on Node 22.18: a summary of its README said it runs on 'Node.js 24+', while the bundled pdfjs-dist 6.5.438 declares `>=22.13.0 || >=24`. Needs a spike.
- PGlite: whether `prisma migrate dev` (shadow database) or pg-boss work over pglite-socket. No authoritative source was found; only third-party wrappers claim it.
- pg-boss: whether `createQueue` on an existing queue is a silent no-op; the `stop()` `wait` option; events and payloads on /api/events (not fetched). The database-backends page shows `import PgBoss, { fromPglite }`, which contradicts the 12.41.0 type declarations (named export only).
- That `Asia/Almaty` resolves to the current UTC+5 offset in Node 22.18's ICU data and in pg-boss's cron parser.
- Neon: available regions, Postgres versions, LISTEN/NOTIFY behaviour and pooled-versus-direct connection strings were not on the pricing page. The statement that a continuously polling worker exhausts the free compute allowance is my inference.
- Zod 4 API changes (for example `z.email()`, the `error` parameter replacing `required_error`), lucide-react 1.x and recharts 3.x breaking changes were not re-fetched today. The Auth.js docs sample still uses the zod 3 `required_error` syntax.
- ElevenLabs UI: the docs returned HTTP 429. Confirmed only that `@elevenlabs/ui` is not an npm package (`@elevenlabs/cli` is 1.16.1). Its install command and whether its components assume the Radix or the Base UI shadcn base are unknown.
- shadcn: whether Base UI is the default `--base`, and compatibility of the shadcn chart component with recharts 3.11.
- Better Auth details not fetched today: the organization (multi-tenant) plugin, default password hashing algorithm, and the exact tables its generator creates.
- Prisma 8 GA date. The September blog said four to eight weeks, and it is still RC on 2026-12-04, so the Prisma 7 end-of-support date is undefined.
- create-next-app 16.5.0 template pins (typescript ^5, eslint ^10, tailwindcss 4.3.3, @types/node ^20) were read by grepping the published bundle, not by running it. Whether `--yes` plus explicit flags suppresses every prompt was not executed.
- Anthropic SDK and model details come from the Claude API reference bundled with the CLI (cached 2026-11-03) and the registry; platform.claude.com was not fetched live today.
- Node 22 end-of-life date and the PostgreSQL 18 Docker image data-directory layout were not checked.
- pdf-parse 2.4.5 Next.js/Turbopack worker setup (its troubleshooting doc was not fetched; the npm page returned 403).
