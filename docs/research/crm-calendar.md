# CRM (amoCRM / Kommo / Bitrix24), Google Calendar, outbound webhooks, Public API — design reference

Verified 2026-12-04 against live docs and the npm registry. Claims I could not confirm are listed in `unverified`.

## 0. Kazakhstan market context

- BISAM Central Asia survey (1,363 KZ companies, published 22.06.2026): Bitrix24 40.4%, amoCRM 12.7%, in-house 12.8%, niche 16.4%, foreign platforms combined 16.1%. https://kapital.kz/tehnology/149384/bitriks24-zakrepil-liderstvo-na-rynke-crm-kazahstana.html
- KZ resellers sell **amoCRM (amocrm.ru)** licences in tenge via a local ТОО and Kaspi; one lists 5,199 / 9,899 / 15,099 ₸ per user per month with a 6-month minimum, and names АО «амоЦРМ» / amocrm.ru as the vendor. https://mcrm.kz/tarify-amocrm
- `amocrm.kz` is a parked hosting page (PS.kz), not an amoCRM site. https://www.amocrm.kz/
- Bitrix24 has a KZ site with tenge pricing (list prices excl. VAT: Базовый 13,000 ₸/mo for 5 users, Стандартный 38,000 ₸, Профессиональный 76,000 ₸, Энтерпрайз from 190,000 ₸; Free plan exists). https://www.bitrix24.kz/prices/

## 1. amoCRM vs Kommo

Same v4 REST API; the differences are hosts and where the integration is registered.

| | amoCRM | Kommo |
|---|---|---|
| Account API base | `https://{subdomain}.amocrm.ru/api/v4` | `https://{subdomain}.kommo.com/api/v4` |
| OAuth consent | `https://www.amocrm.ru/oauth?client_id=&state=&mode=popup\|post_message` | `https://www.kommo.com/oauth?client_id=…` |
| Token endpoint | `POST https://{subdomain}.amocrm.ru/oauth2/access_token` | `POST /oauth2/access_token` (full host not stated on the page) |
| Chats API host | `amojo.amocrm.ru` | `amojo.kommo.com` |
| Docs | https://www.amocrm.ru/developers/content/oauth/step-by-step | https://developers.kommo.com/docs/oauth-20 |
| Rate limit | 7 rps per integration, 50 rps per account; 429, then 403 on repeat | 7 rps; 429, then IP block with 403 |

- The redirect carries `code, referer, state, from_widget, platform`; `platform` is 1 for amocrm.ru and 2 for amocrm.com/kommo.com. Use `referer` as the account host.
- Token lifetimes on both: authorization code 20 minutes, access token 24 h (JWT), refresh token 3 months and single-use (rotated on each refresh). https://www.amocrm.ru/developers/content/oauth/oauth
- Limits sources: https://www.amocrm.ru/developers/content/api/recommendations and https://developers.kommo.com/docs/limitations
- Other status codes: 402 = subscription ended (writes blocked immediately), 401 = token invalid, 504 on write = reduce batch size.
- Batch sizes: 250 max per create/update, 50 recommended; reads return up to 250.

### Auth options

| Option | How it works | Fit |
|---|---|---|
| **Long-lived token** (recommended for MVP) | Account admin creates a private integration, opens the Keys tab, generates a token valid 1 day to 5 years. Shown once, no refresh token, sent as `Authorization: Bearer`. | "Owner pastes subdomain + token" |
| External integration (site button) | Integration is created at authorization time; our webhook receives `client_id`, `client_secret`, `state`, then normal OAuth. | "Connect amoCRM" button without marketplace moderation |
| Public integration | Full OAuth plus moderation and marketplace requirements. | Later, if we want a listing |

- Long-lived token sources: https://developers.kommo.com/docs/long-lived-token and https://www.amocrm.ru/developers/content/oauth/step-by-step
- Gotcha: for a private integration on a non-technical account, the client must sign a waiver of amoCRM technical support (step-by-step page).
- External integrations: one integration per authorization; amoCRM monitors them and may ask for a switch to public if many identical ones appear. https://www.amocrm.ru/developers/content/oauth/oauth-external-integrations

### Endpoints

| Purpose | Call | Notes |
|---|---|---|
| Verify connection | `GET /api/v4/account` (`?with=amojo_id` for chats) | |
| Lead + contact in one call | `POST /api/v4/leads/complex` | Up to 50 leads per request, 1 contact and 1 company per lead, 40 custom field values per entity. Returns `[{id, contact_id, company_id, request_id[], merged}]`. |
| Contact payload | `_embedded.contacts[0]` = `{first_name, custom_fields_values:[{field_code:"PHONE", values:[{value, enum_code:"WORK"}]}]}` or `{id}` of an existing contact | The method does not dedupe within the request; duplicate control applies only if enabled. |
| Update lead | `PATCH /api/v4/leads/{id}` with `{status_id, pipeline_id, price, name}` | |
| Contacts | `GET /api/v4/contacts?query=…` (limit 250), `POST /api/v4/contacts` | `query` searches filled fields. |
| Pipelines and statuses | `GET /api/v4/leads/pipelines` (statuses embedded) | Status ids 142 = won, 143 = lost on every pipeline; `type:1` = unsorted. Max 50 pipelines, 100 statuses per pipeline. |
| Notes | `POST /api/v4/leads/{id}/notes` with `[{note_type:"common", params:{text}}]` | Also `service_message` / `extended_service_message` (`params:{service, text}`), `call_in` / `call_out` (`uniq, duration, source, link, phone`). |
| Tasks | `POST /api/v4/tasks` | Required: `text`, `complete_till` (unix). Optional: `entity_id`, `entity_type`, `task_type_id` (1 call, 2 meeting), `responsible_user_id`. |
| Webhooks | `POST /api/v4/webhooks {destination, settings:[…]}` | Admin only, max 100 per account. Events include `status_lead`, `update_lead`, `add_lead`, `delete_lead`, `responsible_lead`, `note_lead`, `add_task`. |

