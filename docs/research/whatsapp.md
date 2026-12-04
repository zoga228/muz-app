# WhatsApp Business Platform (Cloud API) — design reference, checked 2026-12-04

Everything below was read today from Meta's live docs unless marked third-party. The docs moved to `developers.facebook.com/documentation/business-messaging/whatsapp/...`; an index of every page is at https://developers.facebook.com/documentation/business-messaging/whatsapp/llms.txt (append `.md` to any page for plain text). Pages were read through a summarising fetcher, so re-read exact JSON before coding.

## 0. What changed versus older knowledge (read first)

| Change | Design impact | Source |
|---|---|---|
| Latest Graph API is **v27.0** (released 2026-11-04); v26.0 2026-07-29; v21.0 expires 2027-01-21 | Put the version in env (`WHATSAPP_GRAPH_VERSION=v27.0`). Doc examples still mix v21/v23/v27. | https://developers.facebook.com/docs/graph-api/changelog |
| **Business-scoped user IDs (BSUID)** in all webhooks since April 2026; sending to a BSUID since July 2026. Users can adopt usernames, after which `wa_id` / `from` / `recipient_id` may be **absent**. | The contact key must be the BSUID; phone is optional. | https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids.md |
| **Since 2026-10-01 service (free-form) messages are charged**, after 1,000 free per business phone number per month. Utility templates inside the 24h window are charged again. | An AI agent's replies now cost money; meter them per number per month. | https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md |
| Kazakhstan became its own rate-card market on 2026-10-01 (previously "Other"); utility and authentication rates went up. | Cost model must use the KZ row. | same |
| **Marketing templates on Cloud API `/messages` are being sunset**: accounts created on or after 2027-04-13 cannot send them; global cut-off 2027-10-13. Replacement is the Marketing Messages API, `POST /{phone-number-id}/marketing_messages`. | Build broadcasts on `/marketing_messages` from the start. | https://developers.facebook.com/documentation/business-messaging/whatsapp/marketing-messages/overview.md |
| Account model: the WABA is being split into a "WhatsApp account" (number, profile) and a "Messaging account" (templates, billing). WABA IDs stay valid as Messaging account IDs. Phase 2 (new API version) H1 2027; phase 3 (phone-number-ID paths replaced by WhatsApp-account IDs) H1 2028. | Store `messagingAccountId` (the WABA ID) and `phoneNumberId`; leave a nullable `waAccountId` column. | https://developers.facebook.com/documentation/business-messaging/whatsapp/account-model-evolution.md |
| Embedded Signup v2/v3 deprecated 2026-10-15 (run as v4); v5 released 2026-10-20 with Business-app onboarding on by default. | Target v4 or v5. | https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/version-5.md |
| Terms are now "Meta Terms for WhatsApp Business Platform", last updated 2026-09-23; the AI Providers clause is section 4.7. | See section 6. | https://www.facebook.com/legal/Meta-Terms-for-WhatsApp-Business-Platform |
| Free entry point window is documented as "up to 7 days", not 72h. | See section 3 and the unverified list. | pricing.md |
| Meta Business Agent (Meta's own AI responder) and Conversation Routing exist. | If the owner enables another responder, our app may stop being the receiver for some threads. | https://developers.facebook.com/documentation/business-messaging/whatsapp/conversation-routing/overview.md |

## 1. Sending — `POST https://graph.facebook.com/v27.0/{PHONE_NUMBER_ID}/messages`

Headers: `Authorization: Bearer <token>`, `Content-Type: application/json`. Common body fields: `messaging_product:"whatsapp"`, `recipient_type:"individual"`, `to` (phone, E.164 with `+` recommended) **or** `recipient` (BSUID; if both are sent, `to` wins; neither gives error 100), `type`, a type-named object, optional `context:{message_id}` for a quoted reply, optional `messaging_account_id` (needed only when one number has several Messaging accounts).
Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages.md

**Response** (accepted, not delivered):
```json
{"messaging_product":"whatsapp",
 "contacts":[{"input":"+7701...","wa_id":"7701..."}],
 "messages":[{"id":"wamid.HBg...","message_status":"accepted"}]}
```
`wa_id` is returned only for phone sends, `user_id` only for BSUID sends. `message_status` appears only for templates under pacing. Treat `wamid` as an opaque string.

| Type | Payload core | Limits and gotchas | Source (under `/messages/`) |
|---|---|---|---|
| text | `text:{body, preview_url}` | body 4096 chars; only the first URL is previewed | `text-messages.md` |
| image / video / audio / document / sticker | `{id}` or `{link}`, plus `caption`, `filename` | image 5 MB (JPEG/PNG); video and audio 16 MB (MP4 H.264+AAC; OGG must be Opus mono); document 100 MB; sticker WebP 100/500 KB | `../business-phone-numbers/media.md` |
| reply buttons | `interactive:{type:"button", header?, body:{text}, footer?, action:{buttons:[{type:"reply",reply:{id,title}}]}}` | max 3 buttons; title 20 chars, unique; id 256; body 1024; footer 60 | `interactive-reply-buttons-messages.md` |
| list | `interactive:{type:"list", header?, body, footer?, action:{button, sections:[{title, rows:[{id,title,description}]}]}}` | max 10 rows in total, 10 sections; button label 20; row title 24; description 72; row id 200; body 4096; text header only (60) | `interactive-list-messages.md` |
| URL button (payment link) | `interactive:{type:"cta_url", header?, body, footer?, action:{name:"cta_url", parameters:{display_text,url}}}` | display_text 20; body 1024 | `interactive-cta-url-messages.md` |
| request phone number | `interactive:{type:"request_contact_info", body, action:{name:"request_contact_info"}}` | for username-only users; the reply arrives as a `contacts` message | BSUID page |
| reaction | `reaction:{message_id, emoji}` | only a `sent` status fires; fails (131009) if the target is older than 30 days or deleted | `reaction-messages.md` |
| template | `template:{name, language:{code}, components:[...]}` | see below; the only type allowed outside the window | `../templates/overview.md` |
| mark as read | `{messaging_product, status:"read", message_id}` returns `{"success":true}` | also marks earlier messages in a 1:1 chat as read; valid for 30 days | `mark-message-as-read.md` |
| typing indicator | the mark-as-read body plus `typing_indicator:{type:"text"}` | exists; clears on our reply or after 25 s; `message_id` must be an inbound wamid | `../typing-indicators.md` |

**Template send components.** Header media and body parameters were confirmed today:
```json
"components":[
 {"type":"header","parameters":[{"type":"image","image":{"id":"<MEDIA_ID>"}}]},
 {"type":"body","parameters":[{"type":"text","parameter_name":"first_name","text":"Aigerim"}]}
]
```
For positional templates omit `parameter_name` and keep the order. Button parameters (`{"type":"button","sub_type":"quick_reply","index":"0","parameters":[{"type":"payload","payload":"..."}]}`, and `sub_type:"url"` with `{"type":"text","text":"<suffix>"}`) come from the older Meta reference only; re-check the current page.
Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/utility-templates/utility-templates.md

**Media API.** `POST /{PHONE_NUMBER_ID}/media` (multipart: `file`, `type`, `messaging_product`) returns `{id}`. Uploaded IDs live 30 days. **Inbound media IDs live 7 days.** `GET /{MEDIA_ID}` returns `{url, mime_type, sha256, file_size}`; the URL expires in **5 minutes** and must be fetched with the Bearer header. Download to our own storage as soon as the webhook arrives.

**Rate limits**

| Limit | Value | Error |
|---|---|---|
| Throughput per number | 80 msg/s default; 1,000 after auto-upgrade; **20 for coexistence numbers** | 130429 (131057 during the upgrade) |
| Pair limit (same user) | 1 message per 6 s, bursts to 45 that borrow future quota; retry after 4^X s | 131056 |
| Management API calls | 200/h per app per Messaging account; 5,000/h once a number is registered | 4 / 80007 |

Sources: https://developers.facebook.com/documentation/business-messaging/whatsapp/throughput.md, https://developers.facebook.com/documentation/business-messaging/whatsapp/about-the-platform.md

**Error shape:** `{"error":{"message","type","code","error_data":{"messaging_product","details"},"fbtrace_id"}}`. Branch on `code`.

| Code | Meaning | Our reaction |
|---|---|---|
| 131047 | more than 24h since the user's last message | fall back to a template |
| 131026 | undeliverable (not on WhatsApp, old client) | mark contact unreachable |
| 131049 | marketing not delivered (per-user cap) | no retry for at least 24h |
| 131050 | user opted out of marketing | suppress |
| 130403 | business blocked this user | no retry |
| 131048 | sending restricted / spam-flagged | pause broadcasts |
| 131056 / 130429 | pair limit / throughput | back off |
| 132000, 132012, 132018 | template parameter mismatch | bug on our side |
| 132001 | template missing or not approved in that language | resync templates |
| 132015 / 132016 | template paused / disabled | block the send |
| 131042 | payment method problem | alert the owner |
| 131031, 368 | account restricted or disabled | disable the channel |
| 133010 | number not registered | re-onboard |
| 131030 | recipient not on the test number's allow-list | test mode only |
| 131062 | BSUID recipient not supported (authentication templates) | use phone |
| 131063 | marketing templates disabled on Cloud API | use `/marketing_messages` |
| 131064 | utility rate-limited after category misuse | review templates |
| 190 | token expired or invalid | reconnect |

Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes.md

## 2. Webhooks

**Verification (GET).** Query `hub.mode=subscribe`, `hub.verify_token`, `hub.challenge`. Compare the token with ours and reply `200` with the raw challenge as the body.
**Signature (POST).** Header `X-Hub-Signature-256: sha256=<hex>` is HMAC-SHA256 of the payload with the **app secret** as key. Compute it over the raw bytes before any JSON parse (`await req.text()` in a Next.js route handler) and compare with `timingSafeEqual`. A valid, non-self-signed TLS certificate is required; mTLS is optional.
Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint.md

**Delivery semantics**
- Any non-200 response is retried immediately, then with decreasing frequency for **up to 7 days**; retries go to all subscribed apps, so duplicates are normal.
- One POST can batch many updates (the page says up to 1000) and can be up to 3 MB. Iterate `entry[].changes[]`.
- No ordering guarantee. A message read in an open chat can arrive as `read` with no `delivered`.
- No response deadline is documented. Reply 200 after signature check and enqueue to pg-boss.
- Some webhooks are not sent while the app is in Dev mode.
- `whatsapp_business_messaging` covers `messages`; `whatsapp_business_management` covers the rest.
- Per customer account: `POST /{WABA_ID}/subscribed_apps`. A per-account or per-number callback override exists (`webhooks/override.md`).

Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview.md

**Dedupe keys.** Inbound: `messages[].id`. Statuses: `(statuses[].id, status)`. Echoes: `message_echoes[].id`. Template events: `(template_id, event, entry.time)`. Use a unique index and `ON CONFLICT DO NOTHING`. Status must only move forward (`sent` < `delivered` < `read`; `failed` is terminal).

**Fields to subscribe:** `messages`, `message_template_status_update`, `message_template_quality_update`, `template_category_update`, `account_update`, `account_alerts`, `business_capability_update`, `phone_number_quality_update`, `phone_number_name_update`, `user_preferences`, `security`; for coexistence add `history`, `smb_app_state_sync`, `smb_message_echoes`.

**Inbound text**
```json
{"object":"whatsapp_business_account","entry":[{"id":"<WABA_ID>","changes":[{"field":"messages","value":{
 "messaging_product":"whatsapp",
 "metadata":{"display_phone_number":"7727...","phone_number_id":"1065..."},
 "contacts":[{"profile":{"name":"...","username":"..."},"wa_id":"7701...","user_id":"KZ.1349..."}],
 "messages":[{"from":"7701...","from_user_id":"KZ.1349...","id":"wamid...","timestamp":"1749416383","type":"text","text":{"body":"..."}}]}}]}]}
```
`user_id` and `from_user_id` are always present. `wa_id`, `from` and `profile.username` are conditional. Phone is included only if the user has no username, or we exchanged messages with that phone within 30 days on this number, or the user is in Meta's contact book. The BSUID is scoped to the business portfolio and is regenerated when the user changes number (a `system` message carries `previous_user_id`).

| Inbound variant | Shape | Source (under `/webhooks/reference/messages/`) |
|---|---|---|
| media | `image:{id,mime_type,sha256,caption,url}` (and video/audio/document/sticker); `url` is rolling out, do not rely on it | `image.md` |
| reply-button tap | `type:"interactive"`, `interactive:{type:"button_reply",button_reply:{id,title}}`, `context:{from,id}` | `interactive.md` |
| list pick | `interactive:{type:"list_reply",list_reply:{id,title,description}}` | `interactive.md` |
| template quick-reply tap | `type:"button"`, `button:{payload,text}`, `context.id` = the template message wamid | `button.md` |
| quoted reply | `context:{from,id}` | `text.md` |
| forwarded | `context:{forwarded:true}` or `{frequently_forwarded:true}` | `text.md` |
| product enquiry | `context.referred_product:{catalog_id,product_retailer_id}` | `text.md` |
| Click-to-WhatsApp ad | `referral:{source_url,source_id,source_type:"ad",headline,body,media_type,image_url|video_url,thumbnail_url,ctwa_clid,welcome_message:{text}}`; `ctwa_clid` is absent for Status placements | `text.md` |
| unsupported | `type:"unsupported"`, `errors:[{code:131051...}]` | `unsupported.md` |
| others | `location`, `contacts`, `reaction`, `order`, `system`, `edit`, `revoke`, `group` | index |

**Statuses** (`value.statuses[]`): `{id, status, timestamp, recipient_id?, recipient_user_id?, pricing?, conversation?, errors?, biz_opaque_callback_data?}`.
- `status` is `sent`, `delivered`, `read`, `played` (voice) or `failed`.
- `pricing:{billable, pricing_model:"PMP", type, category}`. `type` seen today: `regular`, `free_customer_service` (with `subtype:"free_tier"` or `"paid_exempt"`). `category` seen: `marketing`, `marketing_lite` (MM API), `utility`, `authentication`, `service`.
- From v24.0 `conversation` is omitted except for free-entry-point messages, and `pricing` arrives on `sent` plus `delivered`/`read`.
- `failed` carries `errors:[{code,title,message,error_data:{details}}]` and no `contacts` array; correlate by `id`.

Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/status.md

**Template status** (`field:"message_template_status_update"`): `value:{event, message_template_id, message_template_name, message_template_language, reason, message_template_category, disable_info?, other_info?, rejection_info?}`.
- Events: APPROVED, REJECTED, PENDING, PAUSED, DISABLED, FLAGGED, IN_APPEAL, PENDING_DELETION, DELETED, REINSTATED, ARCHIVED, UNARCHIVED, LOCKED, LIMIT_EXCEEDED.
- Reasons: ABUSIVE_CONTENT, INCORRECT_CATEGORY, INVALID_FORMAT, NONE, PROMOTIONAL, SCAM, TAG_CONTENT_MISMATCH.

Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/message_template_status_update.md

**Other events**
- `account_update`: PARTNER_ADDED, PARTNER_APP_INSTALLED / UNINSTALLED, PARTNER_REMOVED (with `disconnection_info`), ACCOUNT_VIOLATION, ACCOUNT_RESTRICTION, DISABLED_UPDATE, ACCOUNT_DELETED, ACCOUNT_OFFBOARDED / RECONNECTED (coexistence), MM_LITE_TERMS_SIGNED, VOLUME_BASED_PRICING_TIER_UPDATE. Source: `webhooks/reference/account_update.md`.
- `user_preferences`: `{category:"marketing_messages", value:"stop"|"resume", user_id, wa_id?}`. Source: `webhooks/reference/user_preferences.md`.
- `business_capability_update`: `max_daily_conversations_per_business` with TIER_250 / 2K / 10K / 100K / UNLIMITED.

## 3. Windows, pricing, limits

**Customer service window.** A user message or call starts a 24h timer, and each new one resets it. Free-form messages are allowed only while it is open; otherwise only approved templates. In coexistence, messages sent from the Business app do not open or extend the window.

**Free entry point window.** The user messages via a Click-to-WhatsApp ad from the Android or iOS app (not desktop/web), and we reply inside the 24h window. That reply is free and opens a window that "may remain open for up to 7 days", in which marketing, utility, authentication and service messages are free.

**Per-message pricing** (per delivered message, by the recipient's country code)

| Category | Kind | Charged today? |
|---|---|---|
| Marketing | template | Always (except in a free entry point window) |
| Utility | template | Always since 2026-10-01, including inside the 24h window (it was free there from 2025-07-01 to 2026-09-30) |
| Authentication | template | Always |
| Service | free-form, inside the window only | 1,000 free per phone number per month, no rollover; the 1,001st onward is charged at the market's utility/authentication rate, with no volume tiers |
| Meta Business Agent | Meta's own AI | $2 per 1M tokens; not ours |

- Without a payment method on file, Meta stops delivering chargeable service messages.
- Tech Provider clients pay Meta directly with their own card; a Tech Provider has no credit line.
- Kazakhstan rates in USD, **third-party figures**: marketing about 0.0604, utility/authentication about 0.018 (so service after the free tier about 0.018), authentication-international about 0.16. https://partner-docs.gupshup.io/changelog/october-2026, https://www.useinvent.com/whatsapp-pricing/kazakhstan
- The official rate cards are CSV/PDF files linked from the pricing page; I could not read them. USD rates change again on 2027-01-01.

Sources: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md, https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/non-template-messages.md, https://developers.secure.facebook.com/docs/whatsapp/pricing/updates-to-pricing

**Messaging limits.** Since 2025-10-07 they are per business portfolio, shared by all its numbers. They count unique users messaged outside a window in a rolling 24h.
- Tiers: 250, then 2,000, 10,000, 100,000, unlimited.
- 250 to 2,000 needs one of: business verification; partner-led verification; or 2,000 delivered high-quality template messages to unique users in 30 days.
- After that, scaling is automatic within 6h when at least half the limit was used in the last 7 days with good quality.
- A quality drop no longer lowers the limit.
- Read it via `GET /{PHONE_NUMBER_ID}?fields=whatsapp_business_manager_messaging_limit`.
- Numbers per portfolio: 2, rising to 20 after verification or the 2K tier.

Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits.md

**Quality.** Phone number `quality_rating` is GREEN / YELLOW / RED / UNKNOWN. Template `quality_score` uses the same values. A RED template is paused for 3h, then 6h, then disabled on the third time.
Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-pausing.md

## 4. Templates

| Operation | Call | Notes |
|---|---|---|
| Create | `POST /{WABA_ID}/message_templates` with `{name, language, category, parameter_format:"NAMED"|"POSITIONAL", components}` | name matches `^[a-z0-9_]+$`, max 512 chars, unique per language |
| List | `GET /{WABA_ID}/message_templates?fields=name,language,status,category,correct_category,components,quality_score,parameter_format&limit=` | cursor paging |
| Edit | `POST /{TEMPLATE_ID}` | only APPROVED / REJECTED / PAUSED; components are replaced as a whole; approved templates 10 edits per 30 days and 1 per 24h; an approved template's category cannot change |
| Delete | `DELETE /{WABA_ID}/message_templates?name=` (all languages) or `?hsm_id=&name=` (one) | a deleted approved name cannot be reused for 30 days |

- Templates unused for 12 months are archived automatically.
- Components: HEADER (text 60 chars with one variable, or IMAGE / VIDEO / DOCUMENT / LOCATION), BODY (1024 chars, required), FOOTER (60), BUTTONS (up to 10: QUICK_REPLY up to 10, URL up to 2 with one trailing variable, PHONE_NUMBER 1, COPY_CODE 1; labels 25 chars).
- Variables: positional `{{1}}` with `example.body_text:[["..."]]`, or named `{{first_name}}` with `example.body_text_named_params:[{param_name,example}]`. Examples are mandatory when variables exist.
- Languages: Russian **`ru`**, Kazakh **`kk`**, English `en` / `en_US` / `en_GB`, Uzbek `uz`, Kyrgyz `ky_KG`. Meta does not translate; each language is a separate template with the same name.
- Categories: MARKETING, UTILITY, AUTHENTICATION. Mixed or unclear content is marketing. Abandoned-cart and re-engagement follow-ups are **marketing**. Order, payment or booking notices with no promotion are utility.
- Meta re-categorises templates (webhook `template_category_update`). Repeated misuse leads to a warning, then a utility rate limit (131064), then 7 to 30 days without utility templates.

**Store locally per (channel, name, language):** `metaTemplateId`, `category`, `correctCategory`, `status`, `rejectionReason`, `qualityScore`, `parameterFormat`, components JSON, variable list, header media handle and our source file, `lastSyncedAt`, `pausedUntil`. Keep it current from webhooks plus a nightly list sync.

Sources: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-management.md, .../templates/components.md, .../templates/supported-languages.md, .../templates/template-categorization.md

## 5. Onboarding options

| | A. Manual (business's own Meta app, pasted token) | B. Embedded Signup, API-only number | C. Coexistence (Business app + API) |
|---|---|---|---|
| Who can do it | anyone; no App Review ("direct developer") | Tech Provider or Solution Partner only | Tech Provider or Solution Partner only, via Embedded Signup |
| Number | not on WhatsApp (delete the account first); receives SMS or a call | same | the existing Business app number; app version 2.24.17 or later |
| Token | system user token (the business generates it) | business token from the code exchange | same |
| Webhook | one callback and one app secret per business app | our one app, one secret | same |
| Throughput | 80 msg/s | 80 msg/s | **20 msg/s fixed** |
| Friction | very high (developer account, app, system user, webhook config) | low (popup) | lowest (QR scan, number and history kept) |

**Coexistence**
- The owner picks "connect existing WhatsApp Business app" in Embedded Signup and scans a QR code.
- In v4: `extras:{setup:{}, featureType:"whatsapp_business_app_onboarding", sessionInfoVersion:"3"}`. In v5 it is on by default.
- Finish event: `FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING` with `waba_id`.
- Afterwards: exchange the code, `POST /{WABA_ID}/subscribed_apps`, and **do not call `/register`**.
- Within **24h**: `POST /{PHONE_NUMBER_ID}/smb_app_data` with `{messaging_product, sync_type:"smb_app_state_sync"}` (contacts) and then `sync_type:"history"`, each once.
- History arrives as `history` webhooks: 180 days of 1:1 chats, phases 0-2, `chunk_order`, `progress` 0-100. Media comes as `media_placeholder`, with real IDs only for the last 14 days. If the owner declines sharing, error 2593109 arrives.
- `smb_message_echoes` (`value.message_echoes[]` with `from`, `to`, `to_user_id`, `id`, `type`) reports messages the owner sends from the phone: text, image, video, document, edit, revoke.
- Check with `GET /{PHONE_NUMBER_ID}?fields=is_on_biz_app,platform_type`.
- Not available through the API: groups, calls, catalog, status, labels, quick replies, business profile, channels.
- After onboarding: disappearing and view-once messages and live location are off; broadcast lists become read-only; all linked devices are unlinked (re-link allowed, but not WhatsApp for Windows or WearOS).
- Messages sent from the app are free; API messages are billed normally.
- Disconnecting is done in the app (Settings > Account > Business Platform); the Deregister API does not work.
- Third-party notes (360dialog): the app account should be at least 7 days old, and the app must be opened at least every 13 days. Blue-badge accounts are not supported.
- **Kazakhstan:** no official list of supported countries exists. The changelog shows a February 2025 launch with exclusions, India added in May 2025, and Australia, Japan, Philippines, Russia, South Korea, Turkey, EEA/EU and UK added on 2025-10-23. Infobip lists only Nigeria and South Africa as unsupported. Kazakhstan was never on an exclusion list, so it is very likely supported.

Sources: https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users.md, .../webhooks/reference/history.md, .../webhooks/reference/smb_message_echoes.md, https://developers.facebook.com/documentation/business-messaging/whatsapp/changelog/, https://www.infobip.com/docs/whatsapp/manage-integration/coexistence, https://docs.360dialog.com/docs/hub/embedded-signup/whatsapp-coexistence

**Becoming a Tech Provider**
1. Meta app with the WhatsApp use case, linked to our business portfolio.
2. Business verification of our legal entity (required before App Review).
3. App Review for Advanced access to `whatsapp_business_messaging` and `whatsapp_business_management`. Each needs a written explanation and its own screen recording: one sending a message that arrives in WhatsApp, one creating a template. Average turnaround about 24h. A working prototype is enough; Embedded Signup need not be finished. Also needs app icon, privacy policy URL and category.
4. Onboarding limits: 10 new customers per rolling 7 days by default; 200 after business verification, App Review and Access Verification; more requires Meta Business Partner status.

**Embedded Signup mechanics**
- Facebook JS SDK, `FB.login(cb,{config_id, response_type:"code", override_default_response_type:true, extras})`.
- A `message` listener receives `WA_EMBEDDED_SIGNUP` events: `FINISH {phone_number_id, waba_id, business_id}`, `CANCEL {current_step}`, `ERROR {error_message, error_code}`.
- The code lives **5 minutes**. Exchange it server-side: `GET /oauth/access_token?client_id&client_secret&code` returns the business token.
- Then `POST /{WABA_ID}/subscribed_apps`, then `POST /{PHONE_NUMBER_ID}/register {messaging_product, pin}` (6 digits; 10 calls per 72h; skip for coexistence), then the customer adds a payment method in WhatsApp Manager.
- The page must be HTTPS and its domain listed in Allowed domains and Valid OAuth redirect URIs.
- Hosted Embedded Signup is a Meta-hosted link with no JS; IDs then arrive through `account_update` PARTNER_ADDED.

Sources: https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers.md, .../solution-providers/app-review.md, .../embedded-signup/overview.md, .../embedded-signup/implementation.md, .../embedded-signup/onboarding-customers-as-a-tech-provider.md, .../access-tokens.md

**Country eligibility.** Not eligible as businesses or recipients: Cuba, Iran, North Korea, Syria, Crimea, Donetsk, Luhansk. Kazakhstan is not restricted. Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/support.md

## 6. Policy: broadcasts and AI

- **Opt-in.** We may message only people who gave their number (or username) and opted in. The opt-in must say they agree to receive messages and name the business. Any channel is acceptable. Separate opt-ins per category are recommended. Sources: https://whatsappbusiness.com/policy/ (updated 2026-09-23), https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in.md
- **Automation.** Allowed inside the 24h window, but the business "must also have available prompt, clear, and direct escalation paths" (human agent, phone, email, web form).
- **Marketing delivery caps.** Per-user caps are adaptive; a capped message fails with 131049 and must not be retried for at least 24h. Opt-outs arrive via `user_preferences` and later sends fail with 131050. Marketing templates are not delivered to US +1 numbers. Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/marketing-templates/per-user-limits.md
- **Marketing Messages API.** `POST /{PHONE_NUMBER_ID}/marketing_messages`, same payload as `/messages`, marketing templates only. Optional `product_policy:"CLOUD_API_FALLBACK"|"STRICT"` and `message_activity_sharing`. The business admin must accept the terms (`account_update` MM_LITE_TERMS_SIGNED; field `marketing_messages_onboarding_status`). Status pricing category is `marketing_lite`. Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/marketing-messages/send-marketing-messages.md
- **AI Providers clause (section 4.7).** Providers of AI technologies (LLMs, generative AI platforms, general-purpose assistants, as Meta determines at its sole discretion) may not use the platform to offer those technologies when they are the **primary rather than incidental or ancillary** functionality. Carve-outs exist only where law requires (Italy, Brazil, EU/EEA, Türkiye).
- A business may engage an AI Provider as its Solution Provider, but platform data must not be used to create, train or improve AI models, except fine-tuning a model used exclusively by that business.
- Meta told TechCrunch the change "doesn't affect businesses that are using AI to serve customers on WhatsApp". https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/
- **Conclusion.** A sales/support agent scoped to one business's catalogue, booking and payments fits the permitted pattern. Risks: the agent answering open-ended general questions, and Meta's sole discretion. Mitigate with scope guardrails, a visible human handoff, and no training on WhatsApp data.

## 7. Test tooling

- Creating the app auto-creates a test WhatsApp account, test Messaging account and **test phone number**. It needs no payment method, has relaxed limits, and can send the pre-approved `hello_world` template and receive replies. Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/about-the-platform.md
- It can only exchange messages with numbers on its allow-list (**max 5**, each verified by code); others fail with 131030. Sources: https://developers.facebook.com/docs/whatsapp/cloud-api/get-started/ (via search), https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/sandbox.md
- The API Setup "temporary token" is a short-lived user token; use a system user token for real work.
- The App Dashboard webhook panel can send sample payloads, including BSUID scenarios. There is an API Playground and an official Postman collection.
- Embedded Signup can be tested before App Review by users with an admin or developer role on our app.
- Local development on Windows without Docker needs a public HTTPS tunnel, because self-signed certificates are rejected.
- npm: Meta's `whatsapp` package is `0.0.5-Alpha`, last modified February 2024. Community packages exist (`whatsapp-api-js` 6.3.0, `@great-detail/whatsapp` 9.2.0). Checked with `npm view` today.

## (a) `WhatsAppProvider` interface sketch

```ts
type WaMode = 'cloud' | 'simulator';
type Onboarding = 'manual_token' | 'embedded_signup' | 'coexistence';

interface WaChannelRef {            // loaded per tenant channel
  channelId: string;
  phoneNumberId: string;
  messagingAccountId: string;       // = WABA ID
  waAccountId?: string;             // reserved for the 2027-28 model
  accessToken: string;              // decrypted
  appSecret: string;                // ours (ES) or the tenant's (manual)
  onboarding: Onboarding;
  graphVersion: string;             // 'v27.0'
}
type WaRecipient = { phone: string; bsuid?: string } | { bsuid: string; phone?: string };

interface SendResult {
  wamid: string;
  waId?: string;
  userId?: string;
  pacing?: 'accepted' | 'held_for_quality_assessment' | 'paused';
}
type SendOpts = { replyToWamid?: string; opaqueRef?: string };

type OutboundContent =
  | { type: 'text'; body: string; previewUrl?: boolean }
  | { type: 'image'|'video'|'audio'|'document'|'sticker';
      mediaId?: string; link?: string; caption?: string; filename?: string }
  | { type: 'buttons'; body: string; header?: WaHeader; footer?: string;
      buttons: { id: string; title: string }[] }                 // max 3
  | { type: 'list'; body: string; header?: string; footer?: string; buttonLabel: string;
      sections: { title?: string; rows: { id: string; title: string; description?: string }[] }[] }
  | { type: 'cta_url'; body: string; displayText: string; url: string;
      header?: WaHeader; footer?: string }
  | { type: 'request_contact_info'; body: string }
  | { type: 'reaction'; targetWamid: string; emoji: string };    // '' removes (unverified)

interface TemplateSend {
  name: string;
  language: string;                                              // 'ru' | 'kk' | ...
  header?: { kind: 'text'; value: string }
         | { kind: 'image'|'video'|'document'; mediaId?: string; link?: string };
  body?: Record<string, string> | string[];                      // named | positional
  buttons?: { index: number; subType: 'quick_reply'|'url'|'copy_code'; value: string }[];
  viaMarketingApi?: boolean;                                     // POST /marketing_messages
}

interface WhatsAppProvider {
  readonly mode: WaMode;
  // messaging
  send(ch: WaChannelRef, to: WaRecipient, c: OutboundContent, o?: SendOpts): Promise<SendResult>;
  sendTemplate(ch: WaChannelRef, to: WaRecipient, t: TemplateSend, o?: SendOpts): Promise<SendResult>;
  markRead(ch: WaChannelRef, inboundWamid: string, o?: { typing?: boolean }): Promise<void>;
  // media
  uploadMedia(ch: WaChannelRef, f: { data: Buffer; mime: string; filename?: string }): Promise<{ mediaId: string }>;
  fetchMedia(ch: WaChannelRef, mediaId: string): Promise<{ data: Buffer; mime: string; sha256: string; size: number }>;
  // templates
  listTemplates(ch: WaChannelRef, p?: { after?: string; status?: string }): Promise<{ items: WaTemplate[]; next?: string }>;
  createTemplate(ch: WaChannelRef, d: WaTemplateDraft): Promise<{ id: string; status: WaTemplateStatus; category: WaCategory }>;
  editTemplate(ch: WaChannelRef, id: string, d: Partial<WaTemplateDraft>): Promise<void>;
  deleteTemplate(ch: WaChannelRef, q: { name: string; id?: string }): Promise<void>;
  // account and onboarding
  getPhoneNumber(ch: WaChannelRef): Promise<WaPhoneInfo>;        // quality, limit tier, throughput,
                                                                  // name_status, is_on_biz_app
  exchangeSignupCode(code: string): Promise<{ accessToken: string }>;
  subscribeApp(ch: WaChannelRef): Promise<void>;
  registerNumber(ch: WaChannelRef, pin: string): Promise<void>;  // never for coexistence
  requestCoexSync(ch: WaChannelRef, kind: 'contacts' | 'history'): Promise<{ requestId: string }>;
  // webhooks (pure functions)
  verifyChallenge(q: URLSearchParams, expectedToken: string): string | null;
  verifySignature(rawBody: Buffer, header: string | null, appSecret: string): boolean;
  parseWebhook(rawBody: Buffer): WaEvent[];
}

type WaEvent =
  | { kind: 'message'; dedupeKey: string; phoneNumberId: string; from: WaIdentity; wamid: string; ts: number;
      content: InboundContent; context?: { wamid?: string; forwarded?: boolean; product?: { catalogId: string; retailerId: string } };
      referral?: WaReferral }
  | { kind: 'status'; dedupeKey: string; wamid: string; status: 'sent'|'delivered'|'read'|'played'|'failed'; ts: number;
      recipient: Partial<WaIdentity>;
      pricing?: { billable: boolean; type: string; category: string; subtype?: string };
      error?: WaError; opaqueRef?: string }
  | { kind: 'echo'; dedupeKey: string; wamid: string; to: WaIdentity; content: InboundContent | { type: 'edit'|'revoke'; originalWamid: string } }
  | { kind: 'history_chunk'; phase: 0|1|2; chunkOrder: number; progress: number; threads: WaHistoryThread[]; declined?: boolean }
  | { kind: 'contact_sync'; action: 'add'|'edit'|'remove'; contact: { phone?: string; name?: string } }
  | { kind: 'template_status'; templateId: string; name: string; language: string; event: WaTemplateStatus; reason?: string; category?: WaCategory }
  | { kind: 'template_category'; templateId: string; previous: WaCategory; next: WaCategory }
  | { kind: 'template_quality'; templateId: string; score: 'GREEN'|'YELLOW'|'RED'|'UNKNOWN' }
  | { kind: 'account_update'; event: string; raw: unknown }
  | { kind: 'capability'; limitTier: string }
  | { kind: 'user_preference'; user: Partial<WaIdentity>; value: 'stop'|'resume' }
  | { kind: 'identity_change'; previousUserId: string; user: WaIdentity }
  | { kind: 'unknown'; field: string; raw: unknown };

interface WaIdentity { bsuid: string; phone?: string; username?: string; profileName?: string }

class WaApiError extends Error {
  code: number; details?: string; fbtraceId?: string; retryable: boolean;
  kind: 'window_closed'|'rate_limit'|'template'|'auth'|'policy'|'recipient'|'unknown';
}
```
The 24h-window check, cost metering and throttling belong in a channel-agnostic service above the provider. The provider only maps Meta error codes to `WaApiError.kind`.

## (b) Simulator behaviours

1. **Wire-level fidelity.** Return the real response shape (`messaging_product`, `contacts`, `messages[0].id` as `wamid.<base64>`). Emit real-shaped webhook JSON to our own webhook route with a valid `X-Hub-Signature-256` from a fake app secret, so the real parser and dedupe run.
2. **Verification handshake.** A "connect" action issues the GET with `hub.challenge`.
3. **24h window.** Track last inbound per (number, user) on a controllable clock. Free-form sends outside it are accepted, then fail asynchronously with 131047. A "+25h" button makes expiry testable.
4. **Templates.** `createTemplate` returns PENDING, then a scripted APPROVED or REJECTED webhook follows. Sends of non-APPROVED templates fail with 132001 / 132015 / 132016. Parameter count mismatch gives 132000; missing named parameter 132018. Scriptable PAUSED, DISABLED and category-change events.
5. **Status callbacks.** `sent`, then `delivered`, then `read` with configurable delays. Sometimes skip `delivered`, deliver out of order, and send a late `failed`. Include `pricing`: service inside the window is free with `subtype:free_tier` until the simulated 1,000 per month runs out, then `billable:true, type:regular`. Reactions get only `sent`.
6. **Duplicates and batching.** Re-send a share of webhooks; batch several changes in one POST; if our endpoint returns non-200, retry with backoff.
7. **Identity.** Three personas: phone only, phone plus BSUID, username only (no `wa_id`/`from`). Support `recipient` sends, the `request_contact_info` reply, and a number-change system event with `previous_user_id`.
8. **Inbound generator.** UI and API to inject text, each media type (with a media ID that expires and a 5-minute URL), button and list replies, template quick-reply taps, quoted replies, forwards, Click-to-WhatsApp `referral` (opens a free window), and `unsupported`.
9. **Limits.** Per-number throughput (80, or 20 in coexistence) gives 130429. Pair limit gives 131056. Messaging tier (250 unique users per 24h outside the window) gives a failure, with a tier-upgrade webhook available. Test-number allow-list gives 131030.
10. **Marketing.** Random 131049 for some users; `user_preferences` stop then 131050; `/marketing_messages` rejects non-marketing; 131063 when Cloud API marketing is disabled.
11. **Coexistence.** `smb_message_echoes` when "the owner replies from the phone" (including edit and revoke); `history` chunks out of order with `progress` and `media_placeholder`; the declined-history error 2593109; `smb_app_state_sync`; ACCOUNT_OFFBOARDED / RECONNECTED; `registerNumber` must fail.
12. **Account failures.** Token expiry (190), payment problem (131042), account restriction, PARTNER_REMOVED.
13. **Typing and read.** Record `markRead` and the typing indicator (auto-clear at 25 s) for display in the simulator chat.
14. **Determinism.** A seeded random generator and injectable clock for Vitest, plus a Playwright-drivable fake-phone page.

## (c) Owner checklists

**Platform, once (needed for Embedded Signup and coexistence)**
1. Facebook account with 2FA and a Meta business portfolio for the platform's legal entity.
2. Public website on our domain, privacy policy, terms.
3. Meta developer account; app with use case "Connect with customers through WhatsApp", linked to the portfolio.
4. Business verification (registration documents, address and phone matching, domain email or DNS check).
5. With the developer, on the test number: record two videos (send a message; create a template) and submit App Review for the two WhatsApp permissions via "Tech Provider onboarding".
6. Complete Access Verification if the dashboard asks.
7. Create the Facebook Login for Business configuration (yields `config_id`); add production and staging domains; switch the app to Live.
8. Hand over securely: App ID, App Secret, `config_id`, system user token, webhook verify token.
9. Optional: accept the Marketing Messages API terms.

**Per business, direct (API-only number)**
1. Choose a number not registered in any WhatsApp app (or delete that account first; chats are lost) that can receive SMS or a call.
2. In our dashboard click "Connect WhatsApp": log in to Facebook, pick or create the portfolio, create the WhatsApp account, set the display name, verify the number by code.
3. Add a payment method in WhatsApp Manager.
4. Verify the business with Meta, to lift the 250-per-24h limit and the 2-number cap.
5. Wait for display-name approval; fill in the business profile.
6. Approve our starter templates (ru and kk) and wait for APPROVED.
7. Confirm how customer opt-in is collected and where the human-handoff contact is.
8. Send a test message to the number.

**Per business, coexistence (keep the WhatsApp Business app)**
1. Update the WhatsApp Business app (2.24.17 or later); the number should already be in normal use; keep the phone at hand.
2. Accept the trade-offs: broadcast lists go read-only, disappearing and view-once messages are off, groups and calls stay app-only, linked devices are unlinked.
3. In our dashboard click "Connect existing WhatsApp Business app": Facebook login, then scan the QR code from the app, and choose to **share chat history**.
4. Keep the app open until our dashboard shows sync at 100% (we must start the sync within 24h).
5. Re-link WhatsApp Web/Desktop if needed.
6. Add a payment method in WhatsApp Manager.
7. Ongoing: open the app at least every two weeks; do not uninstall it or re-register the number elsewhere; disconnect only via Settings > Account > Business Platform.
8. Business verification (via us as partner, or Meta Verified), templates and opt-in as in the direct list.

**Fallback pilot without Tech Provider status (manual token; no coexistence)**
The business creates its own Meta app, adds the number in API Setup, creates a system user with `business_management`, `whatsapp_business_management` and `whatsapp_business_messaging`, generates a non-expiring token, and sets our webhook URL and verify token in App Dashboard > WhatsApp > Configuration. It then pastes the token, phone number ID, WABA ID and its app secret into our dashboard.


---

## Decisions

- **Pin the Graph API version in env (`WHATSAPP_GRAPH_VERSION=v27.0`) and write a thin typed `fetch` client instead of adopting an SDK.** — v27.0 is the current version (released 2026-11-04) and Meta ships about three versions a year. Meta's own npm package `whatsapp` is 0.0.5-Alpha, last modified February 2024. New fields (BSUID `recipient`, `messaging_account_id`, `/marketing_messages`) are easiest to track against raw HTTP, and the simulator can then mirror the same wire format.
- **Key WhatsApp contacts on the BSUID, with phone as an optional, mutable attribute.** — Since April 2026 every webhook carries `user_id` / `from_user_id`, and for users with usernames the phone fields can be absent. A phone-keyed CRM would split or lose those conversations. Store `(portfolio or channel, bsuid)` as unique, phone and username as nullable, and merge on `previous_user_id` and on a phone match.
- **Support three connection modes in the data model from day one: `embedded_signup`, `coexistence`, and `manual_token` as a pilot fallback.** — Embedded Signup and coexistence require Tech Provider status (business verification plus App Review). Coexistence is the right default for Kazakhstani small businesses that already live in the WhatsApp Business app. Manual token lets the first pilots run before review finishes, but it cannot do coexistence and is too much friction to be the main path.
- **Start the Tech Provider process immediately, in parallel with development.** — Business verification must finish before App Review, and App Review only needs a working prototype plus two screen recordings made on the test number. The default cap is 10 new customers per rolling 7 days, rising to 200 after the verifications.
- **Webhook route: read the raw body, verify HMAC-SHA256 with `timingSafeEqual`, insert into a `webhook_events` table with a unique dedupe key, enqueue a pg-boss job, and return 200 immediately. Route by app (`/api/webhooks/whatsapp/[appKey]`).** — Meta retries any non-200 for up to 7 days, re-delivers to all subscribed apps, batches updates and gives no ordering guarantee, so dedupe and forward-only status handling are mandatory. The per-app path allows one shared secret for Embedded Signup tenants and per-tenant secrets for manual-token tenants.
- **Track the 24h window, the free-entry-point window and a monthly service-message counter per phone number in our own database, in a layer above the provider. Have the agent send one consolidated reply per turn.** — Since 2026-10-01 each free-form reply beyond 1,000 per number per month is charged at the utility rate (about $0.018 for Kazakhstan, third-party figure). Multi-bubble replies multiply cost and also hit the pair limit of one message per 6 seconds to the same user. Local window state lets us choose a template before Meta returns 131047.
- **Send broadcasts through `POST /{phone-number-id}/marketing_messages` with `product_policy: CLOUD_API_FALLBACK`. Keep utility, authentication and service traffic on `/messages`.** — Marketing on Cloud API ends for accounts created on or after 2027-04-13 and for everyone on 2027-10-13. The payload is the same, so building on the new endpoint now avoids a migration. It also requires an onboarding step where the business admin accepts the Marketing Messages API terms.
- **Create templates with `parameter_format: NAMED`, in `ru` and `kk`, and mirror them locally with status, category, `correct_category` and quality synced by webhooks plus a nightly list call.** — Named parameters map cleanly to CRM fields and are order-independent at send time. Meta can re-categorise, pause or disable templates at any moment, and the broadcast UI must block non-APPROVED templates and show the real category because it drives price.
- **Classify follow-ups honestly: abandoned-cart and re-engagement messages as MARKETING; order, payment and booking notices as UTILITY with no promotional text.** — Meta re-categorises templates and escalates misuse from a warning to a utility rate limit (131064) and then 7 to 30 days with no utility templates, which would stop payment and booking notifications for that business.
- **Build AI-policy compliance into the product: restrict the agent to the business's catalogue, booking, payment and support topics; always offer human handoff; never use WhatsApp conversation data to train shared models.** — Section 4.7 of the Meta Terms bans AI as the primary functionality at Meta's sole discretion. Meta's public position is that businesses using AI to serve their customers are unaffected. The Business Messaging Policy separately requires clear escalation paths for automation, and the terms forbid training on platform data except a model used exclusively by that business.
- **In coexistence mode, treat an `smb_message_echoes` event as a human takeover: record the message in the unified inbox and pause the AI on that conversation for a configurable time. Throttle the number to 20 msg/s.** — The owner keeps replying from the phone, and without echoes the agent and the human would talk over each other. Messages sent from the app do not open or extend the 24h window, and coexistence throughput is fixed at 20 msg/s.
- **Download inbound media to our own storage inside the webhook job, and re-upload outbound template media as needed.** — Inbound media IDs expire after 7 days and media URLs after 5 minutes; uploaded media IDs expire after 30 days.
- **Call mark-as-read with the typing indicator when the agent starts working on an inbound message, and only when it will reply.** — The typing indicator exists as an extension of the mark-as-read call and clears after 25 seconds or on our reply, which covers typical model latency. Meta says to show it only if a response will follow.
- **Make the simulator a wire-level fake: it implements `WhatsAppProvider` and also POSTs real-shaped, signed webhook payloads to our own webhook route, with an injectable clock and seeded randomness.** — Most integration risk is in webhook parsing, dedupe, ordering, window expiry and template state. Exercising the real route means switching to the real provider changes only base URL and credentials. A controllable clock makes the 24h window, the 7-day retry and the monthly free tier testable in Vitest and Playwright.
- **Reserve nullable `waAccountId` and `messagingAccountId` columns and treat the WABA ID as the Messaging account ID.** — Meta's account model change keeps current IDs working now, but from H1 2028 phone-number-ID paths must use WhatsApp-account IDs. Reserving the columns now avoids a schema migration later.

## Owner steps

1. Decide which legal entity will be the platform's Tech Provider and gather its documents: registration certificate with BIN, legal address, a phone number, a website on the company domain and an email on that domain.
2. Create or choose a personal Facebook account with two-factor authentication and create a Meta business portfolio for that entity at business.facebook.com.
3. Publish a privacy policy and terms of service on the company website (App Review and Embedded Signup both need the URL).
4. Register as a Meta developer and create an app with the use case "Connect with customers through WhatsApp", linked to the business portfolio. Add the developer as an app admin.
5. Complete Meta business verification for the platform entity (it must be done before App Review).
6. Add a payment method to the platform's own WhatsApp account in WhatsApp Manager so its production number can send templates and service messages past the free tier.
7. Provide one real phone number for the platform's own production or demo WhatsApp line. It must not be registered in any WhatsApp app and must receive SMS or a call.
8. With the developer, use the test number to record two screen videos (sending a message that arrives in WhatsApp; creating a template), then submit App Review for Advanced access to whatsapp_business_messaging and whatsapp_business_management through "Tech Provider onboarding" in the App Dashboard.
9. Complete Access Verification if the dashboard requests it, so the onboarding cap rises from 10 to 200 new customers per 7 days.
10. Create the Facebook Login for Business configuration for WhatsApp Embedded Signup, add the production and staging domains to Allowed domains and Valid OAuth redirect URIs, and switch the app to Live mode.
11. Hand the developer, through a secret manager and not chat: App ID, App Secret, Embedded Signup config_id, a system user token with business_management and the two WhatsApp permissions, and the webhook verify token.
12. Accept the Marketing Messages API for WhatsApp terms for the platform's own account, and plan for each client admin to accept them before broadcasts.
13. Open the official rate card (CSV linked from Meta's pricing page) and record the current Kazakhstan rates for marketing, utility, authentication and service, so tariffs can be priced.
14. Decide the default connection mode offered to clients (coexistence versus API-only number) and approve the wording that warns clients about coexistence trade-offs: broadcast lists become read-only, disappearing messages are off, linked devices are unlinked, and the app must be opened regularly.
15. For each pilot client in API-only mode: the client supplies a number not on WhatsApp, completes "Connect WhatsApp" in our dashboard, adds a payment method in WhatsApp Manager, starts business verification, and approves display name and templates.
16. For each pilot client in coexistence mode: the client updates the WhatsApp Business app, completes "Connect existing WhatsApp Business app" by scanning the QR code, agrees to share chat history, keeps the app open until sync finishes, then adds a payment method in WhatsApp Manager.
17. Approve the opt-in wording clients will use (it must name the business and state consent to WhatsApp messages) and the human-handoff contact shown by the AI agent.
18. Have a lawyer read section 4.7 (AI Providers) of the Meta Terms for WhatsApp Business Platform and the WhatsApp Business Messaging Policy against the product positioning, and confirm the LLM vendor's terms forbid training on our API data.

## Unverified

- All Meta doc content was read through a summarising fetcher, not as raw text. Field names and numbers were mostly consistent across pages, but re-read exact JSON before coding.
- Free entry point window length: the pricing page was quoted twice as "may remain open for up to 7 days", while the task brief and a third-party source (Sinch, via search) say 72 hours. Which entry points qualify beyond Click-to-WhatsApp ads (for example a Facebook Page button) was not confirmed.
- Kazakhstan per-message rates (marketing about $0.0604, utility/authentication about $0.018, authentication-international about $0.16) come from third-party pages (Gupshup changelog, useinvent). Meta's rate-card CSV/PDF could not be read. The service rate equalling the utility rate is stated generally by Meta, not as a Kazakhstan figure.
- Coexistence availability for Kazakhstan: no official positive country list was found. The conclusion "supported" is inferred from Kazakhstan never appearing on an exclusion list and from Infobip listing only Nigeria and South Africa as unsupported; one third-party tool lists Kazakhstan as supported.
- Coexistence eligibility details (account at least 7 days old, app opened at least every 13 days, blue-badge accounts unsupported, limit on coexistence accounts per portfolio) come from 360dialog and Infobip, not Meta. Meta's page only mentions inactivity of about 14 days (primary device) and 30 days (companion).
- Whether a webhook response-time deadline exists: current WhatsApp webhook pages state none. Retry intervals and maximum attempts are not documented beyond "decreasing frequency for up to 7 days".
- The requirement to compute the signature over the raw body with escaped Unicode comes from Meta's general Graph webhooks docs and was not re-read today; the WhatsApp page only says to HMAC the payload with the app secret.
- Template send-time button components (`type: button`, `sub_type`, `index`, `payload` / `text`) were confirmed only from the older Meta reference via search, not from a current page. Whether `index` is a string or a number is unconfirmed.
- Template count limits per account (historically 250 unverified, 6,000 verified) and the template creation rate limit were not found on current pages.
- The create-template response shape was not shown on the page fetched; `{id, status, category}` is from prior knowledge.
- Removing a reaction by sending an empty emoji is not documented on the current reaction page.
- Which error code is returned when the portfolio messaging limit is exceeded was not found (131048 is documented as a spam or restriction limit).
- Whether Access Verification is still required: the changelog (2025-10-03) says it is no longer required to become a Tech Provider, but the Embedded Signup overview still lists it for raising the cap from 10 to 200 customers per 7 days.
- Lifetime of the business token from Embedded Signup is not stated in the docs (described only as avoiding re-authentication). Monitor for error 190.
- The Meta changelog page fetched ends at 2026-05-12 and may be stale; changes dated later (October 2026 pricing, v5 signup, marketing sunset, account model) were taken from the individual pages.
- Whether usernames are already live for ordinary WhatsApp users in Kazakhstan, and how often phone numbers are actually omitted today, is not stated; the docs give only the BSUID timeline.
- Whether Meta Business Agent or Conversation Routing can be enabled on a client's number in Kazakhstan, and whether it is ever on by default, was not stated. The `messaging_handovers` webhook page was not read.
- The "AI-enabled phone numbers" doc page listed in the index returned 404, so any registration or labelling requirement for AI-driven numbers is unknown.
- The page linked from section 4.7 listing countries where general-purpose AI is permitted was not opened; the list (Italy, Brazil, EU/EEA, Türkiye) is taken from the AI Providers pricing page.
- Meta's statement that business customer-service AI is unaffected is a press statement reported by TechCrunch (October 2025), not text in the terms. Section 4.7 leaves the determination to Meta's sole discretion and was read in its Russian rendering.
- That the LLM vendor's commercial API terms forbid training on our data (needed for section 4.7 compliance) was not checked in this research.
- The test-number limit of 5 allow-listed recipients comes from a search summary of Meta's Get Started page and from the Calling sandbox page; the current Get Started page fetched did not state it. Whether templates created on the test account carry over to production is unverified.
- Whether Hosted Embedded Signup supports coexistence is not stated.
- Whether coexistence numbers can use the Marketing Messages API is unconfirmed; the onboarding page only says the number must be registered on Cloud API, and 360dialog says marketing messages must not be enabled on the app number before onboarding.
- How Meta tells Kazakhstan from Russia for pricing when both use country code +7 (the docs list code 7 for both) was not explained.
- The claim that one webhook POST can batch up to 1000 updates comes from a single summarised fetch of the endpoint page.
