# Kazakhstan integrations: Kaspi payments, Altegio booking, MoySklad inventory, data-protection basics

Research date: 2026-12-04. All facts below were read from the cited pages on that date unless listed under "unverified". Section 4 is not legal advice.

---

## 1. KASPI — "invoice to the customer's phone number"

### 1.1 Bottom line
Kaspi has **no official public API** through which an ordinary merchant can push a remote payment request to a phone number and read back paid/unpaid. The feature exists only as a manual action in the Kaspi Pay app / Kaspi POS. Every "Kaspi Pay API" used by chatbots in Kazakhstan is a third-party service that drives the merchant's own Kaspi Pay through a staff member with the standard "Кассир" role.

### 1.2 Official Kaspi surfaces (do not confuse them)

| Surface | What it is | Usable for our use case? | Source |
|---|---|---|---|
| Kaspi Pay app / mobile POS / Smart POS "Удалённая оплата" | Cashier enters customer phone + amount (+ description on Smart POS) and sends an invoice; confirmation appears in the app | Manual only, no API | https://guide.kaspi.kz/partner/ru/pos/payments/remote/q1863 |
| Kaspi Pay "Ссылка для оплаты" | Static link per sales point; customer opens it in the Kaspi.kz app, **types the amount himself**, pays; cashier gets an in-app notification | Manual; no amount binding, no status API | https://guide.kaspi.kz/partner/ru/pos/payments/remote/q2098 |
| Kaspi Shop (marketplace) API | Orders / products of "Магазин на Kaspi.kz" (get orders, accept, change status, waybill) | No — marketplace only, no invoicing | https://guide.kaspi.kz/partner/ru/shop/api/orders |
| Smart POS integration API | Client-server HTTPS API to a physical Smart POS terminal on the local network, token-protected, for cash-register software | No — needs a terminal on a LAN | https://guide.kaspi.kz/cdn/content/pay//product/documents/Kaspi%20POS/Smart-POS-Dokymentatsia-po-integratsii.pdf (described via search result; PDF not read in full) |
| "Платежи на Kaspi.kz" | Biller partnership by application (goods suppliers, service providers, self-service machines). Customer starts the payment inside the Kaspi app; Kaspi calls the partner's endpoint with `command=check` / `command=pay`, `txn_id`, `account`, `sum`; result codes 0/1/2/3/9 | Pull model, customer-initiated, by application and contract; not a push invoice | https://guide.kaspi.kz/partner/ru/payments ; protocol shape seen only in a third-party doc: https://docs.google.com/document/d/1Nh1YFJUn5D1RaRZtFdwsv0vQNScRgEWHzPudvxKsMEE/export?format=txt |
| kaspipay.kz "Технический регламент" | API for **MPP participants** (other banks'/wallets' apps that scan a Kaspi QR): `https://{host}/api/v1/qr/scan`, `checkout`, `notifyPayment`, `refund`; headers `X-Request-ID`, `X-Caller-Name`, `X-Locale` | No — it is for payment-system participants, not merchants | https://kaspipay.kz/documents/p5r.pdf |

