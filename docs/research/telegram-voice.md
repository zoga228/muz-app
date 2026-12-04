# Telegram Bot API + Voice provider research (verified 2026-12-04)

Method: live official docs via WebFetch plus `npm view`. Page text was read through a summarising fetcher, so re-read the exact wording of any clause you build a contract on. No files were touched and nothing was installed.

## Package versions (npm registry, 2026-12-04)

| Package | Version | Note |
|---|---|---|
| grammy | 1.48.0 | README badge says Bot API 10.5 |
| @grammyjs/types | 5.2.0 | |
| @grammyjs/auto-retry / runner | 2.0.2 / 2.0.3 | |
| telegraf | 4.16.3 | |
| @elevenlabs/react / client | 1.25.1 / 1.39.1 | react re-exports client |
| @elevenlabs/elevenlabs-js | 2.81.0 | server SDK |
| @elevenlabs/cli | 1.16.1 | installs ElevenLabs UI components |
| twilio | 6.4.0 | |
| @vapi-ai/server-sdk / web | 3.0.0 / 3.1.1 | |
| retell-sdk | 6.2.26 | |
| @livekit/agents / livekit-server-sdk | 1.11.1 / 2.20.1 | |
| pg-boss / @anthropic-ai/sdk | 12.41.0 / 1.17.0 | |

---

# TOPIC A: Telegram Bot API

