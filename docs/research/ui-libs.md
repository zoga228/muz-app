# UI component libraries: state on 2026-12-04 and recommendation

Everything below was checked today against official docs, the npm registry and GitHub. Nothing was installed or run, so install commands and patch lists come from docs and source reading, not from a test install.

## 0. Three findings that change the plan

| Finding | Evidence |
|---|---|
| **shadcn/ui defaults to Base UI since July 2026.** Radix is still supported, but a non-interactive `shadcn init` now produces Base UI unless you pass `-b radix`. | https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default |
| **The ElevenLabs UI registry host is failing for automated clients.** Every request to `ui.elevenlabs.io` from this environment returned HTTP 429 (curl got a Vercel Security Checkpoint page). shadcn's own registry directory marks `@elevenlabs-ui` as `unavailable`: 7-day availability 11%, 30-day 3%, last successful check 2026-10-20, `hidden: true`. The GitHub repo is alive (MIT, last commit 2026-11-16). | https://ui.shadcn.com/r/registries.json , https://github.com/elevenlabs/ui |
| **Vercel "AI SDK Elements" is end-of-life.** Its site says "This project will be deprecated at the end of November 2026"; it moved into shadcn/ui as copy-in "AI Elements" patterns. | https://elements.ai-sdk.dev/ , https://ui.shadcn.com/docs/changelog/2026-10-ai-elements |

## 1. shadcn/ui

MIT, 130k stars, pushed today. Copy-in source via CLI.

### Versions (npm, today)

| Package | Version | Note |
|---|---|---|
| `shadcn` (CLI) | 4.24.1 | |
| `next` / `react` | 16.5.0 / 19.3.1 | shadcn `next-app` template pins next 16.4.6 + react 19.3.1 + tailwind ^4 |
| `tailwindcss` | 4.3.5 | |
| `@base-ui/react` / `radix-ui` | 1.9.0 / 1.8.1 | |
| `recharts` | 3.11.3 | shadcn Chart is on Recharts v3 |
| `@tanstack/react-table` | 9.3.1 | shadcn Data Table guide uses the v9 API |
| `react-resizable-panels` | 4.27.0 | |
| `cmdk` / `sonner` / `vaul` | 1.1.1 / 2.0.8 / 1.1.2 | vaul repo last pushed 2025-10 |
| `react-hook-form` / `zod` / `@hookform/resolvers` | 7.92.0 / 4.6.7 / 7.0.10 | |
| `lucide-react` / `next-themes` / `tw-animate-css` / `cn` | 1.87.0 / 0.4.6 / 1.4.0 / 0.5.2 | |
| `@shadcn/react` | 0.3.1 | behaviour for Message Scroller and Questionnaire; peer react >=19 |