Gotcha: integrator blog posts that show a merchant "Kaspi Merchant API" with OAuth at `api.kaspi.kz/auth/token` and `/qr/v1/scan|checkout|notifyPayment` (e.g. https://osn.kz/blog/kaspi-bank-api-integration-guide) cite no official source. The method names match the MPP regulation above, so do not design against them.

Kaspi's own fee: base tariff 0.95% for accepting Kaspi Gold by QR/card (https://guide.kaspi.kz/partner/ru/app/conditions/q1445). It is charged by Kaspi separately from any gateway subscription.

### 1.3 Third-party gateways (all unofficial, all via the "Кассир" role)

How they work: the merchant adds a staff member with the "Кассир" role on a **separate phone number**; the service logs in as that cashier by SMS code and issues invoices on its behalf. Money goes straight to the merchant's Kaspi account; the gateway never holds funds. An open-source equivalent shows the mechanism: it emulates the Kaspi Pay mobile client (device identity, keypair, `APP_*` headers that "соответствуют реальному клиенту Kaspi Pay", SMS login) — https://github.com/tapter-dev/kaspi-pos-automation (MIT).

Risk, stated plainly:
- Not sanctioned by Kaspi. ApiPay's own wording: "независимый сервис поверх вашего Kaspi Pay, а не официальная интеграция и не партнёр Kaspi" and "Гарантий за действия третьей стороны не даёт никто" (https://apipay.kz , https://apipay.kz/guides/bezopasnost-i-kak-rabotaet-apipay).
- Kaspi allows one session per number: any login to the cashier number in the Kaspi Pay app kills the link and invoices stop until reconnect.
- Kaspi can throttle the cashier (`kaspi_throttled`) or change/validate the client; the service can break without notice.
- I found no published Kaspi statement permitting or forbidding this automation (see unverified).

| Service | Site / docs | Price (₸/month) | Notes |
|---|---|---|---|
| ApiPay (ТОО «ApiPay», БИН 260740019652, operating since 2026-02-02) | https://apipay.kz , https://apipay.kz/openapi.json , https://apipay.kz/apipay-api-docs.md , https://apipay.kz/partner-api.md | 10 000 (900 ops/30 d), 25 000 (3 000), 60 000 (9 000), 90 000 (18 000); 0% of turnover | Sandbox free right after registration, Partner API for platforms, best-documented |
| Qut Pay | https://qut.kz/tarify/ , https://api.qut.kz/docs/guide/tariffs | 0 (20 payments/mo), 4 990 (800), 14 900 (4 000), 39 900 (15 000), 79 900 "Partner" (30 000, Partner API) | Legal entity not named on the page |
| Tole | https://tolepay.kz/ru#pricing | 9 000 – 80 000 | From comparison page only |
| Aitole | https://aitole.kz/kaspi-api/ | 0 (20/mo), 7 000 (500), 30 000 (unlimited) | From its own comparison page |
| darPAY / AiPay / xpayment / PayProverkaBot | https://darpay.kz , https://aipay.kz , https://xpayment.kz/docs , https://pay.proverkacheka.kz/ | varies | Not examined in depth |

Comparison source (written by a competitor, prices as of 2026-11-18): https://aitole.kz/sravnenie/

### 1.4 ApiPay REST reference (the implementation to write first)

- Base URL `https://api.apipay.kz/api/v1`; header `X-API-Key`; JSON.
- Rate limits: 200 req/min per key; `GET /invoices/{id}` 1000/min; `429` with `Retry-After`.
- No official SDK. The npm package `apipay` is unrelated.

| Method | Path | Purpose |
|---|---|---|
| POST | `/invoices` | Invoice to phone. Async: returns `status: "processing"` |
| GET | `/invoices/{id}` | Status (polling) |
| GET | `/invoices` | List, filters |
| POST | `/invoices/{id}/cancel` | Only in `pending`/`processing` |
| POST | `/invoices/{id}/refund` | Full or partial refund; window 1 year |
| POST | `/invoices/qr` | Dynamic QR (`static:false`, lives under 3 min) or payment link (`static:true`) |
| POST | `/clients/check` | Is this phone a Kaspi client (60/min per key, 10/min per cashier) |
| POST | `/invoices/{id}/simulate-status` | Sandbox only |
| GET | `/tariff`, `/account/health` | Package usage; `connection.needs_reauth` |

`POST /invoices` body: `phone_number` (format `8XXXXXXXXXX`; the field name `phone` gives 422), `amount` (whole tenge, min 1; fractions give `422 amount_must_be_whole_tenge`), `description` (max 60 chars), `external_order_id`, `external_order_id_idempotency` (duplicate gives `409 duplicate_idempotency_key` with the existing `invoice_id`), `connection_id` (which cashier), `internal_comment`.

Statuses (https://apipay.kz/guides/zhiznennyy-tsikl-scheta):
`processing` → `pending` → `paid` | `cancelled` | `expired` | `error`; plus `cancelling` (transient) and `partially_refunded`. There is no `refunded`: a full refund stays `paid` with `is_fully_refunded: true`.
- Phone invoice lifetime: 24 hours, then `expired`.
- Late transitions are legal: `cancelled → paid`, `expired → paid`, `error → paid`, `error → pending`. Keep re-checking closed invoices for 24 h.
- `paid` webhook usually arrives in 10–30 s, rarely up to 10 min.

Webhooks (https://apipay.kz/guides/nastroyka-webhookov-apipay):
- Events: `invoice.status_changed`, `invoice.refunded`, `invoice.qr_scanned`, `webhook.test` (23 in total; ignore unknown ones).
- Envelope: `event`, `is_sandbox`, `invoice{...}`, `source`, `timestamp` (ISO 8601 UTC).
- Signature: header `X-Webhook-Signature: sha256=<hex>` = HMAC-SHA256 of the **raw body** with the webhook secret (not the API key). Compare in constant time.
- Reply any 2xx within 10 s. Live retries: up to 11 attempts over about 2 hours; 4xx other than 429 is final; 301/302/303 lose the POST.
- Live `webhook_url` must be an HTTPS domain: bare IPs and tunnels are rejected (`webhook_url_requires_domain`, `webhook_url_tunnel_forbidden`).
- Dedupe key `(invoice.id, invoice.status)`. Polling must remain as a backstop.

Sandbox: separate key, invoices never reach Kaspi, 1 000 test invoices per organisation. Magic numbers: `87770000002` → `client_not_found`, `87770100003` → `kaspi_throttled`, others → `pending`; `simulate.delay_seconds` holds `processing`.

Onboarding per merchant: register by phone (WhatsApp confirmation) → business questionnaire (until approved, connecting a cashier returns `403 kyc_required`) → add cashier number + SMS code → 3-day trial (50 live invoices/day) → paid plan. When the package is exhausted, API invoices get `429 tariff_limit_reached`.

Multi-tenant options (https://apipay.kz/guides/apipay-dlya-platform-i-saas , https://apipay.kz/partner-api.md):
- A. Each tenant brings its own `X-API-Key` + webhook secret; we store them encrypted per tenant.
- B. Partner API, base `https://api.apipay.kz/api/partner`, header `X-Partner-Key`: `POST /organizations`, `POST /organizations/{id}/api-key` (not idempotent — old key dies at once), cashier auth `kaspi-auth/init` → `send-phone` → `verify-otp`, `POST .../kyc/invite`, tariff endpoints. Test key immediately; live key after approval. 120 req/min. Each organisation still pays its own tariff. One cashier number serves one sales point.

### 1.5 Card-acquiring fallback
Freedom Pay has public docs: `POST https://api.freedompay.kz/init_payment.php` with `pg_merchant_id`, `pg_order_id`, `pg_amount`, `pg_description`, `pg_salt`, `pg_sig` (MD5 over script name + sorted values + secret, joined by `;`); returns `pg_redirect_url`; `pg_lifetime` 300–604800 s (default 86400); `pg_testing_mode=1`; server callback to `pg_result_url` with `pg_result` 1/0/2; test host `https://test-api.freedompay.kz` — https://freedompay.kz/docs-en/merchant-api/pay . ioka, TipTop Pay, Wooppay, PayBox were not examined (unverified).

### 1.6 PaymentProvider sketch

```ts
type InvoiceStatus = 'creating' | 'issued' | 'paid' | 'expired' | 'cancelled' | 'failed';
type RefundState   = 'none' | 'partial' | 'full';

interface CreateInvoiceInput {
  tenantId: string;
  orderId: string;            // our id, also used as the idempotency key
  customerPhone: string;      // E.164 in our DB; the adapter converts to 8XXXXXXXXXX
  amountTiyn: number;         // integer; adapter rejects non-whole tenge for Kaspi
  description: string;        // adapter truncates to provider limit (60 for ApiPay)
  expiresInSec?: number;
}
interface Invoice {
  providerInvoiceId: string;
  status: InvoiceStatus;
  refund: RefundState;
  payUrl?: string;            // link/QR providers; undefined for push-to-phone
  expiresAt?: Date; paidAt?: Date;
  failureCode?: string;       // e.g. client_not_found, kaspi_throttled
  raw: unknown;
}
interface PaymentProvider {
  readonly id: 'mock' | 'apipay' | 'kaspi-manual' | 'freedompay';
  readonly capabilities: {
    pushToPhone: boolean; payLink: boolean; cancel: boolean;
    refund: 'none' | 'full' | 'partial'; webhook: boolean;
  };
  createInvoice(input: CreateInvoiceInput): Promise<Invoice>;
  getStatus(tenantId: string, providerInvoiceId: string): Promise<Invoice>;
  cancel(tenantId: string, providerInvoiceId: string): Promise<Invoice>;
  refund?(tenantId: string, providerInvoiceId: string, amountTiyn?: number): Promise<Invoice>;
  parseWebhook(tenantId: string, rawBody: Buffer, headers: Record<string, string>):
    Promise<{ providerInvoiceId: string; status: InvoiceStatus; dedupeKey: string } | null>;
  healthCheck(tenantId: string): Promise<{ ok: boolean; needsReauth?: boolean; detail?: string }>;
}
```
Status mapping for ApiPay: `processing`→`creating`, `pending`→`issued`, `paid`/`partially_refunded`→`paid` (+ refund state), `expired`, `cancelled`, `error`→`failed`. Our state machine must accept `expired|cancelled|failed → paid`.

Worker behaviour (pg-boss): after `createInvoice` schedule polls at 5 s, 15 s, 30 s, then every 60 s until terminal; one reconciliation poll per closed invoice for 24 h; webhook handler only verifies, stores and enqueues.

Mock behaviour: `MockKaspiProvider` stores invoices in Postgres, goes `creating → issued` after 1–2 s, expires after a configurable TTL (default 24 h, shortened in tests), and the simulator page shows a phone mock-up with "Оплатить", "Отклонить" and "Mark as paid late" buttons. It should honour the same magic numbers as the ApiPay sandbox (`87770000002` → `client_not_found`) and emit a signed webhook to our own endpoint so the real webhook path is exercised.

---

## 2. ALTEGIO (ex-YCLIENTS)

Docs: https://developer.alteg.io/en (markdown copies at `…/en/<page>.md`, index https://developer.alteg.io/llms.txt).

### 2.1 Base URL, auth, limits
- Base `https://api.alteg.io/api`, paths under `/v1/` and `/v2/`. V1 "will be gradually deprecated", V2 recommended for new work, V3 is a prototype that cannot serve calls.
- Header `Accept: application/vnd.api.v2+json` on v1 calls.
- Partner only: `Authorization: Bearer <partner_token>`. Partner + user: `Authorization: Bearer <partner_token>, User <user_token>`.
- **Rate limit: 200 requests/min or 5 requests/sec per IP.** For us that is one budget shared by all tenants on our egress IP.
- Kazakhstan: `POST /book_record` documents a `national_id` field, "Client IIN — 12 digits… Accepted only for locations in Kazakhstan", so api.alteg.io serves KZ locations. YCLIENTS (developers.yclients.com / api.yclients.com) is the Russia/Belarus brand. Make the base URL a per-connection setting.

### 2.2 How a salon grants access (https://developer.alteg.io/en/get-api-key , https://developer.alteg.io/en/developers/marketplace-quickstart)
1. We register a developer account in the Altegio Marketplace (https://app.alteg.io/appstore/developers/1). The partner token appears under Account settings → Account details.
2. Route A, marketplace app (the multi-tenant route): create an application, set a system user under "API Access" (gives the user token), choose access rights. Install is a two-step handshake:
   - Owner: `POST https://api.alteg.io/api/v1/company/{location_id}/marketplace/applications/{application_id}/grant_access` (or the "Connect" button) → `pending`.
   - Us, within 12 hours: `POST https://app.alteg.io/marketplace/partner/callback` with `{"salon_id", "application_id"}` and the partner token → `active`. Note the host is `app.alteg.io`, not `api.alteg.io`.
   - Check: `GET https://app.alteg.io/marketplace/salon/{location_id}/application/{application_id}`. Statuses `pending`, `active`, `freezed`.
   - Draft apps can be installed on our own test location before moderation.
3. Route B, single salon: `POST /api/v1/auth` with the salon user's login + password → `data.user_token`. Token is regenerated on password change.

### 2.3 Endpoints

| Need | Method + path (v1) | Auth |
|---|---|---|
| Bookable services | `GET /book_services/{location_id}` | partner |
| Bookable staff | `GET /book_staff/{location_id}` | partner |
| Free dates | `GET /book_dates/{location_id}?service_ids[]=&staff_id=&date=` or `date_from`/`date_to` | partner |
| Free slots | `GET /book_times/{location_id}/{team_member_id}/{date}?service_ids[]=` (staff `0` = any) → `time`, `seance_length`, `sum_length`, `datetime` | partner |
| Nearest slots | `GET /book_staff_seances/{location_id}/{team_member_id}` | partner |
| Validate | `POST /book_check/{location_id}` | partner |
| Create booking | `POST /book_record/{location_id}` — `phone`, `fullname`, `email`, `code` (SMS code, only if the location requires confirmation), `comment`, `api_id`, `appointments[{id, services[], staff_id, datetime}]` → `record_id`, `record_hash` | partner |
| Reschedule | `PUT /book_record/{location_id}/{record_id}` — `datetime`, `comment` | partner + user |
| Cancel | `DELETE /user/records/{record_id}/{record_hash}` or `DELETE /locations/{location_id}/appointments/{record_id}` | partner + user |
| Admin create/read/update | `POST|GET|PUT /locations/{location_id}/appointments[/{record_id}]` (legacy `/records/{id}`, `/record/{id}/{record_id}`); PUT is a full replace | partner + user |
| Client search | `POST /locations/{location_id}/clients/search` | partner + user |
| Client create | `POST /clients/{location_id}` | partner + user |
| Full catalogue | `GET /services/{location_id}`, `GET /locations/{location_id}/team_members` | partner + user |
| Webhook settings | `GET|POST /hooks_settings/{location_id}` (POST replaces the whole URL set) | partner + user |

`book_record` errors: 422/433 slot taken, 422/432 bad SMS code, 422/431 bad phone, 403/434 blacklisted, 422/436 no staff available, 422 `online_booking_refused` (show `meta.message` to the client, do not retry).

### 2.4 Webhooks
Events to the location's URLs: RecordEvent, ClientEvent, ServiceEvent, StaffEvent, ScheduleEvent (update only), GoodEvent, FinancesOperationEvent and others; `data` mirrors the matching GET. The docs describe no signature and no retry policy. App lifecycle callbacks (`uninstall`, `freeze`, `payment`) go to the application's `callback_url` and carry `partner_token` for origin checking. Source: https://developer.alteg.io/en/developers/openapi

### 2.5 Licence gotchas (https://developer.alteg.io/en/api-license-agreement)
- Forbidden: "Use the API to create applications that compete with Altegio's core services". Our product has its own booking module.
- Altegio may suspend access "at any time, with or without cause, with or without notice".

---

## 3. MOYSKLAD — JSON API 1.2

Docs: https://dev.moysklad.ru/doc/api/remap/1.2/ ; source markdown https://github.com/moysklad/api-remap-1.2-doc . Official TypeScript SDK `@moysklad/remap-1.2-sdk` 0.38.0 (Apache-2.0, Node >= 22, generated from OpenAPI); community package `moysklad` 0.21.1.

### 3.1 Auth
- Base `https://api.moysklad.ru/api/remap/1.2`.
- Basic (`login:password`) or `Authorization: Bearer <token>`.
- User token: `POST /security/token` with Basic auth → `access_token`. Generating a new token **revokes the user's earlier tokens**.
- Solution token: issued to a vendor's server when the account installs our "серверное решение" (Vendor API activation PUT, 10 s timeout); unlimited lifetime, revoked on uninstall or suspend — https://github.com/moysklad/api-vendor-1.0-doc
- `Accept-Encoding: gzip` is mandatory; without it the server answers 415.

### 3.2 Rate limits (https://github.com/moysklad/api-remap-1.2-doc/blob/master/md/_restrictions.md)
Budget is 45 units per 3 seconds, counted per user or per solution since 2026-02-16.

| Auth | Cost per request | Effective |
|---|---|---|
| Token of a published (public/private) solution | 1 | 45 req / 3 s |
| Solution in "Черновик" / "На модерации" | 4 | 11 req / 3 s |
| Login+password or user token, **from 2026-12-01** | 4 | **11 req / 3 s** |
| `GET /report/stock/all`, `GET /report/stock/bystore` (any auth) | 5 | 9 req / 3 s |

Also: 5 parallel requests per user/solution, 20 per account; 1000 rows max per page; 8 KB headers; 20 MB body. On 429 read `X-Lognex-Retry-After` (ms); also `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-Lognex-Retry-TimeInterval`, `X-Lognex-Reset`. Auto-ban: more than 200 identical failing requests/min, or more than 200 requests/min ending in 429, within the last hour disables API access until support restores it.

### 3.3 Endpoints we need
| Need | Endpoint | Notes |
|---|---|---|
| Product search | `GET /entity/assortment?search=<text>&limit=` with header `X-Lognex-Remap-Beta-Feature: assortmentWithoutStock` | New lightweight endpoint; returns no stock fields; `search` is a separate parameter, not a filter. The header-less old endpoint will be retired during 2027 |
| Stock for found items | `GET /report/stock/all/current?stockType=quantity&filter=assortmentId=<id1>,<id2>` | One `stockType` per call: `stock`, `freeStock`, `quantity`, `reserve`, `inTransit`; zero rows need `include=zeroLines`; join on `assortmentId` |
| Stock by store | `GET /report/stock/bystore/current?stockType=freeStock&filter=assortmentId=…;storeId=…` | Needs admin or the "Остатки" permission |
| Incremental sync | `…/current?changedSince=YYYY-MM-DD HH:MM:SS` | Max 24 h back; returns current values of changed items; do a full sync daily |
| Full report | `GET /report/stock/all`, `GET /report/stock/bystore` (`filter=store=<href>`, `search=`, `stockMode`, `groupBy=product|variant|consignment`) | 5 units each, paginated by 1000 |
| Prices | `salePrices[]`, `minPrice`, `buyPrice` on product/variant; `value` is in **kopecks** (hundredths of the account currency) | Divide by 100 |
| Stores | `GET /entity/store` | |

### 3.4 Webhooks
- Entity webhooks: `POST /entity/webhook` (`url`, `action` CREATE/UPDATE/DELETE/PROCESSED, `entityType`, `diffType=FIELDS` to get `updatedFields`). Payload has `events[].meta.href`, `action`, `accountId` — a pointer, not the data.
- Stock webhooks: `/entity/webhookstock`, fired every 1–5 minutes, payload `reportUrl` to call.
- Paid plans (and trial) only. Receiver must answer 200/204 within **1500 ms**; 3 immediate retries, then the notification is dropped. `requestId` query parameter identifies retries. Webhooks are switched off after the receiver fails for more than 7 of the last 10 days.
- Managing webhooks needs the account admin or a solution with that permission.

### 3.5 Kazakhstan
https://www.moysklad.kz/ is the KZ site (RU/KZ switcher, footer "© 2022–2026 TОО «Логнекс»", Astana Hub badge, Kaspi Smart POS integration, sales +7 700 814-59-29, support@moysklad.kz). Its developer link points to dev.moysklad.ru, i.e. the same API.

### 3.6 InventoryProvider sketch
```ts
interface InventoryItem { id: string; name: string; sku?: string; priceTiyn?: number; currency: 'KZT'; }
interface StockLine { itemId: string; storeId?: string; available: number; reserved?: number; }
interface InventoryProvider {
  readonly id: 'mock' | 'moysklad';
  searchItems(tenantId: string, query: string, limit?: number): Promise<InventoryItem[]>;
  getStock(tenantId: string, itemIds: string[], opts?: { storeIds?: string[]; byStore?: boolean }): Promise<StockLine[]>;
  listStores(tenantId: string): Promise<{ id: string; name: string }[]>;
  syncChangedSince?(tenantId: string, since: Date): Promise<StockLine[]>;
  parseWebhook?(tenantId: string, rawBody: Buffer, query: URLSearchParams): Promise<{ kind: 'stock' | 'entity'; fetchUrl?: string } | null>;
}
```
Mock: seeded catalogue per tenant in Postgres with an editable stock grid in the simulator; a "sell 1" button decrements stock and emits a fake `webhookstock` call.

---

## 4. Data protection and messaging rules (not legal advice)

Law "О персональных данных и их защите" No. 94-V, current text: https://prg.kz/m/amp/document/31396226/2/120000

| Rule | Text / effect | Practical consequence |
|---|---|---|
| Art. 12(2), as amended by Law 326-VIII, in force 2026-08-25 | Storage is done "в базе и (или) цифровом объекте, которые находятся на территории Республики Казахстан" | Primary PostgreSQL holding customers' personal data must sit on servers in Kazakhstan |
| Art. 16 | Cross-border transfer only to states that protect personal data; otherwise with the subject's consent (or treaty/law) | Sending chat text to an LLM or a messaging API abroad is a cross-border transfer: get explicit consent wording, minimise what is sent |
| Art. 8 | Consent may not outlive its purpose; on withdrawal processing must stop within 15 working days | Per-contact consent record with timestamp, source, text version; deletion/anonymisation job |
| Art. 19-1, in force 2026-01-18 | Automated processing that creates, changes or ends a person's rights needs consent; the operator must explain it, allow an objection, answer within 3 working days | Tell customers they are talking to an AI, offer a human hand-off, log objections |
| Law 326-VIII | Operators classified by number of subjects (up to 10 000 small; 10 000–500 000 medium; above large); registers of operators and of breaches | Tenants are operators, we are a processor; keep a breach log — https://www.bakermckenzie.com/en/insight/publications/2026/07/kazakhstan-new-amendments-to-personal-data-legislation |

Broadcasts: I could not locate a Kazakh statute that sets an explicit prior-consent rule for marketing messages in messengers. What is confirmed: WhatsApp's Business Messaging Policy (updated 2026-09-23) requires opt-in before messaging and honouring opt-out requests on or off WhatsApp — https://whatsappbusiness.com/policy/ ; a 2026 law gives mobile subscribers the right to refuse advertising mailings, with details left to bylaws — https://digitalbusiness.kz/2026-08-16/kazahstantsam-razreshat-otkazatsya-ot-odnoy-iz-samih-razdrazhayushchih-uslug-mobilnih-operatorov/ . Build `marketingConsent` (boolean, timestamp, channel, source, wording version), a STOP keyword, and keep transactional messages separate from marketing.

Payments: a payment organisation must pass учётная регистрация at the National Bank before providing payment services — https://nationalbank.kz/ru/news/uchetnaya-registraciya-platezhnoy-organizacii . In the designs above money goes from the buyer directly to the merchant's Kaspi account (or the merchant's own acquiring contract); the platform never holds or forwards funds.

What the landing "security" section may honestly say:
- "Money goes directly to your Kaspi account; we never hold customer funds."
- "Customer data is stored on servers in Kazakhstan" — only once it is true.
- "Encrypted in transit; integration keys stored encrypted; per-tenant isolation; access logging."
- "Kaspi invoices are issued through a third-party service connected to your Kaspi Pay cashier; it is not an official Kaspi integration."
It may not say: "official Kaspi partner/integration", "certified", "fully compliant with the law", or "data never leaves Kazakhstan" while LLM or messaging APIs abroad are in use.

---

## 5. BookingProvider sketch (Google Calendar and Altegio)

```ts
interface Slot { startsAt: Date; durationSec: number; staffId?: string; }
interface BookingInput {
  tenantId: string; serviceIds: string[]; staffId?: string;      // undefined = any
  startsAt: Date; customer: { phone: string; name: string; email?: string };
  comment?: string; externalId: string;                           // our id -> Altegio api_id
}
interface Booking { id: string; cancelToken?: string; status: 'confirmed' | 'cancelled'; startsAt: Date; staffId?: string; raw: unknown; }
interface BookingProvider {
  readonly id: 'mock' | 'google-calendar' | 'altegio';
  readonly capabilities: { services: boolean; staff: boolean; clients: boolean; webhooks: boolean };
  listServices(tenantId: string): Promise<{ id: string; title: string; priceMin?: number; durationSec?: number }[]>;
  listStaff(tenantId: string, serviceIds?: string[]): Promise<{ id: string; name: string }[]>;
  listFreeDates(tenantId: string, q: { serviceIds: string[]; staffId?: string; from: Date; to: Date }): Promise<string[]>;
  listFreeSlots(tenantId: string, q: { serviceIds: string[]; staffId?: string; date: string }): Promise<Slot[]>;
  create(input: BookingInput): Promise<Booking>;                  // maps 422/433 to SlotTakenError
  reschedule(tenantId: string, bookingId: string, startsAt: Date): Promise<Booking>;
  cancel(tenantId: string, bookingId: string, cancelToken?: string): Promise<void>;
  findClientByPhone?(tenantId: string, phone: string): Promise<{ id: string; name: string } | null>;
  upsertClient?(tenantId: string, c: { phone: string; name: string }): Promise<{ id: string }>;
  parseWebhook?(tenantId: string, rawBody: Buffer): Promise<{ kind: 'record' | 'client' | 'schedule'; id: string; action: string } | null>;
}
```
- Altegio adapter: `book_services` / `book_staff` / `book_dates` / `book_times` / `book_check` / `book_record`; store `record_id` + `record_hash`; `staff_id: 0` for "any".
- Google Calendar adapter: services, staff and working hours come from our own DB; free slots = working hours minus busy intervals; `capabilities.clients = false`.
- Mock: generated weekly schedule with a deterministic seed, random pre-booked slots, a simulator calendar where the tester can block a slot to provoke `SlotTakenError`.

Env selection: `PAYMENT_PROVIDER=mock|apipay|kaspi-manual|freedompay`, `BOOKING_PROVIDER=mock|google-calendar|altegio`, `INVENTORY_PROVIDER=mock|moysklad` as platform defaults, overridden by per-tenant connection rows; `APIPAY_BASE_URL`, `APIPAY_PARTNER_KEY`, `ALTEGIO_API_BASE`, `ALTEGIO_PARTNER_TOKEN`, `ALTEGIO_APPLICATION_ID`, `MOYSKLAD_API_BASE`.


---

## Decisions

- **Treat Kaspi phone invoicing as an unofficial integration behind PaymentProvider, and write ApiPayProvider as the first real implementation.** — Kaspi publishes no merchant API for remote invoices; its official surfaces are the manual app, the marketplace Shop API, the Smart POS LAN API, the biller check/pay protocol and the MPP QR regulation. ApiPay has the most complete public contract (OpenAPI, statuses, signed webhooks, idempotency key, free sandbox, Partner API for platforms), so the adapter can be written and contract-tested today.
- **Add a second, zero-risk Kaspi implementation: 'kaspi-manual' — send the tenant's own Kaspi Pay payment link or QR and let an operator confirm payment in the inbox.** — It uses only official Kaspi functions, so it keeps working if a cashier-role gateway breaks or Kaspi blocks that automation. It is the honest default for tenants who do not want a third-party service on their Kaspi Pay.
- **Model invoice status as creating / issued / paid / expired / cancelled / failed plus a separate refund state, and allow expired, cancelled and failed to move to paid.** — ApiPay documents an async 'processing' stage, an 'error' status that is not always final, no 'refunded' status, and late transitions such as expired → paid. The four statuses in the brief would lose money-relevant cases.
- **Use webhook plus polling for payment confirmation, with a 24-hour reconciliation poll for closed invoices, all in the pg-boss worker.** — ApiPay itself states webhooks do not replace polling, the paid webhook can lag up to 10 minutes, and live webhook URLs must be a real HTTPS domain (tunnels and IPs are rejected), so local development can only rely on polling or the mock.
- **Store payment credentials per tenant (API key, webhook secret, cashier connection id) and start with tenant-supplied keys; apply for the ApiPay Partner key in parallel.** — Tenant-supplied keys need no approval. The Partner API removes manual setup (create organisation, cashier OTP flow, key issuing) but its live key requires approval and each organisation still pays its own tariff.
- **Write FreedomPayProvider as the card-acquiring fallback after ApiPay.** — Its init_payment.php contract, signature scheme, test mode and callback are publicly documented and it returns a pay link that works in any chat channel. ioka, TipTop Pay, Wooppay and PayBox were not examined.
- **Integrate Altegio as a Marketplace application with a system-user token, keep login/password auth only as a single-salon shortcut, and make the API base URL a per-connection setting.** — The marketplace handshake is the documented way for many salons to grant access without sharing passwords. A configurable base covers salons on the YCLIENTS brand if they turn out to be on a different host.
- **Use Altegio's online-booking endpoints (book_services, book_staff, book_dates, book_times, book_check, book_record) for the agent, and the B2B appointments/clients endpoints only for lookup, reschedule and cancel.** — The online-booking endpoints need only the partner token and return exactly what the salon exposes for online booking, including the datetime value that book_record requires. Admin endpoints bypass the salon's online-booking rules.
- **Put one global rate limiter in front of all Altegio calls and cache services and staff per location.** — The limit is 200 requests/min or 5/sec per IP, so every tenant shares the same budget from our server's address.
- **Register as a MoySklad vendor and ship a server solution; support a pasted user token only as the quick-start path.** — Since 2026-12-01 user-token and login/password requests cost 4 units (11 requests per 3 s), while a published solution keeps 45 per 3 s. A draft solution is also throttled to 11 per 3 s, so the benefit starts only after moderation.
- **For MoySklad use the new assortment endpoint (header assortmentWithoutStock, search as a separate parameter) plus the short stock reports (/report/stock/all/current and /bystore/current), and keep a local stock cache refreshed by changedSince.** — The old assortment endpoint is being retired in 2027, the full stock reports cost 5 units per call, and MoySklad recommends the short report for frequent refreshes. A cache lets the agent answer stock questions without spending rate budget per chat message.
- **Acknowledge MoySklad webhooks immediately and process them in the worker; treat them as hints and re-fetch.** — MoySklad waits only 1500 ms, retries three times with no delay and then drops the notification; payloads carry links, not data; webhooks are unavailable on the free plan.
- **Host the primary PostgreSQL in a data centre located in Kazakhstan and state that in the plan as a launch prerequisite.** — Article 12(2) of the personal data law, as amended from 2026-08-25, requires storage in a base or digital object located in Kazakhstan. This also constrains the choice of managed Postgres for production.
- **Add consent fields from the first schema: personal-data consent, cross-border-transfer consent, marketing consent (timestamp, channel, source, wording version), plus an AI-disclosure message and human hand-off.** — Articles 8, 16 and 19-1 require consent with a purpose-bound term, consent for transfers abroad, and explanation of and objection to automated processing. WhatsApp's policy requires opt-in and honouring opt-out.
- **Word the landing security section around verifiable facts and never use 'official Kaspi integration'.** — The gateway vendors themselves state they are not Kaspi partners; claiming otherwise would be false. 'Money goes directly to your Kaspi account' is accurate for every design above.

## Owner steps

1. Decide and confirm in writing that the business accepts the risk of an unofficial Kaspi automation (cashier-role gateway) for automatic invoices; otherwise only the manual Kaspi link mode will be offered.
2. Register an ИП or ТОО in Kazakhstan (if not done) and open Kaspi Pay for business on it; this is needed for a live test merchant.
3. Buy a separate SIM card for a Kaspi Pay cashier, add that number in Kaspi Pay as a staff member with the 'Кассир' role on one sales point, and never log into Kaspi Pay with it afterwards.
4. Register at apipay.kz by phone, copy the sandbox API key and webhook secret from Настройки → Подключение and hand them to the developer.
5. Fill in the ApiPay business questionnaire, connect the cashier number by SMS code, and choose a tariff after the 3-day trial (from 10 000 ₸/month).
6. Submit the ApiPay partner application to obtain X-Partner-Key (test key first, live key after approval) and ask for partner terms in writing.
7. Ask the Kaspi business manager two questions and keep the written answers: is there any contract-based API for remote invoices for our merchant category, and is using a cashier-role automation service allowed under the Kaspi Pay agreement.
8. Apply to Freedom Pay (or another acquirer) for a merchant account and test credentials (merchant id and secret key) for the card fallback.
9. Create an Altegio account with a test location, register the developer account in the Altegio Marketplace, and pass the partner token to the developer.
10. Create the Altegio application, set its system user and access rights, and later submit it for moderation; ask Altegio (api@alteg.io) in writing whether a sales-agent product with its own booking module is acceptable under the API licence clause on competing applications.
11. Create a MoySklad account on moysklad.kz (a paid plan or trial is needed for webhooks), then register as a vendor/solution developer and submit the server solution for moderation.
12. Choose and contract a hosting provider with servers physically in Kazakhstan for the production database, and get the data-centre location confirmed in the contract.
13. Have a Kazakhstan lawyer review the privacy policy, the consent texts (processing, cross-border transfer, marketing, AI disclosure) and the broadcast rules before launch.
14. Decide the wording of the customer offer: payments go to the tenant's own Kaspi account and the platform is not a party to the payment.

## Unverified

- Whether Kaspi's contract or terms explicitly forbid or allow third-party automation through the 'Кассир' role; I found no Kaspi statement either way, only the vendors' own disclaimers.
- Whether Kaspi offers a closed, contract-only API for remote invoices to selected large merchants; nothing public confirms or rules it out.
- The official Kaspi time limit for paying a remote invoice; the Kaspi guide lists the question but I could not read the answer. The 24-hour figure comes from ApiPay's docs.
- The 'Платежи на Kaspi.kz' check/pay protocol details and its commission; the request/response shape comes from a third party's public Google Doc, not from Kaspi.
- Contents of the Kaspi Smart POS integration PDF; its description comes from a search summary, I did not read the document.
- The merchant 'Kaspi Merchant API' endpoints shown by osn.kz (api.kaspi.kz/auth/token, /qr/v1/...) and the application form at kaspi.kz/webpay/partnership; no official source found.
- Exact body of ApiPay POST /invoices/{id}/refund and POST /invoices/{id}/simulate-status, and the full invoice.status_changed payload; the docs page was only partly read.
- ApiPay's numeric limits on unpaid invoices per recipient and per organisation; the docs say they exist but do not publish numbers.
- Prices and features of Qut Pay, Tole, Aitole, darPAY, AiPay and xpayment beyond what their own or a competitor's marketing pages state; none were tested.
- ioka, TipTop Pay, Wooppay and PayBox APIs were not examined; Freedom Pay's status-check and refund endpoints were not read.
- Whether Altegio and YCLIENTS accounts live on separate platforms and whether a Kazakhstan salon on the YCLIENTS brand must use api.yclients.com; the YCLIENTS developer page returned no readable content.
- Altegio's Kazakhstan legal entity and local pricing; the alteg.io regional pages I tried returned 404.
- Whether Altegio location webhooks are signed or retried; the documentation I read describes neither.
- Whether Altegio would treat our product as a competing application under its API licence.
- Whether Altegio's 200 requests/min limit is enforced strictly per source IP for marketplace applications or can be raised on request.
- Whether MoySklad's short stock reports (/report/stock/all/current and /bystore/current) also cost 5 limit units; the restrictions page names only the two full report paths.
- Where MoySklad stores data for Kazakhstan accounts and whether moysklad.kz accounts use exactly the same API host; the KZ site only links to dev.moysklad.ru.
- MoySklad pricing in tenge and which plans a Kazakhstan account needs for API and webhooks.
- The administrative fine amounts under Article 79 of the Kazakhstan Code of Administrative Offences; taken from one secondary source (uppersetup.com), not from the code itself.
- Whether keeping replicas or backups abroad alongside a primary database in Kazakhstan satisfies Article 12; no source addressed it.
- Any Kazakh statute requiring prior consent specifically for marketing messages in WhatsApp, Instagram or Telegram, and the content of the 2026 opt-out rules for advertising mailings; I found only news coverage without article numbers.
- Whether a platform that only triggers invoices paid directly to the merchant falls outside payment-organisation regulation; this is my reading, not a confirmed legal position.