Sources: https://www.amocrm.ru/developers/content/crm_platform/leads-api , https://www.amocrm.ru/developers/content/crm_platform/contacts-api , https://www.amocrm.ru/developers/content/crm_platform/leads_pipelines , https://www.amocrm.ru/developers/content/crm_platform/events-and-notes , https://www.amocrm.ru/developers/content/crm_platform/tasks-api , https://www.amocrm.ru/developers/content/crm_platform/webhooks-api

Incoming amoCRM webhooks (https://www.amocrm.ru/developers/content/crm_platform/webhooks-format):
- Body is `x-www-form-urlencoded`, e.g. `leads[status][0][id|status_id|old_status_id]`.
- We must answer within 2 seconds with a 1xx–2xx status.
- Retries: after 5 min, 15 min, 15 min, 1 h.
- The hook is disabled after more than 100 bad responses in 2 hours.
- No signature is documented, so put an unguessable per-connection token in the destination URL path.

### Chat API (amojo) vs notes

- Registration is manual through tech support, 1–3 working days. You send: channel name, webhook URL `https://host/path/:scope_id`, account ids, SVG logo, integration id, contact email, feature answers. You receive channel id, `secret_key`, and a bot object. https://www.amocrm.ru/developers/content/chats/chat-start , https://developers.kommo.com/reference/register-channel
- A new channel works only for the listed accounts. Making it available to other accounts requires a public integration that passed moderation. Kommo advises one channel per integration.
- Auth uses no bearer token. Each request carries `Date` (RFC 2822), `Content-Type`, `Content-MD5` (lowercase md5 of the body), and `X-Signature`.
- `X-Signature` = lowercase hex HMAC-SHA1, keyed with the channel secret, over `METHOD\nmd5\ncontent-type\ndate\npath`. Valid for 15 minutes. https://developers.kommo.com/reference/chats-api-authorization-and-headers
- Flow: `GET /api/v4/account?with=amojo_id`, then `POST /v2/origin/custom/{channel_id}/connect` returns `scope_id` (`{channel_id}_{amojo_id}`), then `POST /v2/origin/custom/{scope_id}` with `event_type:"new_message"` and payload `{timestamp, msec_timestamp, msgid, conversation_id, sender{id,name,profile{phone}}, message{type,text}, silent}`. https://www.amocrm.ru/developers/content/chats/chat-api-reference
- Other endpoints: `/chats`, `/{msgid}/delivery_status`, `/typing`, `/chats/{conversation_id}/history`, `/react`.
- Manager replies arrive at our webhook signed with `X-Signature` = HMAC-SHA1 of the raw body. Kommo requires HTTP 200 within 5 seconds. Each hook is sent once with no retry. https://developers.kommo.com/reference/receiving-chat-webhooks , https://www.amocrm.ru/developers/content/chats/chat-webhooks
- Link a chat to a contact with `POST /api/v4/contacts/chats {chat_id, contact_id}`.
- Conclusion: the Chat API is a per-vendor approval process plus a two-way messaging contract. Notes on the lead cover the MVP.

## 2. Bitrix24

### Access

- **Inbound webhook**: `https://{portal}/rest/{user_id}/{secret}/{method}.json`. Created under Developer resources → Other → Inbound webhook, by an admin or a permitted employee, with a chosen scope list (`crm`). Calls run with the creator's permissions. It can have an expiry date. Use POST. https://apidocs.bitrix24.com/local-integrations/local-webhooks.html
- **Outbound webhook**: created in the UI by any employee (handler URL + events). Online events only. Verify with `auth[application_token]`. Body is form-encoded: `event`, `data[FIELDS][ID]`, `ts`, `auth[...]`.
- **Local app**: bound to one portal; server-side apps without UI use full OAuth. https://apidocs.bitrix24.com/local-integrations/local-apps.html
- OAuth details (https://apidocs.bitrix24.com/settings/oauth/index.html):
  - Authorize at `https://{portal}/oauth/authorize/?client_id=…&state=…`.
  - Token at `GET https://oauth.bitrix.info/oauth/token/?grant_type=authorization_code&client_id&client_secret&code`.
  - Code lives 30 seconds, access token 1 hour, refresh token 180 days.
  - Call methods at the returned `client_endpoint`.
- **Plan gating**:
  - International cloud: REST needs a paid "Vibe+" plan; the Essentials lineup has no REST access; there is a 15-day Professional trial. https://apidocs.bitrix24.com/first-steps/access-to-rest-api.html
  - RU zone: REST API, local apps and webhooks need the «BitrixGPT + Маркетплейс» subscription, available only on paid plans. The helpdesk states this for the ru zone only. https://helpdesk.bitrix24.ru/open/27018478/ , https://helpdesk.bitrix24.ru/open/24577700/
  - KZ zone: not confirmed (see `unverified`).

### Limits

Source: https://apidocs.bitrix24.com/limits.html

| Limit | Value | Error |
|---|---|---|
| Request rate (leaky bucket per source IP + portal) | Drains 2 req/s, blocks above 50 (Enterprise 5 req/s, 250) | HTTP 503 `QUERY_LIMIT_EXCEEDED` |
| Method execution time (per webhook/app, per method) | 420 s in a 10-minute window, then that method is blocked 5 minutes | HTTP 429 `OPERATION_TIME_LIMIT`, no `Retry-After` |
| `batch` | 50 commands | |
| Request execution | 60 s | |
| List page size | 50 | |

### Methods

The docs are mid-migration. The `crm.deal.add`, `crm.lead.add` and `crm.item.add` pages all say "development halted, use REST 3.0", while the deals index points to `crm.item.*`. REST 3.0 is called at `/rest/api/{user_id}/{secret}/{method}` with a JSON body only; classic methods keep working at `/rest/`.

| Purpose | Method | Notes |
|---|---|---|
| CRM mode | `crm.settings.mode.get` | 1 = classic (leads), 2 = simple (no leads). https://apidocs.bitrix24.com/api-reference/crm/crm-settings-mode-get.html |
| Find contact | `crm.duplicate.findbycomm {type:"PHONE", values:[…], entity_type:"CONTACT"}` | Max 20 values, max 20 matches per value. https://apidocs.bitrix24.com/api-reference/crm/duplicates/crm-duplicate-find-by-comm.html |
| Lead | `crm.lead.add {fields:{TITLE, NAME, PHONE:[{VALUE,VALUE_TYPE:"WORK"}], SOURCE_ID, STATUS_ID, ORIGINATOR_ID, ORIGIN_ID, COMMENTS, UTM_*}}` | Returns the id. https://apidocs.bitrix24.com/api-reference/crm/leads/crm-lead-add.html |
| Deal | `crm.deal.add {fields:{TITLE, CATEGORY_ID, STAGE_ID, CONTACT_IDS, OPPORTUNITY, CURRENCY_ID:"KZT", ORIGINATOR_ID, ORIGIN_ID}}`; `crm.deal.update` | `CONTACT_ID` is deprecated in favour of `CONTACT_IDS`. https://apidocs.bitrix24.com/api-reference/crm/deals/crm-deal-add.html |
| Universal | `crm.item.add {entityTypeId: 1 lead \| 2 deal \| 3 contact \| 4 company, fields:{camelCase…, fm:[{typeId:"PHONE", valueType:"WORK", value}]}}` | https://apidocs.bitrix24.com/api-reference/crm/universal/crm-item-add.html |
| Pipelines | `crm.category.list {entityTypeId:2}` | `crm.dealcategory.*` sits under `/crm/outdated/`. https://apidocs.bitrix24.com/api-reference/crm/universal/category/crm-category-list.html |
| Stages | `crm.status.list {filter:{ENTITY_ID:"DEAL_STAGE"}}` for the default funnel, `DEAL_STAGE_{categoryId}` for others, `STATUS` for lead statuses | `STATUS_ID` looks like `NEW` or `C1:NEW`. `SEMANTICS` = `S` won, `F` lost, null in progress. https://apidocs.bitrix24.com/api-reference/crm/status/crm-status-list.html |
| Timeline | `crm.timeline.comment.add {fields:{ENTITY_ID, ENTITY_TYPE:"deal", COMMENT}}` | Key `fields` must be lowercase; author is the calling user. https://apidocs.bitrix24.com/api-reference/crm/timeline/comments/crm-timeline-comment-add.html |
| Events | `ONCRMDEALUPDATE`, `ONCRMDEALADD`, `ONCRMDEALDELETE`, `ONCRMDEALMOVETOCATEGORY` | Payload has only the deal ID, so call `crm.deal.get`. https://apidocs.bitrix24.com/api-reference/crm/deals/events/on-crm-deal-update.html |

Event delivery (https://apidocs.bitrix24.com/api-reference/events/index.html):
- Online events have no retry and no throttling (1,000 changes produce 1,000 calls).
- `event.bind` works only in app context; via webhook it returns `WRONG_AUTH_TYPE`.
- Offline events (`event.offline.get`) are for apps only.

### Open Lines connector (`imconnector.*`)

- Scope `imopenlines`. Works only in application context; an inbound webhook gets an auth error. https://apidocs.bitrix24.com/api-reference/imopenlines/imconnector/index.html
- Flow: `imconnector.register` (with `PLACEMENT_HANDLER` settings page), `imconnector.activate`, `imconnector.connector.data.set`, `imconnector.send.messages {CONNECTOR, LINE, MESSAGES:[{user{id,name,phone}, message{id,date,text}, chat{id}}]}`.
- Operator replies arrive through `OnImConnectorMessageAdd`; confirm with `imconnector.send.status.delivery`.
- It therefore needs a local app per portal or a Market app. Not MVP.

## 3. Mapping and sync

| Ours | amoCRM / Kommo | Bitrix24 |
|---|---|---|
| Contact (phone, name, channel ids) | Contact (`PHONE` multitext) | Contact (`PHONE[]`); in classic mode optionally a Lead first |
| Deal | Lead ("сделка") | Deal (`CATEGORY_ID` + `STAGE_ID`); or Lead when mode = 1 and the owner prefers leads |
| Pipeline / Stage | `pipeline_id` / `status_id` (142 won, 143 lost) | category / `STAGE_ID` (`SEMANTICS` S/F) |
| Message transcript | Note `common` (or `extended_service_message`) on the lead | `crm.timeline.comment.add` on the deal |
| Call finished | Note `call_in` / `call_out` | Timeline comment (telephony API later) |
| Handoff / follow-up | Task (`task_type_id` 1) | Timeline comment (tasks later) |
| Invoice paid | `price` + note + stage move | `OPPORTUNITY` + comment + stage move |

- **Direction.** Conversations and contacts: we are the source of truth, push only. Stage: push ours to the CRM in MVP. Inbound stage changes are a second step, through amoCRM `status_lead` webhooks or a Bitrix outbound webhook plus `crm.deal.get`.
- **Loop guard.** Store `last_pushed_stage` and `last_pushed_at`; ignore an inbound event whose stage equals the last pushed one.
- **Stage mapping.** Explicit per-connection table (our stage id → remote pipeline + stage), auto-suggested by name and won/lost semantics. Unmapped stage means skip and log, never guess.
- **Idempotency.** Neither CRM has an idempotency-key header.
  - Table `crm_link(connection_id, local_type, local_id, remote_type, remote_id, last_synced_message_id, last_pushed_stage)`, unique on `(connection_id, local_type, local_id)`.
  - One pg-boss job per `(connection, deal)` at a time (singleton key).
  - Create is find-or-create: check the link, then look up remotely (Bitrix: `ORIGINATOR_ID` = our app, `ORIGIN_ID` = our deal id, and `findbycomm` for the contact; amoCRM: `contacts?query=phone`), then create.
  - Use amoCRM `request_id` only to correlate batch responses.
- **Honest MVP sync.** (1) On first inbound message or qualification, create contact + lead/deal with a source tag. (2) On our stage change, update the remote stage. (3) Append transcript notes in batches (on conversation idle, handoff, or close, not per message), cursor in `last_synced_message_id`. (4) "Test connection" and "Load pipelines" in the UI. (5) Sync log with retry. Not included: chat mirroring into the CRM inbox, custom fields, importing existing CRM data, responsible-user mapping.

### CrmProvider sketch

```ts
type CrmKind = 'amocrm' | 'kommo' | 'bitrix24' | 'mock';
type CrmRef = { type: 'contact' | 'lead' | 'deal' | 'note' | 'task'; id: string; url?: string };
type CrmStage = { pipelineId: string; stageId: string; name: string; kind: 'open' | 'won' | 'lost'; sort: number };
type CrmPipeline = { id: string; name: string; isDefault: boolean; stages: CrmStage[] };
type CrmErrorCode = 'auth' | 'payment_required' | 'rate_limited' | 'not_found' | 'validation' | 'unavailable';
class CrmError extends Error { code: CrmErrorCode; retryAfterMs?: number; retryable: boolean }

interface CrmProvider {
  readonly kind: CrmKind;
  readonly capabilities: { leads: boolean; tasks: boolean; inboundEvents: 'self-register' | 'manual' | 'none'; chatSync: boolean };
  verify(): Promise<{ accountName: string; accountUrl: string; tokenExpiresAt?: Date }>;
  listPipelines(): Promise<CrmPipeline[]>;
  findContact(q: { phoneE164?: string; email?: string }): Promise<CrmRef | null>;
  createDealWithContact(input: {
    externalId: string; title: string; amount?: number; currency: 'KZT';
    stage?: { pipelineId: string; stageId: string };
    contact: { existing?: CrmRef; name?: string; phoneE164?: string; email?: string };
    source: { channel: string; utm?: Record<string, string> }; tags?: string[];
  }): Promise<{ deal: CrmRef; contact: CrmRef }>;
  updateDeal(deal: CrmRef, patch: { stage?: { pipelineId: string; stageId: string }; amount?: number; title?: string }): Promise<void>;
  getDeal(deal: CrmRef): Promise<{ stage: { pipelineId: string; stageId: string }; amount?: number; deleted: boolean } | null>;
  appendNote(target: CrmRef, note: { kind: 'transcript' | 'system' | 'call'; text: string; call?: { direction: 'in' | 'out'; durationSec: number; phone: string; recordingUrl?: string } }): Promise<CrmRef>;
  createTask?(target: CrmRef, t: { text: string; dueAt: Date }): Promise<CrmRef>;
  registerInboundEvents?(callbackUrl: string): Promise<void>;   // amoCRM POST /api/v4/webhooks
  parseInboundEvent(req: { rawBody: string; contentType: string }): Array<{ type: 'deal.stage_changed' | 'deal.updated' | 'deal.deleted'; dealId: string; stage?: { pipelineId?: string; stageId: string } }>;
}
```

Notes:
- amoCRM and Kommo are one class with `{ baseHost, token }`.
- Each connection gets a rate limiter: 5 rps for amo (below the 7 rps limit), 2 rps for Bitrix. Back off on 429/503.
- Credentials are stored AES-256-GCM encrypted. Never log Bitrix webhook URLs.

**Mock CRM**
- State in Postgres tables so web and worker see the same data.
- Seeded pipelines: one amo-like (with 142/143) and one Bitrix-like (`NEW`…`WON`/`LOSE`).
- Deterministic incremental ids; optional latency and fault injection via env (`MOCK_CRM_FAIL_RATE`, forced 429/401/402).
- Enforces the same limits as the real APIs (e.g. 40 custom fields).
- Dev-only "Mock CRM" page showing leads and notes as the CRM would.
- "Move stage in CRM" button that posts a real-format form-encoded payload to our inbound endpoint, which exercises `parseInboundEvent`.

**Selection**: per-workspace `crm_connection.provider`; global `CRM_REAL_ENABLED=false` forces mock.

## 4. Google Calendar API v3

### Scopes

Source: https://developers.google.com/workspace/calendar/api/auth

| Scope | Use |
|---|---|
| `…/auth/calendar.events` | Insert, patch, delete events on all calendars |
| `…/auth/calendar.events.owned` | Same, only on calendars the user owns |
| `…/auth/calendar.freebusy` or `…/auth/calendar.events.freebusy` | `freeBusy.query` |
| `…/auth/calendar.readonly` | Read (also accepted by freeBusy) |
| `…/auth/calendar.calendarlist.readonly` | Calendar picker |
| `…/auth/calendar.app.created` | Create a secondary calendar and manage its events |

`calendar` and `calendar.events` are classed as sensitive (secondary source: https://developer.nylas.com/docs/cookbook/use-cases/build/oauth-scopes-email-calendar/).

### OAuth traps

- External + **Testing** status: max 100 test users, and refresh tokens expire after 7 days unless only name/email/profile scopes are requested. https://developers.google.com/identity/protocols/oauth2 , https://support.google.com/cloud/answer/15549945
- In production but unverified with sensitive scopes: "unverified app" screen and a 100-user cap over the project lifetime.
- Sensitive-scope verification needs: public homepage, privacy policy on the same domain, domains verified in Search Console, per-scope justification, unlisted YouTube demo video. Review takes up to 10 days. https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification
- Other refresh-token killers: 6 months unused, user revocation, 100 live refresh tokens per account per client id.
- Exempt from verification: apps using a service account that access only their own data, Internal user type, personal use (same page).

### Service-account alternative (MVP)

- The owner shares one calendar with the service-account email with "Make changes to events" (ACL role `writer`). No consent screen, no verification.
- Sharing no longer auto-inserts the calendar into `CalendarList`, so address it by `calendarId`. https://developers.google.com/workspace/calendar/api/concepts/sharing
- Workspace domains can cap external sharing to free/busy only; then writes fail and OAuth is the fallback (same page).
- Do not add attendees; put customer name and phone in `description` and confirm in the messenger (see `unverified` on the attendee restriction).

### Calls

- `POST /calendar/v3/freeBusy {timeMin, timeMax, timeZone, items:[{id}]}` returns `calendars[id].busy[{start,end}]` (start inclusive, end exclusive). `calendarExpansionMax` ≤ 50. https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query
- `POST /calendar/v3/calendars/{id}/events?sendUpdates=none` with `start` / `end` as `{dateTime, timeZone}`. https://developers.google.com/workspace/calendar/api/v3/reference/events/insert
- A client-supplied `id` (chars `a–v`, `0–9`, length 5–1024) is the idempotency lever. A dashless hex UUID qualifies. A retry returns 409 `duplicate`, which we treat as success. Google does not guarantee collision detection at creation time.
- Put `extendedProperties.private = {bookingId, workspaceId}` on the event. `transparency: "opaque"` marks it busy.
- Errors: 403/429 `rateLimitExceeded` → exponential backoff; 410 `deleted` is fine on cancel; 410 `fullSyncRequired` → resync; 412 → stale ETag. https://developers.google.com/workspace/calendar/api/guides/errors
- Quotas: 10,000 requests/min per project, 600/min per user. A service account counts as one user. https://developers.google.com/workspace/calendar/api/guides/quota

### Push vs polling

- `POST …/events/watch {id (≤64 chars), type:"web_hook", address (HTTPS, valid cert), token (≤256), expiration (ms)}`.
- Notifications have headers only (`X-Goog-Channel-ID`, `-Channel-Token`, `-Resource-ID`, `-Resource-State` = `sync|exists|not_exists`, `-Message-Number`) and no body.
- Channels are not auto-renewed and delivery is not 100% reliable. https://developers.google.com/workspace/calendar/api/guides/push
- A watch must be paired with `syncToken` incremental sync. https://developers.google.com/workspace/calendar/api/guides/sync
- For MVP, query freeBusy live when computing slots, cache 30–60 s, and re-check immediately before insert.

### Time zone

- Kazakhstan unified on UTC+5 from 2024-03-01 00:00; this changed `Asia/Almaty` and `Asia/Qostanay` (tzdata 2024a). No later release mentions them. https://data.iana.org/time-zones/tzdb/NEWS
- Checked on this machine: Node 22.18 (ICU 77.1, tz 2025b) reports `Asia/Almaty` as GMT+06:00 on 2024-02-29 and GMT+05:00 on 2024-03-01 and today.
- Store the IANA zone per workspace (default `Asia/Almaty`) and instants in `timestamptz`. Never hardcode an offset.

### Slot algorithm (pure function, shared by real and mock)

Inputs: working hours per weekday (local wall time), service duration D, buffer B, step S (e.g. 30 min), minimum lead time, horizon, busy intervals.

1. For each local date, turn working windows into UTC intervals using the zone.
2. Merge busy intervals (calendar + our own unconfirmed holds), pad by B, subtract from the windows.
3. Emit starts aligned to S where `[t, t+D)` fits and `t ≥ now + lead`.
4. On booking: write a hold row first (Postgres exclusion constraint on `tstzrange` per resource), re-query freeBusy, then `events.insert` with the deterministic id.

### CalendarProvider sketch

```ts
type Busy = { start: Date; end: Date };
interface CalendarProvider {
  readonly kind: 'google-service-account' | 'google-oauth' | 'mock';
  verify(calendarId: string): Promise<{ summary: string; timeZone: string; canWrite: boolean }>;
  getBusy(q: { calendarIds: string[]; from: Date; to: Date }): Promise<Record<string, Busy[]>>;
  createEvent(e: { calendarId: string; idempotencyKey: string; start: Date; end: Date; timeZone: string;
    summary: string; description?: string; privateProps?: Record<string, string> }): Promise<{ eventId: string; htmlLink?: string }>;
  updateEvent(calendarId: string, eventId: string, patch: { start?: Date; end?: Date; summary?: string; description?: string }): Promise<void>;
  cancelEvent(calendarId: string, eventId: string): Promise<void>;   // 404/410 => ok
  watch?(calendarId: string, callbackUrl: string, token: string): Promise<{ channelId: string; resourceId: string; expiresAt: Date }>;
  stopWatch?(channelId: string, resourceId: string): Promise<void>;
}
function computeFreeSlots(i: { tz: string; hours: Record<0|1|2|3|4|5|6, Array<[string, string]>>; busy: Busy[];
  durationMin: number; bufferMin: number; stepMin: number; from: Date; to: Date; minLeadMin: number }): Date[];
```

**Mock calendar**
- Postgres-backed events table with a seeded weekly busy pattern (lunch, random meetings via a seeded RNG).
- `createEvent` is idempotent on the key and rejects overlaps.
- Dev week-view page; "add external busy block" button to simulate the owner's own appointments.
- Optional fault injection: 403 rate limit, 404 "calendar not shared".

**Packages**: `@googleapis/calendar` 20.2.0 (lighter than `googleapis` 191.0.0), `google-auth-library` 11.3.4.

**Env**: `CALENDAR_MODE=mock|service_account|oauth`, `GOOGLE_SA_CLIENT_EMAIL`, `GOOGLE_SA_PRIVATE_KEY`, later `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET`.

## 5. Outbound webhooks (Standard Webhooks)

Spec: https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md

- **Headers**: `webhook-id` (same on every retry; the consumer's idempotency key), `webhook-timestamp` (unix seconds), `webhook-signature` (space-delimited `v1,<base64>` entries).
- **Signature**: HMAC-SHA256 over `{id}.{timestamp}.{rawBody}`. Secret is `whsec_` + base64 of 24–64 random bytes, unique per endpoint. Send exactly the signed bytes.
- **Library**: `standardwebhooks` 1.4.2 on npm, for signing and for the verification snippet in our docs.
- **Payload**: `{ "type": "deal.stage_changed", "timestamp": "<ISO 8601>", "data": {…} }`, under about 20 KB. Add `workspace_id` and `api_version` inside `data`.
- **Event types**: `message.created`, `deal.stage_changed`, `conversation.handoff_requested`, `invoice.paid`, `call.finished`. Dot-delimited; endpoints subscribe per type.
- **Delivery**:
  - Success is 2xx only. Timeout 15 s.
  - Do not follow 3xx. A 410 disables the endpoint. Honour `Retry-After`.
  - Spec retry schedule (delay after each failure): immediately, 5 s, 5 min, 30 min, 2 h, 5 h, 10 h, 14 h, 20 h, 24 h, with jitter.
  - Notify by email and disable after sustained failure.
- **Implementation**:
  - Tables: `webhook_endpoint(id, workspace_id, url, secret_enc, prev_secret_enc, prev_secret_expires_at, event_types[], disabled_at)`, `webhook_event(id, type, payload)`, `webhook_delivery(event_id, endpoint_id, attempt, status_code, duration_ms, response_snippet, next_attempt_at)`.
  - The row is written in the same transaction as the domain change; pg-boss sends it, with `startAfter` taken from the schedule array.
  - UI: delivery log, manual replay, "send test event".
- **Rotation**: for 24 h, sign with both secrets (two `v1,` entries).
- **SSRF**: HTTPS only; resolve DNS and reject private, loopback, link-local and metadata ranges at connect time; no redirects.

## 6. Public API conventions

- **Keys**:
  - Format `<brand>_live_<keyId>_<secret>`, with 32 or more random bytes of secret (base62).
  - Store `keyId`, `sha256(secret)`, last 4 characters, scopes, `last_used_at`, `revoked_at`. Show the full key once.
  - Sent as `Authorization: Bearer`. Several keys per workspace; rotation is create-new then revoke.
- **Shape**:
  - `/api/v1/...`, additive changes only within v1.
  - Cursor pagination: `?limit=50&cursor=…` (max 100), response `{data, next_cursor, has_more}`.
  - Errors: `{error:{code, message, details?, request_id}}`.
  - `Idempotency-Key` on POST, stored 24 h in Postgres (unique on key id + idempotency key).
  - Timestamps ISO 8601 UTC, money in integer tiyn or decimal string plus `currency`, phones in E.164.
- **Rate limiting without Redis**:
  - `rate-limiter-flexible` 11.6.2: `RateLimiterMemory` per process for burst, `RateLimiterPostgres` (pg Pool) for the shared per-key quota.
  - Its wiki benchmarks about 995 req/s and advises load-testing above 500 req/s; expired rows are cleaned every 5 minutes. https://github.com/animir/node-rate-limiter-flexible/wiki/PostgreSQL
  - Return 429 with `Retry-After` and `RateLimit-*` headers.
- **OpenAPI from zod**:
  - zod 4.6.7 has native `z.toJSONSchema()` with targets draft-2020-12, draft-7, draft-4 and `openapi-3.0`; `.meta()` carries id and description. https://zod.dev/json-schema
  - To assemble the document: `zod-openapi` 6.0.3 or `@asteasolutions/zod-to-openapi` 9.1.0 (both peer `zod ^4`).
  - Docs UI: `@scalar/nextjs-api-reference` 0.12.28.
  - Alternatives checked: `@hono/zod-openapi` 1.6.4 (adds a router), `next-rest-framework` 6.1.1 (last published 2026-01), `@ts-rest/core` 3.52.1 (last published 2025-06).

## 7. Owner checklists

- **Bitrix24**: paid plan with REST access; admin creates an inbound webhook with scope `crm` and pastes the URL; for inbound stage sync, creates an outbound webhook (events `ONCRMDEALUPDATE`, `ONCRMDEALADD`) pointing at our URL and pastes the application token; picks funnel and stage mapping.
- **amoCRM / Kommo**: paid account; admin creates a private integration, generates a long-lived token (choose 5 years), pastes subdomain + token; picks pipeline mapping.
- **Google Calendar (MVP)**: opens Calendar settings → Share with specific people → adds our service-account email with "Make changes to events"; pastes the calendar ID; sets working hours and service durations.


---

## Decisions

- **Build Bitrix24 first, amoCRM (amocrm.ru) second, and ship Kommo as a host/config variant of the same amo adapter rather than a separate provider.** — The 2026 BISAM survey gives Bitrix24 40.4% and amoCRM 12.7% of KZ automation users. KZ resellers sell amocrm.ru licences in tenge. amoCRM and Kommo share the v4 API and differ only in hosts (amocrm.ru vs kommo.com, amojo.amocrm.ru vs amojo.kommo.com).
- **MVP auth is paste-a-credential: a Bitrix24 inbound webhook URL (scope crm) and an amoCRM/Kommo long-lived token from a private integration. No OAuth apps in MVP.** — Both are officially documented and need no moderation, redirect flow or refresh-token rotation. amo refresh tokens are single-use and expire after 3 months; Bitrix refresh tokens after 180 days. The trade-offs are that a private amo integration needs a support waiver and that long-lived tokens expire after at most 5 years, so store and surface the expiry.
- **For a later 'Connect amoCRM' button, use amoCRM's external-integration site button before considering a public marketplace integration.** — An external integration is created at authorization time and delivers client_id/secret to our webhook, with no moderation. amoCRM asks integrators to go public only if many identical ones appear.
- **Sync conversations as notes (amoCRM `common` note, Bitrix `crm.timeline.comment.add`), not through the amojo Chat API or the Bitrix Open Lines connector.** — amojo needs manual channel registration via support (1–3 days), is limited to listed accounts until the integration is public and moderated, uses HMAC-SHA1 signing, and its webhooks are sent once with no retry. `imconnector.*` works only in application context, so it needs a local or Market app per portal. Notes work with the pasted credentials today.
- **We are the source of truth for conversations and contacts. Stage sync is one-way (ours to CRM) in MVP; inbound stage changes are an opt-in second step with an explicit stage-mapping table and a loop guard.** — Inbound events are weak on both sides. amoCRM webhooks are unsigned, form-encoded, have a 2-second timeout and auto-disable after 100 failures in 2 hours. Bitrix online events carry only an ID and are never retried. Two-way sync from day one would create conflicts and loops that the MVP does not need.
- **Idempotency lives on our side: a `crm_link` table with a unique (connection, local_type, local_id), one pg-boss job per deal at a time, and find-or-create on creation (Bitrix ORIGINATOR_ID/ORIGIN_ID plus `crm.duplicate.findbycomm`; amo `contacts?query=phone`).** — Neither CRM offers an idempotency-key header. amo `request_id` only correlates batch responses, and the complex-lead method does not dedupe within a request.
- **In the Bitrix adapter, use the classic typed methods (`crm.contact.add`, `crm.deal.add`/`update`, `crm.lead.add`, `crm.status.list`, `crm.category.list`, `crm.timeline.comment.add`) behind one thin client, and branch on `crm.settings.mode.get`. Do not adopt REST 3.0 yet.** — The docs are mid-migration: classic and `crm.item.*` pages both say development is halted in favour of REST 3.0 at `/rest/api/`, but the old methods keep working at `/rest/` and REST 3.0 coverage is incomplete. Keeping method names in one file makes a later switch cheap.
- **Throttle per connection in the worker: 5 rps for amoCRM/Kommo and 2 rps sustained for Bitrix24, with backoff on 429/503 and batching of transcript notes.** — Documented limits are 7 rps per amo integration (429, then 403 block) and a Bitrix leaky bucket draining 2 req/s with a threshold of 50 per IP + portal (503 QUERY_LIMIT_EXCEEDED), plus 420 s of method time per 10 minutes.
- **Google Calendar MVP uses a service account: the owner shares one calendar with the service-account email as writer. User OAuth with `calendar.events` + `calendar.freebusy` comes later, after verification.** — Google exempts service accounts that access only their own data from verification. External apps in Testing are capped at 100 users with 7-day refresh tokens, and unverified production apps get a warning screen and a 100-user lifetime cap. Sensitive-scope review takes up to 10 days and needs a domain, privacy policy and demo video.
- **Compute availability by live `freeBusy.query` with a 30–60 s cache, re-check before insert, and insert events with a deterministic client-supplied event id. No watch channels in MVP.** — Push notifications carry no body, are not auto-renewed and are documented as not fully reliable, so they would need syncToken sync anyway. A deterministic id makes retries safe (409 duplicate is treated as success). A Postgres hold row with an exclusion constraint prevents double-booking between our own agents.
- **Store an IANA time zone per workspace (default Asia/Almaty), keep instants in timestamptz, and do slot maths in a pure `computeFreeSlots` function shared by the real and mock providers.** — Kazakhstan moved to a single UTC+5 on 2024-03-01 (tzdata 2024a). The local Node 22.18 (tz 2025b) already returns +05:00 for Asia/Almaty. Hardcoded offsets are the usual source of this bug.
- **Outbound webhooks follow Standard Webhooks exactly: `webhook-id`/`webhook-timestamp`/`webhook-signature`, `v1` HMAC-SHA256, `whsec_` secrets, the spec's retry schedule over about 3 days, 15 s timeout, 2xx only, no redirects, 410 disables, dual-signature rotation. Use the `standardwebhooks` npm package (1.4.2).** — Customers can verify with off-the-shelf libraries in any language. The schedule and failure semantics are already specified, and a Postgres outbox plus pg-boss `startAfter` implements them without Redis.
- **Public API: per-workspace keys as prefix + keyId + secret with only SHA-256 of the secret stored and the key shown once; `/api/v1`; cursor pagination; `Idempotency-Key` on POST; rate limiting with `rate-limiter-flexible` (memory burst limiter plus `RateLimiterPostgres`).** — High-entropy secrets do not need a slow hash, and the keyId gives an O(1) lookup. `RateLimiterPostgres` is documented at about 1,000 req/s, which is ample for an SMB API and keeps the no-Redis constraint.
- **Generate OpenAPI from the same zod 4 schemas that validate requests, assembled with `zod-openapi` 6.x (or `@asteasolutions/zod-to-openapi` 9.x) and rendered with `@scalar/nextjs-api-reference`. Do not adopt a routing framework such as `next-rest-framework` or ts-rest.** — zod 4.6.7 ships native `z.toJSONSchema()` with an openapi-3.0 target, and both generators peer-depend on zod ^4. Plain App Router route handlers keep the stack small. `next-rest-framework` was last published in 2026-01 and `@ts-rest/core` in 2025-06.
- **Mocks are Postgres-backed simulators with a dev UI and fault injection, and the mock 'stage changed in CRM' button posts a real-format payload through the real inbound parser.** — The web and worker processes must see the same mock state, and there is no Docker or local service to lean on. Driving the real parser from the mock tests the riskiest code (form-encoded vendor payloads) before any keys exist.

## Owner steps

1. Ask the first pilot customers which CRM and plan they use (Bitrix24 .kz/.ru/.com cloud or box, amoCRM on amocrm.ru, or Kommo). This confirms the build order and whether their plan includes REST access.
2. Provide a public HTTPS domain for the product, with a homepage and a privacy policy on that same domain. CRM callbacks, Google verification and customer webhooks all need it.
3. Bitrix24: register a test portal (preferably bitrix24.kz) and activate the REST trial/demo or a paid plan. Ask Bitrix24 KZ support or a KZ partner in writing whether webhooks/REST in the KZ zone require the «BitrixGPT + Маркетплейс» subscription and what it costs.
4. Bitrix24: as portal admin, create an inbound webhook (Developer resources → Other → Inbound webhook) with scope `crm` and hand over the URL through a secure channel. Later, create an outbound webhook for ONCRMDEALUPDATE/ONCRMDEALADD pointing at our URL and hand over its application token.
5. amoCRM: open a test account on amocrm.ru (through a KZ partner if paying in tenge; expect a 6-month minimum). As admin, create a private integration, generate a long-lived token with the maximum term, and hand over subdomain + token. Sign the tech-support waiver if amoCRM asks for it.
6. Kommo: only if a customer actually uses it, create a Kommo account and repeat the private integration and long-lived token steps there.
7. Google: create a Google Cloud project under a company Google account, enable the Google Calendar API, create a service account and a JSON key, and hand the key over securely. Share one test calendar with the service-account email with 'Make changes to events'.
8. Google, later, before self-serve 'Connect Google Calendar': configure the OAuth consent screen (External), verify the domain in Search Console, publish the privacy policy, record the demo video, and submit sensitive-scope verification (allow up to 10 days).
9. Later, only if chat mirroring into CRM inboxes is wanted: write to amoCRM/Kommo tech support to register a Chat API channel (name, webhook URL with :scope_id, SVG logo, integration id, account ids), and decide whether to pursue a public amoCRM integration or a Bitrix24 Market listing.
10. Decide the commercial terms that affect the design: which plans get the Public API and webhooks, and the per-key rate limits to publish.

## Unverified

- Whether Bitrix24 cloud portals in the KZ zone (bitrix24.kz) require the «BitrixGPT + Маркетплейс» subscription for inbound webhooks/REST. The helpdesk states the rule only for the ru zone, the bitrix24.kz pricing page text I could read did not mention REST, and the KZ subscribe page returned 404.
- Which Bitrix24 plan lineup (RU-style Базовый/Стандартный/Профессиональный vs international Vibe+/Essentials) and which OAuth/helpdesk rules apply to .kz portals, and where KZ portal data is hosted.
- How widely Kommo (kommo.com accounts) is used by KZ businesses. I found KZ resellers selling amoCRM (amocrm.ru) licences and a Kommo partner listing whose page returned 404; no usage data for Kommo in KZ.
- The official amoCRM partner status of the KZ resellers found (mcrm.kz and others) is self-declared; I did not check it against an amoCRM partner catalogue.
- The dedicated amoCRM RU documentation page for long-lived tokens returned 404. The facts (1 day to 5 years, shown once, Keys tab) come from the RU step-by-step OAuth page and the Kommo docs.
- The full Kommo token endpoint host. The Kommo OAuth page names only `POST /oauth2/access_token`; `https://{subdomain}.kommo.com/oauth2/access_token` is inferred from amoCRM.
- Whether an integration registered on amocrm.ru can be used against Kommo accounts or needs a separate registration in Kommo. I assumed separate registrations; not confirmed.
- amoCRM incoming CRM webhooks: no signature mechanism is documented on the pages read; I did not find an official statement that none exists. The exact form keys (`leads[status][0][...]`, presence of `pipeline_id`) are inferred from the documented nested structure.
- Maximum text length for amoCRM notes and Bitrix24 timeline comments, and whether Bitrix timeline comments render BBCode. Neither is stated on the pages read.
- Behaviour of `crm.lead.add` when a Bitrix24 portal is in simple CRM mode (no leads). The mode page does not say whether it errors.
- Whether `imconnector.send.messages` can import operator-side (outgoing) messages via `message.user_id`. The doc is ambiguous.
- Bitrix24 REST 3.0 `crm.deal.add`/`crm.lead.add` parameter schemas and how complete REST 3.0 CRM coverage is; the REST 3.0 overview page returned 404.
- The Bitrix24 page describing `application_token` verification returned 404; the verification rule is taken from the local-webhooks and events pages.
- Google's own classification of Calendar scopes. `calendar` and `calendar.events` as sensitive comes from a vendor doc (Nylas), not a Google page. The tier of `calendar.freebusy`, `calendar.events.freebusy`, `calendar.events.owned`, `calendar.app.created` and `calendar.calendarlist.readonly` is unconfirmed.
- That a service account can read and write a calendar shared with it by `calendarId` without calling `calendarList.insert`, including for personal @gmail.com calendars. This is common practice, but I found no official statement.
- That service accounts cannot add attendees without domain-wide delegation (`forbiddenForServiceAccounts`). This comes from forum and blog posts; it is not on the official errors page.
- Maximum and default expiration of Calendar watch channels, and whether webhook-domain verification is still required. The push guide read does not state either.
- A recommended timestamp tolerance for Standard Webhooks verification (the spec gives no number) and the default tolerance in the `standardwebhooks` package.
- API details of `zod-openapi` 6.x and `@asteasolutions/zod-to-openapi` 9.x (only versions and the zod ^4 peer dependency were checked), and compatibility of `@scalar/nextjs-api-reference` 0.12.x and `next-rest-framework` with Next.js 16.5.
- Whether `rate-limiter-flexible` 11.x still ships `RateLimiterPrisma`/Drizzle variants. The wiki sidebar lists them, but I verified only the PostgreSQL page.
- The tzdata version on whichever managed Postgres is chosen. I verified only Node's tz data (2025b) on this machine.