Every package above lists React 19 in its peer range, so npm 10.9 should not need `--legacy-peer-deps`. The shadcn React 19 page that recommends it describes itself as possibly outdated (https://ui.shadcn.com/docs/react-19).

### CLI and init flow (https://ui.shadcn.com/docs/cli, https://ui.shadcn.com/docs/installation/next)

- New project: `npx shadcn@latest init -t next` (alias `create`). Existing project: `npx create-next-app@latest`, then `npx shadcn@latest init`.
- `init` flags: `-t next|vite|start|react-router|laravel|astro`, `-b base|radix|aria`, `-p/--preset [code]`, `-d` (= `--template=next --preset=nova`), `-n/--name`, `--css-variables` (default true), `--monorepo`, `--rtl`, `--pointer`, `--reinstall`, `-f`.
- There is no `--base-color` flag; base colour comes from the preset or `components.json`.
- Presets: build one at ui.shadcn.com/create, then `init --preset <code>`. A preset encodes colours, theme, icon library, fonts and radius. `shadcn apply --only theme|font` re-themes an existing project.
- `add` flags: `--dry-run`, `--diff [path]`, `--view [path]`, `-o`, `-p <path>`, `-a`.
- Other commands: `view`, `search`/`list`, `docs <component>`, `info`, `build`, `migrate cn|icons|base-color|rtl|radix`, `eject` (irreversible).
- Agent skill: `npx skills add shadcn/ui`. This is an install; it is not needed for planning.

### Styles, bases, themes (read from `apps/v4/registry/*.ts` in shadcn-ui/ui)

- **Bases:** `base` (Base UI, default), `radix`, `aria` (React Aria).
- **Eight styles:** Vega (classic), Nova (reduced padding), Maia (rounded, spacious), Lyra (boxy, mono), Mira (compact), Luma (soft), Sera (editorial), Rhea (compact Luma).
- **Base colours:** neutral, stone, zinc, mauve, olive, mist, taupe. Fixed after init, except through `migrate base-color`.
- **Accent themes** include `violet` and `purple`.
- `components.json` still records `"style": "new-york"`; `default` is deprecated.

### Tokens (https://ui.shadcn.com/docs/theming, https://ui.shadcn.com/docs/tailwind-v4)

- Tailwind v4 only for new projects. Format is **oklch**, in `:root` and `.dark`, mapped with `@theme inline { --color-primary: var(--primary) }`.
- Dark mode: `@custom-variant dark (&:is(.dark *))` plus next-themes.
- The CSS imports `shadcn/tailwind.css`, which carries the `scroll-fade` and `shimmer` utilities. `tw-animate-css` replaces `tailwindcss-animate`.
- Full token list: `--radius` (0.625rem), `--background`, `--foreground`, `--card(-foreground)`, `--popover(-foreground)`, `--primary(-foreground)`, `--secondary(-foreground)`, `--muted(-foreground)`, `--accent(-foreground)`, `--destructive`, `--border`, `--input`, `--ring`, `--chart-1..5`, `--sidebar`, `--sidebar-foreground`, `--sidebar-primary(-foreground)`, `--sidebar-accent(-foreground)`, `--sidebar-border`, `--sidebar-ring`.
- Status colours are not built in beyond `--destructive`. The documented way is to add `--warning` / `--warning-foreground` to `:root` and `.dark`, then expose `--color-warning` in `@theme inline`.

Built-in `violet` theme values (overrides only; the rest comes from the base colour):

| Token | Light | Dark |
|---|---|---|
| primary | `oklch(0.491 0.27 292.581)` | `oklch(0.432 0.232 292.759)` |
| primary-foreground | `oklch(0.969 0.016 293.756)` | same |
| secondary | `oklch(0.967 0.001 286.375)` | `oklch(0.274 0.006 286.033)` |
| secondary-foreground | `oklch(0.21 0.006 285.885)` | `oklch(0.985 0 0)` |
| chart-1..5 | `0.811 0.111 293.571` / `0.606 0.25 292.717` / `0.541 0.281 293.009` / `0.491 0.27 292.581` / `0.432 0.232 292.759` | same |
| sidebar-primary | `oklch(0.541 0.281 293.009)` | `oklch(0.606 0.25 292.717)` |
| sidebar-primary-foreground | `oklch(0.969 0.016 293.756)` | same |

The chart ramp is a single violet hue, which suits the one-colour rule.

### Components (66 listed at https://ui.shadcn.com/docs/components)

| Component | Current state | Gotcha |
|---|---|---|
| Sidebar | `SidebarProvider/Sidebar/SidebarInset/SidebarRail/SidebarTrigger/SidebarMenu*`, `useSidebar`; variants `sidebar|floating|inset`; collapsible `offcanvas|icon|none`; Ctrl/Cmd+B | Has its own `--sidebar-*` tokens; mobile renders in a Sheet |
| Command | Built on cmdk on every base; includes `CommandDialog` | |
| Data Table | A guide, not a component: `add table` + `@tanstack/react-table` v9 (`tableFeatures()`, `create*RowModel()`, `<table.FlexRender />`) | Third-party table registries may still be v8 |
| Chart | Recharts v3; `ChartContainer` + `ChartConfig`; colours as `var(--chart-N)` | `ChartContainer` needs `min-h-*` or `aspect-*`; never `hsl(var(--chart-1))` |
| Field | `FieldSet/FieldLegend/FieldGroup/Field/FieldLabel/FieldDescription/FieldError/FieldSeparator/FieldContent/FieldTitle`; orientation vertical, horizontal, responsive; `FieldError` accepts Standard Schema issues (Zod) | The Forms page offers React Hook Form, TanStack Form, Formisch; the old `Form` wrapper appears to sit under "Legacy Docs" |
| Toast vs Sonner | New `toast` (July 2026) on Base UI primitives: `toast.add()`, `toast.promise`, types, actions, swipe. `sonner` is still documented on the Radix tab | The Base UI component list shows Toast and no Sonner |
| Drawer | Base UI tab: on `@base-ui/react`, no vaul (`swipeDirection`, `render={}`; needs `body{position:relative}` for iOS). Radix tab: still vaul (`direction`, `asChild`) | API differs per base |
| Resizable | react-resizable-panels v4; wrappers unchanged; prop is `orientation` | Raw v4 primitives were renamed (`Group`, `Separator`, `defaultSize="50%"`) |
| Chat set (June 2026) | `message-scroller`, `message`, `bubble`, `attachment`, `marker`. Presentational; the docs say the AI SDK is not required | Scroller: stick-to-bottom, turn anchoring, prepend-history preservation, jump-to-message; not virtualised |
| Trace, Code Block (Oct 2026) | Trace = agent step list with status. Code Block = Shiki (JS engine, lazy languages), `CodeBlockLine variant="added|removed|highlighted"`, line numbers, wrap, copy | Code Block renders diffs but does not compute them |
| Questionnaire (Aug 2026) | Multi-step questions with progress, prev/next/skip, resume, validation | Host owns persistence and branching |
| Others we need | Combobox, Calendar, Date Picker, Input Group, Input OTP, Item, Empty, Spinner, Kbd, Button Group, Native Select, Typography | |

**AI Elements (shadcn):** 21 copy-in patterns with no package: Chain of Thought, Chat, Checkpoint, Confirmation, Context, File Tree, Inline Citation, Message, Model Selector, Plan, Prompt Input, Queue, Reasoning, Sources, Stack Trace, Subagent, Suggestion, Task, Terminal, Test Results, Tool. Demos use the AI SDK, but the patterns are compositions of shadcn components (https://ui.shadcn.com/docs/ai-elements).

**Blocks:** `npx shadcn add dashboard-01`, `sidebar-07`, `login-03`, plus signup blocks. Charts gallery covers Area, Bar, Line, Pie, Radar, Radial, Tooltips (https://ui.shadcn.com/blocks).

### Registry mechanism (https://ui.shadcn.com/docs/registry/namespace, https://ui.shadcn.com/docs/registry/registry-index)

- `components.json` → `"registries": { "@acme": "https://…/{name}.json" }`, or an object with `url`, `headers`, `params`. `${ENV}` is expanded. `{style}` placeholder is optional.
- Install with `npx shadcn add @ns/item`; inspect first with `view @ns/item` or `add --dry-run`.
- Central index of 642 registries: https://ui.shadcn.com/r/registries.json. The CLI looks a namespace up there and writes it into `components.json`. The index carries health status.
- GitHub registries (June 2026): `npx shadcn add owner/repo/item` if `registry.json` is at the repo root. Private GitHub registries since Aug 2026.
- Items are JSON and the CLI does not execute them. Dependencies resolve across registries; on a path clash, "last one wins".
- `cn` moved to an npm package (`import { cn } from "cn"`); `lib/utils.ts` still re-exports it, so third-party items importing `@/lib/utils` keep working.

## 2. ElevenLabs UI

MIT, 2.5k stars, built on shadcn (style `new-york`, Radix flavour, lucide). Source: https://github.com/elevenlabs/ui (`apps/www/registry.json` and `registry/elevenlabs-ui/ui/*.tsx`). The docs site itself was unreachable (429), so this section is from the repo.

### Install (verbatim from the repo's setup doc)

- `npx shadcn@latest add https://ui.elevenlabs.io/r/<name>.json`
- `npx @elevenlabs/cli@latest components add <name>` (`@elevenlabs/cli` 1.16.1)
- All at once: `npx shadcn@latest add https://ui.elevenlabs.io/r/all.json`
- Index namespace: `@elevenlabs-ui` → `https://ui.elevenlabs.io/r/{name}.json`

Fallback while the host returns 429: the built items are in the repo at `https://raw.githubusercontent.com/elevenlabs/ui/main/apps/www/public/r/<name>.json` with file content inline. Items whose `registryDependencies` point at `ui.elevenlabs.io` will still fail, so copy those `.tsx` files by hand. The GitHub-registry shorthand does not apply because `registry.json` is not at the repo root.

### Components (17 UI items, 3 hooks, 11 blocks)

`<name>` in the install command is the first column.

| Name | npm deps | shadcn / registry deps | Needs ElevenLabs account? |
|---|---|---|---|
| `orb` | three, @react-three/fiber, @react-three/drei, @types/three | none | No. Props `colors:[hex,hex]`, `agentState: null|thinking|listening|talking`, `volumeMode: auto|manual`, `getInputVolume` |
| `waveform` | none | none | No (canvas; microphone variants use `getUserMedia`) |
| `live-waveform` | none | none | No (browser microphone) |
| `bar-visualizer` | none | none | No. Takes a `MediaStream`; has a demo mode with fake audio |
| `matrix` | none | none | No |
| `shimmering-text` | motion | none | No |
| `audio-player` | @radix-ui/react-slider, @radix-ui/react-dropdown-menu | button, dropdown-menu | No (uses `asChild`) |
| `scrub-bar` | none | progress | No |
| `message` | class-variance-authority | avatar | No |
| `conversation` | use-stick-to-bottom | button | No |
| `response` | streamdown | none | No (streaming markdown) |
| `voice-button` | none | button, live-waveform | No |
| `mic-selector` | none | button, card, dropdown-menu, live-waveform | No (uses `asChild`) |
| `transcript-viewer` | dev: @elevenlabs/elevenlabs-js (type only) | button, scrub-bar, hook `use-transcript-viewer` | Data shape only: needs character alignment in `CharacterAlignmentResponseModel` form |
| `voice-picker` | @elevenlabs/elevenlabs-js (type `ElevenLabs.Voice`) | button, badge, command, popover, orb, audio-player | Data shape: voice list (mockable); uses `asChild` |
| `conversation-bar` | **@elevenlabs/react** | button, card, separator, textarea, live-waveform | **Yes**: `agentId` plus `useConversation` session |
| `speech-input` | motion, lucide-react; hook `use-scribe` → **@elevenlabs/client** | button, skeleton | **Yes**: Scribe realtime token from your backend |

Hooks: `use-mobile`, `use-transcript-viewer`, `use-scribe`.

Blocks: `speaker-01`, `music-player-01/02` (presentational); `voice-chat-01/02/03`, `realtime-transcriber-01` (@elevenlabs/react); `transcriber-01`, `voice-form-01`, `voice-nav-01` (@elevenlabs/elevenlabs-js, plus `ai` and `zod` for the last two); `pong-01` (@upstash/redis).

Dependency versions today: three 0.187.0, @react-three/fiber 9.8.2, @react-three/drei 10.7.9, @elevenlabs/react 1.25.1, @elevenlabs/client 1.39.1, @elevenlabs/elevenlabs-js 2.81.0 (all MIT); streamdown 2.8.1 (Apache-2.0); use-stick-to-bottom 1.1.6; motion 15.0.0.

### Gotchas found in the source

1. `orb.tsx` loads a texture at runtime from `https://storage.googleapis.com/eleven-public-cdn/images/perlin-noise.png`. Self-host it in `/public`.
2. Orb colours are a prop with default `["#CADCFC","#A0B9D1"]`, not CSS variables. Feed them from the theme through one helper.
3. `@react-three/fiber` 9.8.2 peers `react >=19 <19.4`. Fine on 19.3.1, but it blocks a React 19.4 bump.
4. `speech-input.tsx` imports from `"framer-motion"` while the registry item declares `motion`.
5. `transcript-viewer` does not declare its `use-transcript-viewer` hook (open PR #97).
6. Open issue #99: more than about 16 orbs on a page exhausts WebGL contexts.
7. `audio-player`, `mic-selector` and `voice-picker` use Radix `asChild`; on a Base UI project that becomes `render={…}`. This list comes from a grep for `asChild` only.
8. `message` collides by filename with shadcn's own `message`.
9. The repo's `response` was written against streamdown ^1.6; latest is 2.8.1.
10. Theme fit is good otherwise: bar-visualizer uses `bg-primary`/`bg-muted`, waveform reads `--foreground` via `getComputedStyle` or a `barColor` prop.

## 3. Other libraries (comparison)

| Library | What it is, licence | Install model | Maintenance today | Fit for strict minimalism and one-file tokens | What we would take |
|---|---|---|---|---|---|
| **coss ui** (formerly Origin UI; Cal.com design system) | MIT. Base UI primitives plus "particles". Legacy Origin UI kept in `apps/origin` | `shadcn init @coss/style`, `shadcn add @coss/ui`, `@coss/colors-neutral` | Pushed today; index healthy; 608 items | Same tokens as shadcn plus `--info`, `--success`, `--warning`, `--destructive-foreground`. It is a parallel primitive set | Token naming for status colours; individual particles as reference |
| **Magic UI** | MIT, 23.9k stars; Pro is $199 one-time | `shadcn add @magicui/<name>`; depends on `motion` | Pushed 2026-12-01; healthy; 258 items | Decorative and animated; landing page only | Marquee, Animated List, Number Ticker, Bento Grid, Safari/iPhone mocks, Blur Fade, Dot/Grid Pattern |
| **Aceternity UI** | Custom licence (use in end products allowed, no redistribution or resale); not MIT on the official licence page | `@aceternity` registry; Motion | Index `degraded` (item validation failures) | Heavy effects; against the brief | Nothing |
| **21st.dev** | Community marketplace; per-author terms not stated | shadcn-format copy; 2 free copies a day, then membership; own CLI/MCP | Site active; OSS repo last pushed 2025-05 | Uneven quality and style | Nothing (browse only) |
| **Tremor** | Apache-2.0; acquired by Vercel Jan 2025 | `@tremor/react` 3.18.7 or copy-paste repo | npm package last published 2025-01-13, peers `react ^18` only; copy-paste repo last commit 2025-10 | Superseded by shadcn Chart | Nothing; rebuild Tracker/BarList ideas on tokens if wanted |
| **shadcn Chart** | MIT; Recharts 3.11.3 (68M weekly downloads) | `shadcn add chart` | Active | Native: colours are `--chart-1..5` | All analytics and usage charts |
| **Dice UI** | MIT, 2.1k stars | `shadcn add @diceui/kanban` (URL `…/r/{style}/{name}.json`; `default` and `new-york` return 200) | Pushed today; index `degraded` (CLI dry-run failures) | Plain shadcn look | **Kanban**: Base UI + `@dnd-kit/core`, keyboard and screen-reader announcements, column reorder, overlay |
| **ReUI / Kibo UI kanban** | MIT | `@reui` (`radix-ui` + @dnd-kit/core); `@kibo-ui` (@dnd-kit/core + tunnel-rat) | ReUI healthy; Kibo repo moved to shadcnblocks/kibo, last pushed 2026-05 | Fine | Fallback only |
| **dnd-kit** | MIT, 17.9k stars | Legacy `@dnd-kit/core` 6.3.1 + `@dnd-kit/sortable` 10.0.0; new `@dnd-kit/react` 0.5.3 + `@dnd-kit/helpers` | Legacy: last npm publish Dec 2024, 43.7M weekly. New: 0.5.3 on 2026-10-31, 3.2M weekly, pre-1.0 | Headless | Legacy core through the Dice UI kanban |
| **Pragmatic drag and drop** | Apache-2.0; `@atlaskit/pragmatic-drag-and-drop` 4.0.0 | npm; ~4.7 kB core; native HTML5 drag and drop; framework-agnostic | Published 2026-11-19; 3.6M weekly; repo is a one-way mirror, no outside PRs | Headless; accessibility helpers assume Atlassian's design system | Reserve option for very large boards |
| **@hello-pangea/dnd** | Apache-2.0, 18.0.1 | npm | Last publish Feb 2025 | Lists only | Nothing |
| **Vercel AI SDK Elements** | Apache-2.0 | `@ai-elements` registry | Deprecated end of Nov 2026; index `degraded` | n/a | Nothing |
| **prompt-kit** | MIT, 3.2k stars | `shadcn add "https://prompt-kit.com/c/<name>.json"`; needs React 19 | Last pushed 2026-09-28; healthy; 23 items | Clean, but duplicates shadcn's chat set | Nothing |
| **assistant-ui** | MIT, 13.5k stars; `@assistant-ui/react` 0.15.38 | npm runtime plus `@assistant-ui` registry; `npx assistant-ui@latest setup` | Very active | Brings its own state runtime (LocalRuntime / ExternalStoreRuntime work without the AI SDK) | Nothing; too heavy for an operator inbox |

Sources for this table: https://coss.com/ui/docs/get-started , https://github.com/cosscom/ui , https://magicui.design/docs/installation , https://ui.aceternity.com/licence , https://21st.dev/ , https://vercel.com/blog/vercel-acquires-tremor , https://www.diceui.com/docs/components/kanban , https://dndkit.com/react/quickstart , https://github.com/atlassian/pragmatic-drag-and-drop , https://www.prompt-kit.com/docs/installation , https://www.assistant-ui.com/docs/runtimes/pick-a-runtime , plus the npm registry and GitHub API.

## 4. Screen → components → library

| Screen | Components | Library |
|---|---|---|
| App shell | Sidebar (`collapsible="icon"`, start from block `sidebar-07`), Breadcrumb, CommandDialog (Ctrl+K), Dropdown Menu (workspace switcher), Avatar, Tooltip, Toast, theme toggle | shadcn + next-themes |
| Auth | Blocks `login-0x` / signup, Field, Input OTP | shadcn |
| Onboarding wizard | Questionnaire (progress, skip, resume), Field/FieldGroup, Input, Select, Combobox, Radio Group cards, Switch, Progress, Card | shadcn + react-hook-form + zod |
| Test chat | Message Scroller, Message, Bubble, Marker, Attachment, `shimmer` utility, Prompt Input and Suggestion patterns, Trace (tool calls such as "created invoice"), Resizable (chat / debug pane) | shadcn |
| Test chat, voice mode | Orb or Bar Visualizer, Mic Selector, Voice Button | ElevenLabs UI (presentational, bound to our own voice interface) |
| Inbox | Resizable 3-pane, Scroll Area, Item (thread rows), Avatar, Badge, Toggle Group / Tabs (filters), Input Group (search), Message Scroller + Message + Bubble + Attachment + Marker, Textarea + Button Group (composer), Dropdown Menu, Kbd, Empty, Skeleton; Drawer on mobile | shadcn |
| Inbox voice notes | Audio Player + Waveform | ElevenLabs UI |
| Customer card | Sheet or page, Avatar, Badge, Tabs, Field, Item, Table, Collapsible, Hover Card; activity timeline from Marker + Item | shadcn |
| Kanban pipeline | Kanban (`KanbanBoard/Column/Item/Overlay`) + Card, Badge, Avatar, Dropdown Menu, Scroll Area, Sheet (deal detail) | Dice UI (@dnd-kit/core) + shadcn |
| Knowledge base and training diff | Data Table, Tabs, Textarea/Field, Attachment (upload states), Progress, Badge, Accordion, Empty; Code Block with `CodeBlockLine variant="added|removed"` | shadcn + `diff` 9.0.0 (BSD-3) to compute the diff |
| Channels / connections | Card or Item list with status Badge, Switch, Dialog/Sheet connect flows, Alert, Spinner, Input OTP, Code Block (widget embed snippet with copy) | shadcn |
| Broadcasts | Data Table, step form (Field + Progress), Combobox (segments), Calendar / Date Picker, Alert Dialog (confirm send), Progress, Chart (delivery funnel) | shadcn |
| Follow-ups | Item / Data Table of rules, Sheet editor, Select, Input Group (delay), Switch, Badge | shadcn |
| Calls | Data Table (log), Sheet/detail with Audio Player + Scrub Bar + Waveform; Transcript Viewer if character alignment exists, otherwise Message/Bubble transcript; live: Bar Visualizer / Live Waveform, Orb | ElevenLabs UI + shadcn |
| Analytics | Block `dashboard-01`, Chart (area, bar, line), KPI Cards, Tabs, Date Picker range, Select, Toggle Group, Data Table, Skeleton | shadcn (Recharts 3) |
| Billing / usage | Card, Progress (meters), Table (invoices), Radio Group cards (plans), Badge, Alert, Dialog, Chart | shadcn |
| Settings / API | Tabs, Field forms, Table (keys, webhooks), Dialog (show key once), Input Group + copy, Code Block (curl samples), Alert Dialog (revoke), Data Table (delivery log) | shadcn |
| Marketing landing | Button, Card, Accordion (FAQ), Navigation Menu, Tabs, Badge | shadcn |
| Landing, motion (at most 4–5 pieces) | Marquee, Animated List, Number Ticker, Bento Grid, Safari/iPhone mock, Blur Fade, Dot Pattern | Magic UI |
| Landing hero (optional) | Orb, loaded with `next/dynamic` and `ssr:false` | ElevenLabs UI |

## 5. What NOT to use

- **Vercel AI SDK Elements (`@ai-elements`)**: deprecated end of Nov 2026, and built around the AI SDK that our stack does not use.
- **`@tremor/react`**: no release since Jan 2025; peers React 18 only.
- **Aceternity UI**: custom non-OSS licence, degraded registry, effect-heavy.
- **21st.dev as a source**: unclear per-component licensing, copy limits, uneven quality.
- **assistant-ui and prompt-kit**: duplicate shadcn's chat set; assistant-ui adds a runtime we do not need.
- **ElevenLabs `message`, `conversation`, `response`**: duplicate shadcn's chat set, and `message` clashes by filename.
- **ElevenLabs `conversation-bar`, `speech-input` and the `voice-chat-*` / `transcriber-*` blocks as-is**: hard-wired to `@elevenlabs/react` / `@elevenlabs/client`, which breaks the provider-interface rule. `pong-01` pulls `@upstash/redis`.
- **coss ui wholesale (`@coss/ui`, `@coss/style`)**: a second primitive set and theme.
- **`@hello-pangea/dnd`** (lists only, no release since Feb 2025) and **`swapy`** (GPL-3.0).
- **Legacy shadcn pieces**: `default` style, `tailwindcss-animate`, HSL tokens, `--no-css-variables`, the old `Form` wrapper.
- **Kibo UI**: repo moved and quiet since May 2026.


---

## Decisions

- **Initialise shadcn explicitly on Base UI: `npx shadcn@latest init -t next -b base --preset <code>` (or `init -b base` inside a create-next-app project), with Tailwind v4 and CSS variables on. Never rely on the default in scripts.** — Base UI has been shadcn's default since July 2026; the docs, registry items, the new Toast and the vaul-free Drawer are Base-first, and the Dice UI kanban is also Base UI. Cost: three ElevenLabs components (audio-player, mic-selector, voice-picker) use Radix `asChild` and need a small `render={}` patch. `-b radix` is a legitimate alternative if zero patching matters more; Radix is not deprecated. Whichever is chosen, pin it.
- **Style Nova (Mira if denser is wanted), base colour neutral, accent theme `violet`, icons lucide, built as one preset on ui.shadcn.com/create.** — Nova is the CLI's own `-d` default and has reduced padding, which suits inbox, kanban and tables. The built-in violet theme already gives primary, sidebar-primary and a single-hue chart ramp in oklch for light and dark. I did not render the styles, so Nova versus Mira is a visual call for the team.
- **Keep every colour in `app/globals.css`: shadcn tokens plus three added pairs, `--success`, `--warning`, `--info` (each with `-foreground`), exposed through `@theme inline`. No Tailwind palette classes or hex values in components.** — This is the extension path the shadcn theming docs describe, and the names match coss ui's extra tokens, so borrowed patterns map directly. The only component that cannot read tokens is the ElevenLabs Orb, which takes two hex strings; feed it through one helper.
- **Build inbox and test chat on shadcn's own chat set: `message-scroller`, `message`, `bubble`, `attachment`, `marker`, plus `trace`, `code-block` and the copy-in Prompt Input / Suggestion patterns. Do not install ElevenLabs `message`/`conversation`/`response`, Vercel AI Elements, prompt-kit or assistant-ui.** — These are presentational and the docs say the AI SDK is not required, which fits a direct Anthropic SDK backend. Message Scroller covers stick-to-bottom, prepending history and jump-to-message, which an omnichannel inbox needs. Vercel AI SDK Elements was deprecated at the end of November 2026, and ElevenLabs `message` collides by filename.
- **From ElevenLabs UI take only the presentational audio pieces: `orb`, `waveform`, `live-waveform`, `bar-visualizer`, `audio-player`, `scrub-bar`, `mic-selector`, `voice-button`, and `transcript-viewer` (with its hook) if we store character alignment. Bind them to our own voice-session interface. Write our own conversation bar instead of installing `conversation-bar`.** — These need no ElevenLabs account, so they work with the simulator today. `conversation-bar` and `speech-input` import `@elevenlabs/react` / `@elevenlabs/client` directly and need an agent ID or Scribe token, which would bypass the two-implementation rule.
- **Vendor ElevenLabs UI source from GitHub (MIT) rather than depending on the registry host, and self-host the Orb's perlin-noise texture in `/public`. Lazy-load the Orb with `next/dynamic` and `ssr:false`.** — `ui.elevenlabs.io` returned 429 to every request today and shadcn's health monitor has marked it unavailable since 2026-10-20, so installs from that host are unreliable. The Orb fetches its texture from an ElevenLabs CDN at runtime, and three.js is heavy enough that it should stay out of the main bundle.
- **Kanban: install `@diceui/kanban` (Base UI + `@dnd-kit/core` 6.3.1 / `@dnd-kit/sortable` 10.0.0) as copy-in source, wrapped in our own pipeline-board component. Run `npx shadcn add @diceui/kanban --dry-run` first.** — It ships keyboard dragging, screen-reader announcements, column reorder and an overlay, and matches the Base UI choice. Legacy dnd-kit has had no npm release since December 2024 but has 43.7M weekly downloads; the new `@dnd-kit/react` is still 0.5.x. The wrapper keeps a later swap cheap. The dry run matters because the Dice UI registry is currently flagged degraded for CLI dry-run failures.
- **Charts: shadcn Chart on Recharts 3.11 only, coloured with `var(--chart-1..5)`. No Tremor.** — It is token-native and actively maintained. `@tremor/react` has not been published since January 2025 and only peers React 18.
- **Forms: shadcn Field with react-hook-form 7.92, zod 4 and @hookform/resolvers 7; Questionnaire for the onboarding wizard. Skip the legacy `Form` wrapper.** — Field is the current primitive and `FieldError` accepts Standard Schema issues directly. Questionnaire gives progress, skip, resume and validation while leaving persistence to us.
- **Knowledge-base diff: compute with `diff` 9.0.0 (BSD-3-Clause) and render with shadcn Code Block lines (`variant="added|removed"`).** — Code Block only renders diffs. Using it avoids a separate diff-viewer package with its own styling outside the token system.
- **Landing page: shadcn primitives plus at most four or five Magic UI pieces (Marquee, Animated List, Number Ticker, Bento Grid, device mock or Blur Fade), each checked to use our tokens; optional lazy Orb in the hero. No Aceternity, no 21st.dev.** — Magic UI is MIT, maintained and has a healthy registry, but it is decorative, so it stays out of the app. Aceternity has a custom licence and a degraded registry; 21st.dev has unclear per-component terms.
- **Pin React at 19.3.x and follow the shadcn template's Next 16.4.x/16.5.x line; hold React 19.4 until `@react-three/fiber` widens its peer range.** — `@react-three/fiber` 9.8.2 peers `react >=19 <19.4`. Every other UI dependency already lists React 19, so npm should install without `--legacy-peer-deps`.

## Owner steps

1. Confirm the brand colour: accept shadcn's built-in violet (light primary oklch(0.491 0.27 292.581)) or supply an exact brand value, and approve the neutral grey base.
2. Pick the density and look from the shadcn styles on ui.shadcn.com/create (recommended Nova; Mira is denser) so the preset can be generated once.
3. Supply logo, favicon and any brand font for the app shell and the landing page.
4. No paid UI licence is needed for this plan: do not buy Magic UI Pro, Aceternity Pro or a 21st.dev membership unless you separately want their templates.
5. Only when live voice is wanted: create an ElevenLabs account, an Agents agent and an API key. The presentational audio components work without it; the real voice provider, `conversation-bar`-style sessions and Scribe speech input do not.

## Unverified

- Nothing was installed or run: every install command, the Base UI patch list for ElevenLabs components (found by grepping for `asChild` only) and npm peer-dependency behaviour are from docs and source, not from a test install. Other Radix/Base UI API differences may exist.
- ui.elevenlabs.io docs could not be read (HTTP 429 / Vercel Security Checkpoint); component props and dependencies come from the GitHub repo. Whether the 429 also hits a developer's own machine is not confirmed; the evidence is this environment plus shadcn's registry health data.
- The fallback `npx shadcn add https://raw.githubusercontent.com/elevenlabs/ui/main/apps/www/public/r/<name>.json` was not executed.
- Whether `npx shadcn add @elevenlabs-ui/<name>` resolves while the registry is flagged `hidden: true`, and whether `npx @elevenlabs/cli components add` needs a login or uses the same host.
- The exact options on ui.shadcn.com/create (fonts, icon sets, radius, menu options) and a preset code for Nova + neutral + violet; the page did not render for the fetcher. Whether a single CLI command installs only the violet theme is also unconfirmed.
- Whether the new `toast` is available on the Radix base (the changelog describes it as Base UI; the Radix docs sidebar lists it), and whether `sonner` can still be added on a Base UI project.
- Status of the old shadcn `Form` component: it appears to have moved to Legacy Docs, but no page states it is deprecated.
- Sidebar state persistence via cookie: the docs page was truncated before that section.
- The full shadcn blocks list and the exact names of chart blocks.
- Whether streamdown 2.8.1 is API-compatible with the ElevenLabs `response` component, which was written against ^1.6.
- Whether three.js's colour parser accepts oklch()/CSS variables for the Orb `colors` prop; the plan assumes it needs sRGB hex.
- That `@tremor/react` 3.x does not work with Tailwind v4: inferred from its last publish date (2025-01-13) and React 18-only peer range, not tested.
- Whether individual Magic UI components use shadcn tokens or hard-coded colours; needs a per-component check.
- coss ui: whether `@coss/ui` overwrites existing files in `components/ui`, how particles are named for install, and any beta/stability statement.
- Aceternity Pro pricing (sources conflict: $199 lifetime versus monthly plans) and whether its free components are MIT; the official licence page shows a custom licence and does not separate free from Pro.
- 21st.dev licence terms for community components and whether there is any review process.
- Dice UI kanban touch/mobile behaviour, and why its registry is flagged degraded for CLI dry-run failures.
- dnd-kit: no official statement found on when `@dnd-kit/react` reaches 1.0 or on the future of `@dnd-kit/core`.
- Pragmatic drag and drop touch and keyboard limitations: the Atlassian docs page was too long to read fully; only the README was used.
- Which react-day-picker major the current shadcn Calendar uses (npm latest is 10.0.2).
- No visual comparison of the eight shadcn styles was done; Nova versus Mira is a recommendation from their descriptions.