Current version: **Bot API 10.5, released 2026-11-22** (https://core.telegram.org/bots/api). `getMe` now returns `BotFullInfo`.

## A1. Token validation, webhook, idempotency

| Item | Fact | Source |
|---|---|---|
| `getMe` | Returns `BotFullInfo`: `id`, `is_bot`, `first_name`, `username`, `active_usernames`, `can_join_groups`, `can_read_all_group_messages`, `supports_inline_queries`, `can_connect_to_business`, `has_main_web_app`, and more. Use it to validate the token and store `id` and `username`. | core.telegram.org/bots/api |
| `setWebhook.url` | HTTPS URL; an empty string removes the webhook. | same |
| `secret_token` | 1-256 chars, only `A-Z a-z 0-9 _ -`. Sent in header `X-Telegram-Bot-Api-Secret-Token` on every request. | same |
| `allowed_updates` | Empty list means all types except `chat_member`, `message_reaction`, `message_reaction_count`. "If not specified, the previous setting will be used", so always pass it explicitly. Does not affect updates created before the call. | same |
| `max_connections` | 1-100, default 40. | same |
| `drop_pending_updates` | Drops the queued backlog. | same |
| `ip_address`, `certificate` | Optional; certificate only for self-signed. | same |
| Ports | 443, 80, 88, 8443. | same |
| TLS and network | TLS 1.2+. **IPv4 only, IPv6 not supported for webhooks.** Certificate CN must match the domain. Source subnets `149.154.160.0/20` and `91.108.4.0/22` (may change). | https://core.telegram.org/bots/webhooks |
| Retries | A non-2XY response makes Telegram repeat the request and give up after a limited number of attempts. Count and spacing are not published. | bots/api |
| `getWebhookInfo` | `url` (empty when polling), `pending_update_count`, `last_error_date`, `last_error_message`, `last_synchronization_error_date`, `max_connections`, `allowed_updates`, `ip_address`, `has_custom_certificate`. | same |
| `deleteWebhook` | Takes `drop_pending_updates`. Needed before `getUpdates`. | same |
| Update retention | Updates are kept at most 24 hours. | same |
| `update_id` | Sequential. Use it to ignore repeated updates or restore order. **After a week with no updates the next id is random**, so treat it as a uniqueness key only. | same |
| Reply-in-webhook | You can return a method call in the webhook response, but you never learn whether it succeeded. Do not use it. | same |

Design:
- **Webhook URL**: `POST {APP_PUBLIC_URL}/api/webhooks/telegram/{channelId}`. Never put the token in the path. Use a per-channel random `secret_token` and compare it in constant time. Use the Node runtime.
- **Ingestion**: insert the raw update with `UNIQUE(channel_id, update_id)` and `ON CONFLICT DO NOTHING`, enqueue a pg-boss job in the same transaction, return 200 at once. All Claude work happens in the worker.
- **Second dedupe key**: `(chat_id, message_id)` for messages, because of the random-reset rule.
- **Token storage**: encrypt the token. Put a unique index on bot id (the part before `:`), so one bot cannot be attached to two workspaces.
- **Health job**: call `getWebhookInfo`; alert when `url` differs from expected or `last_error_date` is recent.
- **Disconnect**: call `deleteWebhook`.

## A2. Local development

- `getUpdates` and webhooks are mutually exclusive: "This method will not work if an outgoing webhook is set up" (bots/api).
- `getUpdates` params: `offset` (highest received + 1; an update is confirmed once you call with a higher offset), `limit` 1-100 (default 100), `timeout` (0 is short polling, for testing only), `allowed_updates`.
- grammY recommends long polling for local development (https://grammy.dev/guide/deployment-types).

| Tunnel | Facts | Source |
|---|---|---|
| cloudflared quick tunnel | `cloudflared tunnel --url http://localhost:3000`. No account. Random `trycloudflare.com` hostname that changes on every start. 200 in-flight requests. **No SSE support.** No uptime guarantee. | https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/ |
| ngrok free | One stable dev domain `*.ngrok-free.app`. 3 endpoints. 20,000 HTTP requests and 1 GB per month. Interstitial only for browser GETs, so webhooks are unaffected. | https://ngrok.com/docs/pricing-limits/free-plan-limits |

Recommended mode switch: `TELEGRAM_UPDATES_MODE=auto|polling|webhook`, default `auto`.
- `auto` means webhook when `APP_PUBLIC_URL` is an https URL, otherwise polling.
- **Polling** (worker process): call `deleteWebhook` without dropping updates, then loop `getUpdates(timeout=30, limit=100, allowed_updates=[...])`. Write updates and jobs in one transaction, then persist the offset. Hold one poller per bot with `pg_try_advisory_lock(bot_id)`.
- **Webhook**: call `setWebhook` on connect and whenever `APP_PUBLIC_URL` changes.
- Both paths feed the same `telegram.update` job, so handlers are identical.
- Make `TELEGRAM_API_BASE` configurable. Tests can point at a fake server, and the Telegram test environment uses `https://api.telegram.org/bot<token>/test/METHOD` (https://core.telegram.org/bots/features).

## A3. Updates and messages to handle

`allowed_updates` to request: `message`, `edited_message`, `callback_query`, `my_chat_member`, `business_connection`, `business_message`, `edited_business_message`, `deleted_business_messages`.

| Type | Details |
|---|---|
| Text | `message.text`, `entities`. `/start <payload>` carries the deep-link payload. |
| Contact share | Reply keyboard with `KeyboardButton.request_contact=true` (private chats only). `Message.contact` has `phone_number`, `first_name`, `last_name`, `user_id`, `vcard`. **Trust the phone only when `contact.user_id === message.from.id`**; otherwise it is someone else's forwarded card. Normalise to E.164 and use it as the cross-channel merge key. |
| Photo / voice / document | `photo` is an array of `PhotoSize`; take the largest. `voice` has `file_id`, `duration`, `mime_type`, `file_size`. `document` has `file_name`, `mime_type`. |
| File download | `getFile` gives `file_path`; fetch `https://api.telegram.org/file/bot<token>/<file_path>`. Link valid at least 1 hour. **Download limit 20 MB.** May not preserve the original name or MIME type. |
| File upload | Multipart: 10 MB photos, 50 MB other. By URL: 5 MB photos, 20 MB other. By `file_id`: no limit. Caption 0-1024 chars. |
| `callback_query` | `id`, `from`, `message`, `data`. Always call `answerCallbackQuery` (text 0-200 chars) or the client keeps a spinner. |
| `my_chat_member` | In private chats it arrives only when the user blocks or unblocks the bot. `new_chat_member.status` is `kicked` when blocked, `member` when unblocked. On block, mark the contact unreachable and cancel follow-ups and broadcasts. |

**sendMessage**: `text` is 1-4096 chars after entity parsing; split longer replies. Other params: `parse_mode`, `entities`, `link_preview_options`, `reply_parameters`, `reply_markup`, `business_connection_id`, `allow_paid_broadcast`, `protect_content`, `disable_notification`.

**parse_mode pitfalls** (bots/api, Formatting options):
- MarkdownV2 requires escaping `_ * [ ] ( ) ~ > # + - = | { } . !` outside entities. Inside `pre`/`code` escape backtick and backslash. Inside link `(...)` escape `)` and backslash. LLM output breaks this constantly and the call fails with 400.
- HTML supports `b/strong, i/em, u/ins, s/strike/del, span.tg-spoiler, a href, code, pre, blockquote, tg-emoji`. Only `<`, `>`, `&` need escaping. Named entities supported: `&lt; &gt; &amp; &quot;` only.
- Recommendation: `parse_mode=HTML`, a small renderer from the model's Markdown to the allowed tags, and a plain-text resend on a 400 parse error.

**Inline keyboards**:
- `callback_data` is 1-64 bytes. Store a short opaque id and keep the payload in the database.
- Exactly one action field per button: `url`, `callback_data`, `web_app`, `copy_text` (1-256 chars, good for an invoice number), `pay`, and others.
- New optional fields: `style` (`danger`, `success`, `primary`) and `icon_custom_emoji_id`.

**Typing**: `sendChatAction(action="typing")` lasts 5 seconds or less. Re-send about every 4 seconds while generating. It accepts `business_connection_id`. A newer `sendMessageDraft` streams a partial message as a 30-second ephemeral preview.

**Rate limits**:

| Scope | Limit | Source |
|---|---|---|
| One chat | Avoid more than 1 message per second | https://core.telegram.org/bots/faq |
| Group | 20 messages per minute | same |
| Bulk | About 30 messages per second per bot | same |
| Paid broadcasts | Up to 1000 per second with `allow_paid_broadcast=true`, 0.1 Stars per message above the free 30 per second, charged only for delivered messages | bots/api, FAQ |
| Paid broadcast threshold | API reference: 10,000 Stars balance. FAQ: 100,000 Stars and 100,000 MAU. The two pages disagree. | both |

- A 429 carries `parameters.retry_after` in seconds (`ResponseParameters`).
- grammY guidance: limits are unspecified and dynamic, never ignore a 429, do not add artificial delays, keep broadcast concurrency to about 3 (https://grammy.dev/advanced/flood).
- Implementation: every outbound message is a pg-boss job. On 429, reschedule with `startAfter = retry_after + jitter` and pause that bot's send queue. Limits are per bot token, so they are per workspace.

## A4. First contact, deep links, Business connections

- "Bots can't start conversations with users. A user must either add them to a group or send them a message first." (https://core.telegram.org/bots)
- Deep link: `https://t.me/<bot_username>?start=<payload>`. Payload uses `A-Z a-z 0-9 _ -`, up to 64 chars, base64url recommended. The bot receives `/start <payload>` (https://core.telegram.org/bots/features).
  - **Owner linking**: `start=own_<token>`, where the token is random (at least 128 bits), stored hashed, expires in 15 minutes, single use. It binds `chat_id` to a workspace member.
  - **Customer attribution**: `start=c_<shortCode>` resolved against a campaign or source table. Never encode guessable ids.

**Connected business bots** (the features page now calls it "Secretary Mode"; the API still uses `business_*`):

| Aspect | Fact | Source |
|---|---|---|
| Enable | Turn on business mode in @BotFather; `getMe.can_connect_to_business` becomes true. Without it: `BOT_BUSINESS_MISSING` / `BUSINESS_CONNECTION_NOT_ALLOWED`. | https://core.telegram.org/api/bots/connected-business-bots |
| Premium | "Connecting a business bot does not require" Premium. Other Telegram Business features are Premium. | same; https://core.telegram.org/api/business |
| Limit | "Currently just one business bot may be connected to a user account." | same |
| Chat scope | Owner picks existing chats, new chats, contacts, non-contacts, plus include and exclude lists. Owner can pause or permanently disable the bot per chat. | same |
| Updates | `business_connection` (`id`, `user`, `user_chat_id`, `date`, `rights`, `is_enabled`), `business_message`, `edited_business_message`, `deleted_business_messages`. | bots/api |
| Sending | Pass `business_connection_id` to `sendMessage`, `sendChatAction` and similar. | bots/api |
| 24-hour rule | `can_reply` allows sending and editing only in private chats that had incoming messages in the last 24 hours. No cold outreach, and no follow-up after 24 hours of silence. | bots/api |
| Other rights | `can_read_messages`, `can_delete_sent_messages`, `can_delete_all_messages`, profile, gifts and stories rights. Request only reply and read. | bots/api |
| Message flags | `business_connection_id`; `sender_business_bot` on our own outgoing messages (ignore these); `is_from_offline` for away or greeting messages. ForceReply is not supported. | bots/api |
| ToS 5.4 | Use business message data only to provide the service. Do not share it with third parties, **including third-party APIs**, without user authorisation. Disclose retention. Do not conceal bot activity from the owner. | https://telegram.org/tos/bot-developers |

Design consequences:
- A message from the owner in a business chat means a human took over; pause the AI for that chat.
- Sending text to the Claude API needs explicit owner consent in the connect flow, because of ToS 5.4.
- Ship behind a `TELEGRAM_BUSINESS_ENABLED` flag as phase 2.

## A5. Broadcast rules and consent

- ToS 5.2(b): "Your TPA must not harass or spam users with unsolicited messages".
- ToS 6.2.5: free broadcasting is for "users who have granted permission to contact them".
- ToS section 4: an accessible privacy policy is required; delete user data on request; encrypt user data at rest.
- Implementation:
  - Audience is only contacts who pressed Start and are not blocked.
  - Keep a separate `marketing_opt_in` flag per contact with timestamp and source. Service messages do not need it.
  - Every broadcast carries an "Unsubscribe" inline button, and `/stop` works.
  - Throttle to at most 25 per second per bot.
  - Treat a 403 on send as blocked and remove the contact from the audience.
  - Business-connection chats are never broadcast targets.

## A6. Owner notifications

Recommendation: use the **same bot the owner connected**.
- Settings shows "Connect my Telegram for notifications" with a deep link and QR code.
- The resulting chat is stored as a staff chat. Its messages go to a staff command handler (`/digest`, `/pause`, `/test`), never to the sales agent.
- Several staff members can link, each with their own token.
- Handoff alerts carry a `url` button into the inbox and a callback button "Take over".
- The daily digest is a pg-boss cron job per workspace timezone.
- Gotcha: the owner cannot test as a customer from a linked account. Provide `/test` to toggle customer mode, or tell them to use a second account.
- Optional later: a platform-wide bot (`PLATFORM_TELEGRAM_BOT_TOKEN`) for workspaces with no Telegram channel.

---

# TOPIC B: Voice

## B1. Platform comparison

| Option | Claude and our tools as the brain | Telephony | Russian / Kazakh | Price | Source |
|---|---|---|---|---|---|
| **ElevenLabs Agents (ElevenAgents)** | Native Claude models are listed (Opus 5.5, Sonnet 5.5, Haiku 4.5 and others). Custom LLM is an OpenAI-compatible `/v1/chat/completions` or `/v1/responses` endpoint returning SSE; must support function calling for system tools. | Native Twilio import, or SIP trunk. | New agents default to Eleven v4 Turbo; its language list includes Kazakh and Russian. Scribe STT: Russian in the 5% WER or better tier, Kazakh in the 5-10% tier. | Plans with included minutes (Pro $99 for 1,238 min, 20 concurrent), $0.08 per extra minute, LLM billed separately, carrier billed by the carrier. | https://elevenlabs.io/docs/agents-platform/customization/llm ; .../llm/custom-llm ; https://elevenlabs.io/pricing/agents ; https://elevenlabs.io/docs/overview/models ; https://elevenlabs.io/docs/overview/capabilities/speech-to-text |
| Vapi | Custom LLM via public https `/chat/completions`. | Own SIP, bring-your-own SIP trunk (Zadarma guide exists), Twilio, Telnyx. | Not verified for Kazakh. | $0.05/min hosting plus pass-through STT, LLM, TTS; 4 concurrent on the free tier. | https://vapi.ai/pricing ; https://docs.vapi.ai/customization/custom-llm/using-your-server ; https://docs.vapi.ai/advanced/sip/zadarma |
| Retell | Custom LLM over WebSocket (`response_required`, `update_only`, ...). Chat and simulation tests do not work with it. | Custom telephony at no charge. | ru-RU on all providers. kk-KZ voice via ElevenLabs, OpenAI, Fish; ASR via Azure, Soniox. | $0.055/min voice infra plus LLM and TTS; 20 concurrent included. | https://www.retellai.com/pricing ; https://docs.retellai.com/integrate-llm/overview ; https://docs.retellai.com/build/language-support.md |
| LiveKit Agents | Full control; our code is the agent (Apache 2.0, Python and Node.js). | LiveKit SIP trunks; tested with Twilio, Telnyx, Plivo, Wavix, DIDWW, didlogic and others. **No SIP REGISTER.** Own numbers are US only. | Depends on the STT and TTS plugins chosen. | Not captured. | https://docs.livekit.io/agents/ ; https://docs.livekit.io/telephony/ |
| Twilio ConversationRelay | Good fit: Twilio does STT and TTS, our WebSocket server exchanges text. | Twilio only. | ru-RU in the default table (ElevenLabs TTS, Deepgram STT). **kk-KZ is not listed.** | $0.07/min plus voice minutes. Media Streams (raw audio) $0.0044/min. | https://www.twilio.com/docs/voice/conversationrelay ; .../voice-configuration ; https://www.twilio.com/en-us/voice/pricing/us |
| OpenAI Realtime | No. The brain would be OpenAI (`gpt-realtime-2.1`). Comparison only. | WebRTC and WebSocket. | n/a | n/a | https://developers.openai.com/api/docs/guides/realtime |

## B2. ElevenLabs details needed for the real adapter

| Item | Fact | Source |
|---|---|---|
| Outbound via SIP | `POST https://api.elevenlabs.io/v1/convai/sip-trunk/outbound-call`. Body: `agent_id`, `agent_phone_number_id`, `to_number`, optional `conversation_initiation_client_data`, `telephony_call_config`. Returns `success`, `message`, `conversation_id`, `sip_call_id`. | https://elevenlabs.io/docs/api-reference/sip-trunk/outbound-call |
| Outbound via Twilio | `POST /v1/convai/twilio/outbound-call`. Same body plus `call_recording_enabled`; `telephony_call_config.ringing_timeout_secs` defaults to 60. Returns `callSid`. | https://elevenlabs.io/docs/api-reference/twilio/outbound-call |
| SIP endpoint | `sip.rtc.elevenlabs.io`. TCP 5060, TLS 5061 (TLS 1.2+). UDP only via `sip-static.rtc.elevenlabs.io`. Inbound URI form: `sip:+E164@sip.rtc.elevenlabs.io:5060`. | https://elevenlabs.io/docs/agents-platform/phone-numbers/sip-trunking |
| SIP auth and media | Digest auth recommended, or IP allow-list (static IPs are an Enterprise feature). SRTP disabled, allowed or required. Codecs G.722, PCMU, PCMA (reference also lists G729, AMR). | same; https://elevenlabs.io/docs/eleven-agents/phone-numbers/sip-reference/llms.txt |
| **No REGISTER** | "REGISTER: Not supported (`403 Registration not allowed`)". | SIP reference above |
| DTMF, transfer, headers | DTMF via RFC 4733 RTP events only. Transfer via SIP REFER. `X-Foo-Bar` headers become dynamic variables `sip_foo_bar`. | same |
| Inbound personalisation | Webhook receives `caller_id`, `agent_id`, `called_number`, `call_sid`, `conversation_id`. Must return `type: "conversation_initiation_client_data"` with all `dynamic_variables` and optional `conversation_config_override` (prompt, first message, language, voice). Documented for Twilio. | https://elevenlabs.io/docs/agents-platform/customization/personalization/twilio-personalization |
| Post-call webhooks | `post_call_transcription`: `data.conversation_id`, `status`, `transcript[]` (`role`, `message`, `tool_calls`, `time_in_call_secs`), `metadata.call_duration_secs`, `start_time_unix_secs`, `cost`, `termination_reason`, `analysis.transcript_summary`, `call_successful`. `post_call_audio`: base64 MP3 in `full_audio`, **not a URL**. `call_initiation_failure`: busy, no-answer, unknown. | https://elevenlabs.io/docs/agents-platform/workflows/post-call-webhooks |
| Webhook security | Header `ElevenLabs-Signature`; verify with the SDK `constructEvent`. Must return 200. Auto-disabled after 10 consecutive failures with no success in 7 days. Dedupe by `conversation_id`. | same |
| Reconciliation | `GET /v1/convai/conversations/{conversation_id}`. `status`: initiated, in-progress, processing, done, failed. `metadata.phone_call.direction`, `call_result` (answered, voicemail, busy, no_answer, failed), `has_audio`. | https://elevenlabs.io/docs/api-reference/conversations/get |
| Browser calls | `useConversation` / `ConversationProvider`. Server mints `GET /v1/convai/conversation/token?agent_id=` (WebRTC) or `/get-signed-url` (WebSocket). `textOnly`, `clientTools`, `overrides`, `sendUserMessage`, `getInputVolume`, `getOutputVolume`. | https://elevenlabs.io/docs/agents-platform/libraries/react |
| Language behaviour | "Language selection is fixed for the duration of the call" unless the language-detection tool is used. Test Russian and Kazakh code-switching. | https://elevenlabs.io/docs/agents-platform/customization/language |
| Custom LLM extras | Buffer words: send a first chunk ending in `"... "` when the model is slow. A custom LLM cannot be combined with a Realtime model. | custom-llm page |

## B3. Kazakhstan telephony

| Provider | Finding | Source |
|---|---|---|
| Twilio | Kazakhstan is absent from the phone-number regulatory guidelines list, and the KZ pricing page lists no KZ numbers. Outbound to KZ: about $0.31/min landline, $0.50/min mobile. SMS guideline says two-way SMS is not supported. Not viable as the KZ carrier. | https://www.twilio.com/en-us/guidelines/regulatory ; https://www.twilio.com/en-us/voice/pricing/kz |
| Telnyx | KZ mobile and national numbers added May 2025 (search result). Requirements: name, contact phone, Telnyx letter of intent, a worldwide address with proof dated within 3 months. A "from $75/month" price appeared only in a search snippet. | https://support.telnyx.com/en/articles/14306123-kazakhstan-did-requirements |
| **Zadarma** | KZ city numbers in 17 cities (Almaty 727, Astana 7172, Shymkent 7252 and others). Connection 0 ₸; Almaty about 3,300 ₸/month, Astana 3,600 ₸/month. 2-3 lines per number; incoming free. No mobile numbers. Documents: company registration certificate, passport or ID, selfie with passport, address in the country, top-up by bank transfer from the company account. | https://zadarma.com/en/tariffs/numbers/kazakhstan/ |
| Zadarma with ElevenLabs | Official guide. Outbound: address `pbx.zadarma.com`, TCP, media encryption disabled, username and password of a PBX extension. Inbound: forward the extension to "External server (SIP URI)" `+<number>@sip.rtc.elevenlabs.io:5060;transport=tcp`. | https://zadarma.com/en/support/instructions/elevenlabs/ |
| Local operators | Named in a market overview: Kcell (own platform; "pure" SIP-trunk terms must be confirmed), Altel Business, KTS/Kaztekhnosvyaz (SIP trunk, 8-800), SmartNet, VoIP.kz, Orbicom, KazNetCom, WorldLine (SIP-TLS, SRTP). No official trunk terms found for Kazakhtelecom or Beeline Business KZ. | https://oki-toki.net/blog/sip-telefoniya-gde-kupit-sip-nomer-v-kazahstane |
| Binotel, Sipuni, Mango | Virtual PBX products. Binotel is described as not being an operator. Mango announced KZ 8-800 numbers in 2022. Trunk bridging not verified. | https://www.comnews.ru/content/221922/2022-08-29/2022-w35/nomer-prefiksom-800-kazakhstana-dostupen-klientam-mango-office |

Gotchas:
- **Registration.** ElevenLabs and LiveKit both reject SIP REGISTER. The operator must offer a static-IP or digest-on-INVITE trunk, or SIP-URI forwarding. Otherwise a small SBC (Asterisk or Kamailio on a VPS) has to sit in between.
- **Anti-fraud.** KZ operators block spoofed +7 caller IDs arriving over international traffic (https://kapital.kz/tehnology/127631/zvonki-s-podmennymi-nomerami-postupayut-tol-ko-iz-drugikh-stran-mintsifry.html). Outbound calls must leave through the trunk of the operator that issued the KZ number.
- **Data localisation.** The KZ personal data law, Article 12, requires databases with personal data to be located in Kazakhstan, per law-firm commentary (https://chambers.com/articles/problem-issues-of-personal-data-localization-in-kazakhstan). ElevenLabs residency regions are US, EU, India and Singapore. Recordings and transcripts need legal review.

## B4. Kazakh STT and TTS

| Engine | Kazakh support | Source |
|---|---|---|
| ElevenLabs TTS | Kazakh (kk) listed for Eleven v3, v3 Conversational, v4, v4 Turbo. **Not** in Flash v2.5 or Multilingual v2. | https://elevenlabs.io/docs/overview/models |
| ElevenLabs Scribe | Kazakh in the 5-10% WER tier, Russian in the 5% or better tier (figures for Scribe v2). Scribe v3 Live is the current realtime model. | https://elevenlabs.io/docs/overview/capabilities/speech-to-text |
| Yandex SpeechKit | STT `kk-KZ`, `ru-RU`, and `auto` per-sentence language detection (API v3 only). TTS Kazakh voices `amira`, `madi` (v1, v3), `saule`, `zhanar` (v3). Docs moved to aistudio.yandex.ru. | https://aistudio.yandex.ru/docs/en/speechkit/stt/models ; https://aistudio.yandex.ru/docs/en/speechkit/tts/voices |
| Google Cloud STT | `kk-KZ` on `chirp_2` (asia-southeast1, europe-west4) and `chirp_3` (eu). | https://docs.cloud.google.com/speech-to-text/docs/speech-to-text-supported-languages |
| ISSAI (Nazarbayev University) | MangiSoz 2.0: ASR, TTS and speech translation for Kazakh, Russian, English, Turkish, Chinese (July 2025). A 2025 MDPI study found Soyle the best Kazakh STT on domain data and KazakhTTS2 the most natural TTS. No public API found; would mean self-hosting on GPU. | https://nu.edu.kz/news-en/issai-unveils-kazakhstans-next-generation-of-ai-technologies/ ; https://www.mdpi.com/2078-2489/16/10/879 |

## B5. VoiceProvider sketch

```ts
export type VoiceProviderId = 'mock' | 'elevenlabs' | 'vapi' | 'retell' | 'livekit' | 'twilio-cr';
export type CallDirection = 'inbound' | 'outbound';
export type CallEndReason =
  | 'completed' | 'busy' | 'no_answer' | 'voicemail' | 'failed' | 'canceled' | 'transferred';

export interface CallContext {
  callId: string;            // our UUID, created BEFORE dialing
  workspaceId: string;
  contactId: string;
  conversationId: string;    // inbox thread the call belongs to
  language: 'ru' | 'kk' | 'auto';
  purpose?: string;          // "confirm booking", injected into the prompt
  historyDigest?: string;    // summary of the chat so far
  dynamicVariables?: Record<string, string | number | boolean>;
}

export interface StartOutboundCallInput extends CallContext {
  to: string;                // E.164
  fromNumberId: string;      // provider phone-number id of the workspace
  ringTimeoutSec?: number;
  record?: boolean;
  idempotencyKey: string;    // = callId
}
export interface StartOutboundCallResult { providerCallId: string; status: 'queued' | 'ringing'; raw?: unknown }

export interface WebhookRequest { headers: Record<string, string>; rawBody: string; query: Record<string, string> }

export interface InboundResult {            // answer to the provider's call-initiation webhook
  accept: boolean;
  context?: CallContext;                    // resolved from called number and caller id
  response: { status: number; headers?: Record<string, string>; body: string };
}

export interface TranscriptTurn { seq: number; role: 'user' | 'agent'; text: string; atSec: number; isFinal: boolean }

export type VoiceEvent =
  | { type: 'ringing';    callId: string; providerCallId: string; at: Date }
  | { type: 'answered';   callId: string; providerCallId: string; at: Date }
  | { type: 'transcript'; callId: string; providerCallId: string; turn: TranscriptTurn }
  | { type: 'ended';      callId: string; providerCallId: string; finished: CallFinished };

export interface CallFinished {
  callId: string; providerCallId: string; direction: CallDirection;
  from: string; to: string;
  startedAt: Date; answeredAt?: Date; endedAt: Date;
  durationSec: number;                       // billing source of truth, FROM THE PROVIDER
  durationSource: 'provider' | 'local-fallback';
  endReason: CallEndReason;
  recordingUrl: string | null;               // our storage URL after ingest
  transcript: TranscriptTurn[];
  summary?: string;
  outcome?: 'success' | 'failure' | 'unknown';
  providerCostUsd?: number;
  raw: unknown;
}

export interface VoiceProvider {
  readonly id: VoiceProviderId;
  readonly capabilities: {
    outbound: boolean; inbound: boolean; webCall: boolean;
    liveTranscript: boolean; recording: boolean; transferToHuman: boolean;
    languages: Array<'ru' | 'kk'>;
  };
  startOutboundCall(input: StartOutboundCallInput): Promise<StartOutboundCallResult>;
  handleInbound(req: WebhookRequest): Promise<InboundResult>;
  parseWebhook(req: WebhookRequest): Promise<VoiceEvent[]>;      // verifies signature, normalises
  createWebSession?(ctx: CallContext): Promise<{ kind: 'mock' | 'elevenlabs'; token?: string; signedUrl?: string }>;
  hangup(providerCallId: string): Promise<void>;
  getCall(providerCallId: string): Promise<CallFinished | null>;  // reconciliation poll
}
```

Mapping to ElevenLabs:
- `startOutboundCall` calls the SIP-trunk outbound endpoint; `providerCallId` is `conversation_id`; context travels in `conversation_initiation_client_data.dynamic_variables` (including our `call_id`).
- `handleInbound` answers the conversation-initiation webhook.
- `parseWebhook` handles `post_call_transcription` (emits `ended` with `durationSec = metadata.call_duration_secs`, `summary = analysis.transcript_summary`), `post_call_audio` (decode the MP3, store it, set `recordingUrl`), and `call_initiation_failure` (emits `ended` with busy or no_answer).
- `getCall` is the GET conversation endpoint.
- Live `transcript` events come from our own custom-LLM endpoint, which sees each user turn and produces each agent turn.
- The other vendors fit the same five operations: Vapi and Retell have call-create APIs and end-of-call webhooks; LiveKit uses `CreateSIPParticipant` plus our own agent worker; Twilio ConversationRelay uses TwiML plus WebSocket text messages.

Env: `VOICE_PROVIDER=mock|elevenlabs`, `VOICE_TELEPHONY=none|sip|twilio`, `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID`, `ELEVENLABS_WEBHOOK_SECRET`, `VOICE_CUSTOM_LLM_SECRET`.

## B6. Chat to call and back

1. **Trigger.** The agent's tool `request_call`, or an operator button. Preconditions: E.164 phone known, call consent recorded, within working hours, feature flag on.
2. **Create.** Insert a `call` row (`queued`, linked to the conversation), post a "call scheduled" card in the thread, enqueue pg-boss `voice.outbound.start` with `singletonKey = callId`.
3. **Dial.** The worker calls `startOutboundCall` and stores `providerCallId`.
4. **Live.** Events go to the `voice.event` queue; a reducer updates the call row and pushes to the inbox over SSE (Postgres LISTEN/NOTIFY). The thread shows a live call card.
5. **Tools.** The same tool executor runs (invoice, booking, CRM stage) with `channel='voice'`. Links are sent to the original chat channel, not read aloud.
6. **End.** `ended` is upserted by `providerCallId`. Transcript turns are stored as call-type messages in the same conversation; summary and outcome go on the deal; a follow-up goes out in the original channel if that channel allows it.
7. **Failure.** Busy or no answer: up to 2 spaced retries, then a chat message. A reconciliation job calls `getCall` when no webhook arrives within N minutes.
8. **Inbound.** `handleInbound` maps called number to workspace and caller id to contact (phone merge key), opens or creates the conversation, then follows steps 4-6.

## B7. Browser mock

`MockVoiceProvider` posts into the same event route as the real adapter, so the downstream pipeline is identical.
- **Scripted mode** (default; used by Vitest and Playwright): a scenario JSON of timed turns drives ringing, answered, transcript and ended. `durationSec` comes from the server clock, because the mock is the provider. Deterministic.
- **Interactive mode**: typed input always works. A mic option uses the Web Speech API (`SpeechRecognition` with `lang='ru-RU'`, `interimResults=true`; `speechSynthesis` for the agent voice) behind a feature check. MDN marks it limited availability and notes that some browsers send audio to a server (https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition). The brain is the real Claude agent with real tools, so the transcript is real.
- **UI** from the ElevenLabs UI registry (MIT; `npx @elevenlabs/cli@latest components add <name>`; https://github.com/elevenlabs/ui): `orb` (needs three and @react-three/fiber), `live-waveform` or `bar-visualizer`, `conversation` + `message` + `response`, `mic-selector`, `voice-button`. For the finished call card: `audio-player`, `scrub-bar`, `transcript-viewer`. Skip `conversation-bar`, which depends on a live ElevenLabs agent.
- **Intermediate stage**: `VOICE_PROVIDER=elevenlabs` with `VOICE_TELEPHONY=none` gives real browser calls via `@elevenlabs/react` with only an API key.

## B8. Custom-LLM endpoint

`POST /api/voice/llm/v1/chat/completions`: OpenAI-compatible, SSE chunks `data: {json}\n\n` ending with `data: [DONE]\n\n`, bearer secret. It translates to the Anthropic Messages streaming API, runs our tools server-side, and passes through the ElevenLabs system tools (end call, transfer, language detection, voicemail detection) supplied in `tools`. Development needs an SSE-capable tunnel.


---

## Decisions

- **Telegram updates mode is chosen by env: TELEGRAM_UPDATES_MODE=auto|polling|webhook, where auto means webhook if APP_PUBLIC_URL is https, otherwise long polling in the worker.** — getUpdates and webhooks are mutually exclusive per the Bot API. Polling needs no public URL, tunnel or Docker on the Windows dev machine. Webhook is the production path.
- **Both modes feed one pipeline: raw update inserted with UNIQUE(channel_id, update_id), a pg-boss job enqueued in the same transaction, webhook returns 200 immediately, all AI work in the worker.** — Telegram re-sends on non-2xx or slow responses. update_id is the documented dedupe key but becomes random after a week of silence, so it is used for uniqueness only, with (chat_id, message_id) as a second key.
- **Webhook URL is /api/webhooks/telegram/{channelId} with a per-channel random secret_token checked against X-Telegram-Bot-Api-Secret-Token. The token never appears in a URL, and bot id has a unique index.** — The secret header is Telegram's documented authenticity mechanism. A unique bot id stops one bot being attached to two workspaces, which would hijack the webhook.
- **Use grammY (1.48.0, Bot API 10.5) for the typed API client and Update types, but not its built-in runner or webhookCallback.** — It tracks the current Bot API on release day. Our own ingestion is needed for multi-tenant routing, pg-boss and idempotency.
- **Always pass allowed_updates explicitly: message, edited_message, callback_query, my_chat_member, and the four business_* types.** — If omitted, the previous setting is silently kept. my_chat_member is the only signal that a user blocked the bot.
- **Send with parse_mode=HTML through our own Markdown-to-Telegram-HTML renderer, with a plain-text retry on a 400 parse error. Do not use MarkdownV2.** — MarkdownV2 requires escaping 18 characters and model output regularly breaks it. HTML needs only <, > and & escaped.
- **All outbound Telegram messages are pg-boss jobs with a per-bot throttle (1 per second per chat, at most 25 per second per bot, concurrency about 3). A 429 reschedules by parameters.retry_after. Paid broadcasts are out of scope.** — These are the published limits. Telegram and grammY both say the only correct reaction to a 429 is to wait retry_after. Paid broadcasts need a Stars balance of at least 10,000, far beyond a small business.
- **Merge contacts across channels by E.164 phone, collected with a request_contact button and trusted only when contact.user_id equals message.from.id.** — Telegram does not expose phone numbers otherwise. A contact card can be someone else's unless user_id matches the sender.
- **Owner notifications go through the same bot the workspace connected. The owner links with a one-time deep link (own_<token>, hashed, 15-minute TTL), and the chat is marked as staff so it bypasses the sales agent. A platform-wide bot is an optional later flag.** — Bots cannot message first, so a deep link is the only way to obtain the owner's chat_id. This works with nothing but the owner's BotFather token.
- **Telegram Business (connected bot / Secretary Mode) is a phase-2 feature behind TELEGRAM_BUSINESS_ENABLED, with an explicit owner consent screen and automatic AI pause when the owner replies manually.** — It lets the agent answer from the owner's personal account, but replies are limited to chats with an incoming message in the last 24 hours, one bot per account, and ToS 5.4 forbids passing business data to third-party APIs without authorisation.
- **Broadcasts go only to contacts who started the bot, are not blocked and have marketing_opt_in. Every broadcast has an Unsubscribe button and /stop.** — Bot Developer ToS 5.2(b) bans unsolicited messages and 6.2.5 limits free broadcasting to users who granted permission.
- **Default real voice provider: ElevenLabs Agents, connected by SIP trunk to a Kazakhstan number. Zadarma is the first trunk candidate; a local operator is the alternative if it offers a trunk without registration.** — ElevenLabs is the only option checked that covers Kazakh in both TTS and STT, supports Claude natively or by custom LLM, has outbound-call APIs and a post-call webhook with duration, transcript and summary, and is already in the stack. Zadarma sells KZ city numbers self-serve and publishes an ElevenLabs guide. Twilio shows no KZ numbers and charges $0.31-0.50 per minute to KZ.
- **Keep Claude and our tools as the brain through an OpenAI-compatible custom-LLM endpoint that wraps the Anthropic SDK. Native Claude inside ElevenLabs with webhook tools is the fallback if latency is unacceptable.** — One prompt and tool runtime for chat and voice, direct Anthropic billing as the stack requires, and live transcript events for free because our endpoint sees every turn. The cost is an extra network hop.
- **VoiceProvider has five operations (startOutboundCall, handleInbound, parseWebhook, hangup, getCall) plus optional createWebSession. Adapters emit normalised events: ringing, answered, transcript, ended.** — Every platform reviewed maps onto create-call, inbound hook, end-of-call webhook and get-call. Normalising at the adapter keeps inbox, CRM and billing provider-agnostic.
- **durationSec always comes from the provider (ElevenLabs metadata.call_duration_secs), stored with durationSource. Recordings are copied into our own storage and exposed as our recordingUrl.** — Provider duration is what gets billed. ElevenLabs delivers audio as base64 MP3 in a webhook, not as a URL, so a provider URL cannot be relied on.
- **The browser mock defaults to a scripted, deterministic scenario with typed input. Web Speech API mic input is optional behind a capability check. It uses the ElevenLabs UI orb, live-waveform, conversation and message components and posts into the same event route as the real adapter.** — Scripted mode makes Playwright tests stable. SpeechRecognition has limited browser availability. Reusing the pipeline means the real provider is a drop-in.
- **Add an intermediate stage: VOICE_PROVIDER=elevenlabs with VOICE_TELEPHONY=none, giving real browser calls via @elevenlabs/react.** — It needs only an ElevenLabs API key and validates Russian and Kazakh quality, latency and the custom-LLM endpoint before any telecom contract.
- **Use ngrok's free static domain (or a named Cloudflare tunnel) when developing voice webhooks and the custom-LLM endpoint. Cloudflare quick tunnels are only for quick Telegram webhook tests.** — Quick tunnels do not support SSE, which the custom-LLM endpoint requires, and their hostname changes on every start.

## Owner steps

1. Telegram: in @BotFather run /newbot, choose a name and a username ending in 'bot', and paste the token into the workspace's channel settings. This is the only step needed for the Telegram channel to work.
2. Telegram: in @BotFather set the bot's description, picture and a privacy policy link (the Bot Developer ToS require an accessible privacy policy).
3. Telegram: open the 'Connect my Telegram for notifications' link or QR code from settings and press Start, so the bot can send the daily digest and handoff alerts. Repeat for each staff member.
4. Telegram: when testing as a customer, use a second Telegram account or the /test command, because the linked account is treated as staff.
5. Telegram, optional phase 2: enable business mode (Secretary Mode) for the bot in @BotFather, connect the bot in the personal account's Telegram Business chatbot settings, choose which chats it may access, and confirm consent that message text is processed by the AI provider.
6. Voice, when ready: decide which legal entity (TOO or IP) will hold the phone number and whether a city number, a mobile number or 8-800 is needed.
7. Voice: create an ElevenLabs account, choose a plan by expected minutes and concurrency (Pro is $99 for 1,238 minutes and 20 concurrent calls), then provide an API key and a webhook signing secret.
8. Voice: pick Russian and Kazakh voices, run browser test calls in both languages, and approve the quality before buying telephony.
9. Voice: obtain a Kazakhstan number with SIP access. For Zadarma: register, submit the company registration certificate, passport or ID, a selfie with the passport and a local address, and top up by bank transfer from the company account.
10. Voice, if using a local operator instead: sign a SIP-trunk contract and get written answers to these questions: trunk without SIP REGISTER (static IP or digest on INVITE, or SIP-URI forwarding); TCP or TLS transport; G.711 or G.722 codecs; RFC 2833 DTMF; number of concurrent channels; caller-ID rules for outbound; policy on automated calls.
11. Voice: hand over the SIP credentials (host, login, password), the numbers in E.164 format, working hours for calls, and a human number for transfers.
12. Legal: get local advice on personal data localisation (KZ personal data law, Article 12) for recordings and transcripts stored abroad, on call-recording and AI-disclosure wording, and on consent for outbound and marketing calls and messages.
13. Voice: make acceptance calls, inbound and outbound, on each major mobile network. Check the displayed caller ID, audio quality, Russian and Kazakh recognition, and that duration and transcript appear in the inbox.

## Unverified

- All page content was read through a summarising fetcher, and quotes may be shortened. Re-read exact wording before relying on a clause (ToS 5.4, paid broadcast terms, SIP reference).
- Paid broadcast threshold: the Bot API reference says 10,000 Stars; the Bots FAQ says 100,000 Stars and 100,000 monthly active users. Not resolved.
- Telegram webhook retry count, spacing and request timeout are not published in the official docs.
- The 409 Conflict error when two getUpdates consumers run, and the exact 403 error texts for a blocked bot, are known behaviour but were not confirmed on an official page.
- The accepted audio formats for sendVoice and the format of incoming voice files were not read from the docs.
- Telegram Business bots: the API docs say Premium is not required to connect a bot, but older sources said it was. A change date of 8 May 2026 came only from a search snippet. Check in a real client before promising it to non-Premium owners.
- The exact BotFather menu path for enabling business mode / Secretary Mode was not verified.
- Whether Kazakhstan advertising law or quiet-hour rules apply to Telegram broadcasts was not researched against a legal source. The 9pm-9am restriction found applies to SMS and comes from a third-party guide.
- Twilio selling no Kazakhstan numbers is inferred: Kazakhstan is absent from its regulatory guidelines list and its KZ pricing page lists no numbers. The dedicated KZ voice and regulatory guideline URLs returned 404.
- Telnyx Kazakhstan number types and the 'from $75/month' price come from search snippets; the product page returned 403. Whether Telnyx KZ numbers can place outbound calls with a local caller ID is unknown.
- Zadarma price table: the two price columns (about 3,300 vs 2,200 tenge for Almaty) appear to be monthly vs yearly billing but are unlabelled. Outbound per-minute rates to KZ mobiles were not checked.
- Zadarma with ElevenLabs: the guide gives username and password for outbound, but whether digest-on-INVITE works without registration was not tested.
- No official SIP-trunk terms were found for Kazakhtelecom (iD Phone), Beeline Business KZ, Kcell, Altel, Binotel KZ, Sipuni KZ or Mango Office. Whether any offers a trunk without registration is unknown.
- Kazakhstan data localisation (Article 12) is described from law-firm commentary and search snippets, not the consolidated legal text. Its status after the 2026 Digital Code is unconfirmed.
- Kazakhstan rules on call recording consent, AI disclosure and automated outbound calls were not researched.
- ElevenLabs agents in Kazakh: support is inferred from the default TTS model's language list and the Scribe accuracy tiers. Real telephone-quality (8 kHz) results and Russian/Kazakh code-switching were not tested.
- Which Scribe model the agents use for live recognition, and its Kazakh accuracy on phone audio, was not confirmed.
- The ElevenLabs conversation-initiation webhook is documented for Twilio inbound calls; whether it fires for SIP-trunk inbound calls was not confirmed.
- The ElevenLabs endpoint for downloading conversation audio, the HMAC algorithm behind ElevenLabs-Signature, and whether prompt or voice overrides must be enabled per agent were not confirmed.
- ElevenLabs UI component props (for example the Orb's agent-state and volume inputs) could not be read; the docs site returned 429. The component list comes from the GitHub registry file.
- Google Cloud Text-to-Speech Kazakh voices: the page was truncated before the relevant rows. Google STT streaming support for kk-KZ was not confirmed.
- Vapi support for Kazakh was not checked. LiveKit Cloud pricing and the maturity of its Node.js agents SDK were not captured.
- Twilio ConversationRelay: kk-KZ is absent from the default voice table; whether it can be forced through another provider is unknown.
- OpenAI Realtime SIP support and pricing were not on the page fetched.
- ISSAI models (MangiSoz 2.0, Soyle, KazakhTTS2): no public hosted API, licence or Hugging Face listing was confirmed.
- Web Speech API recognition for kk-KZ and the per-browser support matrix were not verified.
- The Windows install method for cloudflared was not checked. The npm package named 'cloudflared' (0.9.0) exists, but whether it is official was not verified.
