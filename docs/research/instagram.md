# Instagram messaging + Meta Lead Ads: design reference (verified 2026-12-04)

Graph API is at **v27.0** (released 2026-11-04; v26.0 2026-07-29; v25.0 lives until 2028-07-29). `facebook-nodejs-business-sdk` on npm is 27.0.0. Docs have moved from `/docs/` to `/documentation/`; an index is at https://developers.facebook.com/documentation/instagram-platform/llms.txt. Version table: https://developers.facebook.com/docs/graph-api/changelog

## 1. Flavours: there are now three, not two

Meta's overview lists a third setup, **Instagram API with Unified Login**, marked "recommended for new integrations", and states "New Instagram API features are released only for this setup". No retirement date is announced for the other two.

| | Unified Login (new) | Instagram Login | Facebook Login (Messenger Platform for IG) |
|---|---|---|---|
| Client logs in with | Instagram or Facebook | Instagram | Facebook |
| Authorization | Facebook Login for Business (`config_id`) | Business Login for Instagram (`scope`) | Facebook Login for Business |
| Host | `graph.facebook.com` | `graph.instagram.com` | `graph.facebook.com` |
| Token | Business Integration System User token (BISU) | Instagram User token | User / Page token |
| Token life | Never expires by default; optional 60 days | Long-lived 60 days, must be refreshed | Page token from a long-lived user token has no expiry |
| Request object | IG professional account ID | IG account ID or `/me` | Page ID or `/me` |
| Facebook Page | Not required | Not required | Required |
| Business portfolio (client) | Required | Not required | Depends |
| Permissions | `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments`, `instagram_content_publish`, `instagram_manage_insights` (+ `ads_*`, `business_management`) | `instagram_business_basic`, `instagram_business_manage_messages`, `instagram_business_manage_comments`, `instagram_business_content_publish` | `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments`, `pages_show_list`, `pages_manage_metadata`, `pages_read_engagement`, `business_management` |
| Messaging, comments, private replies, mentions | Yes | Yes (mentions arrive inside `comments`) | Yes |
| `story_insights` webhook, hashtag search, product tagging, Marketing API | Yes | No | Yes |

Sources: https://developers.facebook.com/documentation/instagram-platform/overview , https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login , https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/permissions , https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/migration-guide

**Access and review (all flavours).** Standard Access covers only accounts with a role on the app. Serving other businesses needs Advanced Access per permission through App Review, Business Verification, and the app in Live mode. Review needs a screencast per permission, at least one successful API call per permission, an app icon (1024x1024), privacy policy URL, category and contact email. For `instagram_manage_messages`, reviewers expect the automation to answer within 30 seconds, a human-escalation path, and handling of unsent messages. Sources: https://developers.facebook.com/documentation/instagram-platform/app-review , https://developers.facebook.com/documentation/business-messaging/instagram-messaging/app-review/apps-for-other-businesses

**Unified Login flow.**
- App: Meta app with use case "Manage messaging & content on Instagram", owned by a business portfolio; the "API setup with Unified login" tab appears only then.
- Login URL: `https://www.facebook.com/dialog/oauth?client_id=<META_APP_ID>&config_id=<CONFIG_ID>&redirect_uri=<URI>&response_type=code&display=popup&prompt=login`. `prompt=login` makes both Instagram and Facebook options show.
- Code exchange: `GET https://graph.facebook.com/v27.0/oauth/access_token?client_id=&client_secret=&code=`, using the Meta app ID and secret, not the Instagram app's.
- `GET /v27.0/me?fields=client_business_id`: store it with the token.
- `GET /v27.0/me/assigned_instagram_accounts?fields=id,username`: `/me` is the system user, not the IG account. One token covers every account the client shared.
- Per account: `POST /v27.0/<IG_ACCOUNT_ID>/subscribed_apps` with `subscribed_fields=...`.
- Token management: `POST /<CLIENT_BUSINESS_ID>/system_user_access_tokens` (`appsecret_proof` required; `fetch_only=true`; `set_token_expires_in_60_days`); needs `business_management`.
- The token dies if the client removes the app from the portfolio or moves the IG account to another portfolio: stop retrying and ask them to reconnect.
- Instagram testers must be real professional accounts; test users are not supported.
- BISU limits: web login only, the client must have or create a portfolio, and our app must sit in a separate portfolio we fully control.
- **Known issue:** if the client shares an IG account but not its linked Facebook Page, `messages` webhooks may not arrive even though subscription succeeds. Meta's workaround is a second configuration that also requests the Page and `pages_show_list`. Missed messages can be partly recovered with `GET /{ig-user-id}/conversations?fields=messages{id,created_time,from,to,message}`.

Sources: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started , https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/authentication , https://developers.facebook.com/documentation/facebook-login/facebook-login-for-business , https://developers.facebook.com/documentation/instagram-platform/webhooks/setup , https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/eligibility-and-troubleshooting

**Instagram Login flow (fallback flavour).**
- Authorize: `https://www.instagram.com/oauth/authorize?client_id=<IG_APP_ID>&redirect_uri=&response_type=code&scope=instagram_business_basic,instagram_business_manage_messages,instagram_business_manage_comments&state=`. The code lasts 1 hour and is single-use; strip the trailing `#_`.
- Exchange: `POST https://api.instagram.com/oauth/access_token` (`grant_type=authorization_code`).
- Long-lived: `GET https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=&access_token=` (60 days).
- Refresh: `GET https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=`. The token must be at least 24 hours old and not expired; an expired token cannot be refreshed.
- ID gotcha: the Unified account ID equals Instagram Login's `/me` `user_id`, not its app-scoped `id`. Message IDs have a different format across the two setups.

Source: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login

## 2. Webhooks

**Verification.** `GET ?hub.mode=subscribe&hub.challenge=<int>&hub.verify_token=<ours>`: echo the challenge.

**Signature.** Header `X-Hub-Signature-256: sha256=<hex>`, HMAC-SHA256 of the raw body with the app secret. In a Next.js route handler read `await req.text()` before `JSON.parse`.

**Delivery.** Up to 1000 updates per batch; retries with back-off for 36 hours, then dropped; duplicates are possible; no history. The app must be Live. Fields are chosen per app, not per account. Optional mTLS: CA `meta-outbound-api-ca-2025-12.pem`, CN `client.webhooks.fbclientcerts.com`. Source: https://developers.facebook.com/documentation/instagram-platform/webhooks/setup

**Fields** (https://developers.facebook.com/documentation/instagram-platform/webhooks/fields):

| Field | Unified | Instagram Login |
|---|---|---|
| `messages` (text, media, story replies and mentions, deletions, quick-reply taps, ad opens) | `instagram_manage_messages` | basic + manage_messages |
| `messaging_postbacks`, `messaging_seen`, `messaging_referral`, `message_reactions` | `instagram_manage_messages` | basic + manage_messages |
| `message_echoes` | not listed | separate field |
| `messaging_optins`, `messaging_handover`, `standby` | not listed | supported |
| `comments`, `live_comments` | `instagram_manage_comments` | basic + manage_comments |
| `mentions` | `instagram_manage_comments` | inside `comments` |
| `story_insights` | `instagram_manage_insights` | not supported |

`message_edit` has existed since 2025-09-10. Docs spell some fields inconsistently (`messaging_referral` / `messaging_referrals`, `message_reactions` / `messaging_reactions`); use what the dashboard shows.

**Envelope.** `object: "instagram"`, `entry[].id` = business IG account ID, `entry[].time`. Instagram Login puts messaging in `entry[].messaging[]` and comments as `field`/`value` on the entry. Unified and Facebook Login are documented with `entry[].changes[]{field,value}`. The parser should accept both shapes.

**Payload shapes** (https://developers.facebook.com/documentation/instagram-platform/webhooks/examples , https://developers.facebook.com/documentation/business-messaging/instagram-messaging/webhooks):

```jsonc
// DM text
{"sender":{"id":"<IGSID>"},"recipient":{"id":"<IG_ACCOUNT_ID>"},"timestamp":1,
 "message":{"mid":"<MID>","text":"..."}}
// DM with attachments
"message":{"mid":"..","attachments":[{"type":"image","payload":{"url":"<CDN_URL>"}}]}
// reply to a story
"message":{"mid":"..","text":"how much?","reply_to":{"story":{"url":"<CDN_URL>","id":"<STORY_ID>"}}}
// inline reply
"message":{"mid":"..","text":"..","reply_to":{"mid":"<MID>"}}
// story mention
"message":{"mid":"..","attachments":[{"type":"story_mention","payload":{"url":"<CDN_URL>"}}]}
// echo / deleted / unsupported
"message":{"mid":"..","is_echo":true,"text":".."}
"message":{"mid":"..","is_deleted":true}
"message":{"mid":"..","is_unsupported":true}
// quick-reply tap
"message":{"mid":"..","text":"<title>","quick_reply":{"payload":"<PAYLOAD>"}}
// Click-to-Instagram-Direct ad
"message":{"mid":"..","text":"..","referral":{"ref":"..","ad_id":"..","source":"ADS","type":"OPEN_THREAD",
  "ads_context_data":{"ad_title":"..","photo_url":"..","video_url":".."}}}
// postback / seen / reaction / edit
"postback":{"mid":"..","title":"..","payload":".."}
"read":{"mid":".."}
"reaction":{"mid":"..","action":"react","reaction":"love","emoji":"❤️"}
"message_edit":{"mid":"..","text":"..","num_edit":1}
// comment, Instagram Login
{"field":"comments","value":{"id":"<COMMENT_ID>","from":{"id":"<IGSID>","username":".."},"text":"..",
  "media":{"id":"<MEDIA_ID>","media_product_type":"FEED|REELS|.."}}}
// comment, Unified / Facebook Login
{"field":"comments","value":{"from":{"id":"..","username":".."},"comment_id":"..","parent_id":"..","text":"..",
  "media":{"id":"..","ad_id":"..","ad_title":"..","original_media_id":".."}}}
```

- Attachment types: `image` (also GIF and sticker), `video`, `audio`, `file`, `ig_post` (payload `ig_post_media_id`, `title`, `url`), `ig_reel`, `reel`, `story_mention`, `story`, `ig_story`, `ephemeral` (no URL). Legacy `share` ended 2026-02-01. Source: https://developers.facebook.com/documentation/instagram-platform/webhooks/new
- Story reply carries `link_sticker_url` in `reply_to.story` since 2025-12-12 per the changelog (https://developers.facebook.com/documentation/instagram-platform/changelog).
- **Story mention rule:** the story disappears after 24 hours or on deletion, and the URL then stops rendering. "You must not store or cache the media content on your server"; storing the CDN URL is allowed; show a placeholder when it fails. Refetch with `GET /<MESSAGE_ID>?fields=story`. Mentions from private accounts arrive only if that account follows the business. Source: https://developers.facebook.com/documentation/business-messaging/instagram-messaging/features/story-mention
- Meta Business Agent handoff: `message.admin_text` plus optional `handoff_reason` (`purchase_intent`, `payment_received`, `human_requested`, `other`); `mid` and `text` may be absent.
- Comment and mention webhooks fire only for public accounts; live comments only during the broadcast; album IDs are not included; boosted posts can produce duplicate comment notifications.
- Deleting stored messages when a webhook says so is a platform requirement (https://developers.facebook.com/documentation/business-messaging/instagram-messaging/overview).

**Dedupe keys.** `message.mid` (plus event kind for echo, delete, edit); comment ID; `leadgen_id`.

## 3. Sending

`POST https://<HOST>/v27.0/<IG_ACCOUNT_ID>/messages` (Instagram Login also `/me/messages`; Facebook Login `/<PAGE_ID>/messages`), `Authorization: Bearer`, JSON body. Response: `{"recipient_id":"<IGSID>","message_id":"<MID>"}`.

| Type | Body |
|---|---|
| Text | `{"recipient":{"id":IGSID},"message":{"text":"..."}}`; UTF-8, 1000 bytes max |
| One media | `"message":{"attachment":{"type":"image\|audio\|video\|file","payload":{"url":"..."}}}` |
| Up to 10 images | `"message":{"attachments":[{"type":"image","payload":{"url"\|"attachment_id"}}]}` |
| Quick replies | `"message":{"text":"..","quick_replies":[{"content_type":"text","title":"..","payload":".."}]}`; max 13, title 20 chars, text only (phone and email quick replies are disabled), not on desktop |
| Generic template | `"message":{"attachment":{"type":"template","payload":{"template_type":"generic","elements":[{"title","subtitle","image_url","default_action":{"type":"web_url","url"},"buttons":[{"type":"web_url","url","title"},{"type":"postback","title","payload"}]}]}}}`; max 10 elements, 3 buttons each, title and subtitle 80 chars, not on desktop |
| Own post | `"attachment":{"type":"MEDIA_SHARE","payload":{"id":"<POST_ID>"}}` |
| Reply-to | add `"reply_to":{"mid":"..."}` |
| Reaction | `{"recipient":{..},"sender_action":"react","payload":{"message_id":"..","reaction":"love"}}` |
| Typing / seen | `sender_action`: `typing_on`, `typing_off`, `mark_seen` |
| Human agent | add `"messaging_type":"MESSAGE_TAG","tag":"HUMAN_AGENT"` |

Media limits: image png/jpeg 8 MB; audio aac/m4a/wav/mp4 25 MB; video mp4/ogg/avi/mov/webm 25 MB; file pdf 25 MB.

**Windows.**
- The app may send only after the user has messaged. The standard window is 24 hours from the last user action, and may contain promotional content.
- Actions that open or reset it: a message, a CTA or postback click, a reaction, an ig.me click with `ref` on an existing thread.
- After a first message from a Click-to-Direct ad the window "may last up to 7 days".
- **HUMAN_AGENT** gives a separate 7-day window for manual human replies. It is the only tag available on Instagram. It is a separate feature needing App Review and Business Verification, and reviewers ask why agents need up to 7 days.
- Automated bots must respond within 30 seconds. Bot disclosure is required where law demands it.
- Send error codes listed: 100, 190, 200, 368, 551 (recipient unavailable), 613 (rate limit), 10900 (activity already replied to), 10903.

Sources: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api , https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy , https://developers.facebook.com/docs/graph-api/reference/page/messages/ , https://developers.facebook.com/docs/features-reference/human-agent , quick replies and generic template pages under `.../messaging-api/`

## 4. Private replies and public comment replies

```
POST https://<HOST>/v27.0/<IG_ACCOUNT_ID>/messages
{"recipient":{"comment_id":"<COMMENT_ID>"},"message":{"text":"..."}}
-> {"recipient_id":"<IGSID>","message_id":"..."}
```

- **One** message per comment, within **7 days** of the comment. For Live, only during the broadcast.
- Follow-ups are allowed only after the recipient responds, then within 24 hours of that response.
- Lands in the Inbox if the commenter follows the account, otherwise in Requests; it includes a link to the commented post.
- Unified needs `instagram_basic`, `instagram_manage_comments` and `instagram_manage_messages`.
- User Profile lookup fails for a comment-only user ("User consent is required to access user profile") until they message.
- Public reply: `POST /v27.0/<IG_COMMENT_ID>/replies` with `{"message":"..."}` returns `{"id"}`. Top-level comments only (a reply to a reply attaches to the top-level comment); not for hidden comments; not for live video.
- Hide: `POST /<IG_COMMENT_ID>?hide=true|false`. Delete: `DELETE /<IG_COMMENT_ID>`. List: `GET /<IG_MEDIA_ID>/comments`.

Sources: https://developers.facebook.com/documentation/instagram-platform/private-replies , https://developers.facebook.com/documentation/instagram-platform/comment-moderation , https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-comment/replies

## 5. Constraints

- Professional accounts only (business or creator). Error: `(#10) Access is denied because the instagram account type is not business or creator.`
- **"Allow access to messages"** must be on: Instagram Settings > Messages and story replies > Message controls > Connected Tools. Error when off: `(#200) The account owner has disabled access to Instagram Direct Messaging Outside of Instagram App.` Instagram-login clients see the toggle in the Unified flow; Facebook-login clients must set it in the app.
- No cold outreach, no group chats.
- Rate limits per IG professional account: Send API 100 calls/s (text, links, reactions, stickers) and 10 calls/s (audio, video); Private Replies 750 calls/hour for posts and reels, 100 calls/s for Live; Conversations API 2 calls/s. Other endpoints: 4800 x impressions per rolling 24 hours per app and app-user pair.
- Inbox folders: new threads from followers go to Primary, from non-followers to Requests; any reply through the API moves the thread to General. Folders are not exposed by the API. Messages are not marked read in the Instagram app until a reply is sent. Requests inactive for 30 days are not returned.
- Conversations API returns details for only the 20 most recent messages per conversation.
- GIF and sticker story replies do not trigger a webhook; view-once media is unsupported.
- Regional: the documented Europe/Japan restrictions page covers Messenger only. No Kazakhstan-specific restriction appears in the docs read.

Sources: https://developers.facebook.com/documentation/instagram-platform/overview , https://developers.facebook.com/documentation/business-messaging/instagram-messaging/get-started , https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/conversations-api , https://developers.facebook.com/documentation/business-messaging/messenger-platform/europe-japan-updates

## 6. Identity

- The Instagram-scoped user ID is "specific to the person and the Instagram account they are interacting with". Key contacts on `(igAccountId, igsid)`.
- `GET /v27.0/<IGSID>?fields=name,username,profile_pic,follower_count,is_user_follow_business,is_business_follow_user,is_verified_user`.
- `name` and `profile_pic` may be null; the `profile_pic` URL expires within a few days; nothing is returned if the user blocked the business; consent exists only after the user messages or taps an icebreaker or menu item.
- **No phone or email is available.** Cross-channel merge needs a phone typed in chat, a lead form, or an ig.me link: `https://ig.me/<USERNAME>?ref=<token>` (ref up to 2,083 chars from `[A-Za-z0-9-_=]`; arrives as `referral{ref,source:"SHORTLINKS",type:"OPEN_THREAD"}`; not supported on Instagram Web).

Sources: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api/user-profile , https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api/ig-me

## 7. Meta Lead Ads

- Page-based: needs a Facebook Page and a Page access token from someone with the ADVERTISE task.
- Permissions: `leads_retrieval`, `pages_manage_metadata`, `pages_show_list`, `pages_read_engagement`, `pages_manage_ads`, `ads_management` (dependencies also include `ads_read`, `business_management`). App Review must include `leads_retrieval` and `pages_manage_ads`.
- Install on the Page: `POST https://graph.facebook.com/v27.0/{page-id}/subscribed_apps?subscribed_fields=leadgen&access_token={page-token}`.
- Webhook:
```json
{"object":"page","entry":[{"id":"<PAGE_ID>","time":1438292065,"changes":[{"field":"leadgen",
 "value":{"leadgen_id":"..","page_id":"..","form_id":"..","adgroup_id":"..","ad_id":"..","created_time":1440120384}}]}]}
```
- Fetch: `GET /v27.0/<LEADGEN_ID>` returns `{created_time,id,ad_id,form_id,field_data:[{name:"full_name",values:[..]},{name:"phone_number",..},{name:"email",..}]}`. Consent checkboxes: `?fields=custom_disclaimer_responses`.
- Backfill: `GET /<FORM_ID>/leads` or `/<AD_ID>/leads` with `filtering=[{"field":"time_created","operator":"GREATER_THAN","value":<unix>}]`.
- Rate limit: 200 x 24 x (leads created in the last 90 days) calls per 24 hours per Page. Pings can lag a few minutes.
- If the business customised Leads Access Manager, our app must be granted access there.
- Test leads from the Lead Ads Testing Tool are organic (no `ad_id`), one per form.
- Click-to-WhatsApp referral on the inbound message: `referral{source_url,source_id,source_type:"ad",body,headline,media_type,image_url|video_url,thumbnail_url,ctwa_clid,welcome_message{text}}`; `ctwa_clid` is omitted for WhatsApp Status ads.
- Click-to-Instagram-Direct: `message.referral` as in section 2.

Sources: https://developers.facebook.com/documentation/ads-commerce/marketing-api/guides/lead-ads/retrieving , https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-leadgen , https://developers.facebook.com/docs/permissions , https://developers.facebook.com/documentation/ads-commerce/marketing-api/guides/lead-ads/testing-troubleshooting , https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/image

## 8. TypeScript sketch

```ts
export type IgFlavor = 'unified' | 'instagram_login' | 'facebook_login';
export interface IgAccountRef { tenantId: string; igAccountId: string; flavor: IgFlavor; pageId?: string; clientBusinessId?: string }
export type IgAttachment = { type: 'image'|'video'|'audio'|'file'|'ig_post'|'ig_reel'|'reel'|'story_mention'|'story'|'ephemeral'|'unknown'; url?: string; mediaId?: string; title?: string };
export type IgReferral =
  | { kind: 'ad'; adId: string; ref?: string; adTitle?: string; photoUrl?: string; videoUrl?: string }
  | { kind: 'link'; ref: string };
export type IgInboundEvent = { igAccountId: string; dedupeKey: string; at: Date } & (
  | { kind: 'message'; mid: string; fromIgsid: string; text?: string; attachments: IgAttachment[];
      replyTo?: { mid: string } | { story: { id: string; url: string; linkStickerUrl?: string } };
      quickReplyPayload?: string; referral?: IgReferral; unsupported?: boolean }
  | { kind: 'echo'; mid: string; toIgsid: string; text?: string; attachments: IgAttachment[] }
  | { kind: 'message_deleted'; mid: string; fromIgsid: string }
  | { kind: 'message_edited'; mid: string; text: string; numEdit: number }
  | { kind: 'reaction'; mid: string; fromIgsid: string; action: 'react'|'unreact'; emoji?: string }
  | { kind: 'postback'; mid: string; fromIgsid: string; title: string; payload: string; referral?: IgReferral }
  | { kind: 'seen'; mid: string; fromIgsid: string }
  | { kind: 'referral'; fromIgsid: string; referral: IgReferral }
  | { kind: 'comment'; commentId: string; parentId?: string; mediaId: string; mediaProductType?: string;
      adId?: string; from: { igsid: string; username: string }; text: string; live: boolean }
  | { kind: 'mention'; mediaId: string; commentId?: string }
  | { kind: 'handoff'; adminText: string; reason?: string });
export type IgOutbound =
  | { type: 'text'; text: string; quickReplies?: { title: string; payload: string }[] }
  | { type: 'media'; media: 'image'|'video'|'audio'|'file'; urls: string[] }
  | { type: 'generic'; elements: { title: string; subtitle?: string; imageUrl?: string; defaultUrl?: string;
      buttons?: ({ type: 'web_url'; title: string; url: string } | { type: 'postback'; title: string; payload: string })[] }[] };
export type IgSendError = 'OUTSIDE_WINDOW'|'PRIVATE_REPLY_ALREADY_SENT'|'COMMENT_TOO_OLD'|'RECIPIENT_UNAVAILABLE'
  |'MESSAGING_ACCESS_DISABLED'|'NOT_PROFESSIONAL'|'CONSENT_REQUIRED'|'RATE_LIMITED'|'TOKEN_INVALID'|'UNKNOWN';
export interface InstagramProvider {
  readonly mode: 'meta' | 'mock';
  getConnectUrl(i: { tenantId: string; state: string }): string;
  completeConnect(i: { code: string; redirectUri: string }): Promise<{ account: IgAccountRef; username: string; encryptedToken: string; expiresAt?: Date }[]>;
  subscribeWebhooks(a: IgAccountRef): Promise<void>;
  refreshCredentials(a: IgAccountRef): Promise<{ expiresAt?: Date }>;
  verifyChallenge(q: URLSearchParams): string | null;
  verifySignature(rawBody: string, header: string | null): boolean;
  parseWebhook(body: unknown): IgInboundEvent[];
  sendMessage(a: IgAccountRef, igsid: string, c: IgOutbound, o?: { humanAgent?: boolean; replyToMid?: string }): Promise<{ mid: string }>;
  sendPrivateReply(a: IgAccountRef, commentId: string, text: string): Promise<{ mid: string; igsid: string }>;
  sendAction(a: IgAccountRef, igsid: string, action: 'typing_on'|'typing_off'|'mark_seen'): Promise<void>;
  replyToComment(a: IgAccountRef, commentId: string, text: string): Promise<{ id: string }>;
  setCommentHidden(a: IgAccountRef, commentId: string, hidden: boolean): Promise<void>;
  getUserProfile(a: IgAccountRef, igsid: string): Promise<{ name?: string; username?: string; profilePicUrl?: string; followerCount?: number; followsBusiness?: boolean; businessFollows?: boolean; verified?: boolean } | null>;
  getMedia(a: IgAccountRef, mediaId: string): Promise<{ id: string; caption?: string; permalink?: string; mediaType?: string; thumbnailUrl?: string } | null>;
  backfillConversation(a: IgAccountRef, igsid: string): Promise<IgInboundEvent[]>;
}
export interface LeadAdsProvider {
  readonly mode: 'meta' | 'mock';
  getConnectUrl(i: { tenantId: string; state: string }): string;
  completeConnect(i: { code: string }): Promise<{ pageId: string; pageName: string; encryptedPageToken: string }[]>;
  subscribePage(pageId: string): Promise<void>;
  verifySignature(rawBody: string, header: string | null): boolean;
  parseWebhook(body: unknown): { leadgenId: string; pageId: string; formId: string; adId?: string; createdAt: Date }[];
  getLead(pageId: string, leadgenId: string): Promise<{ id: string; createdAt: Date; formId: string; adId?: string; fields: Record<string, string[]>; phone?: string; email?: string; fullName?: string }>;
  listLeads(pageId: string, formId: string, since: Date): AsyncIterable<{ id: string }>;
}
```

Suggested env: `INSTAGRAM_PROVIDER=mock|meta`, `LEADADS_PROVIDER=mock|meta`, `META_IG_FLAVOR=unified`, `META_GRAPH_VERSION=v27.0`, `META_APP_ID`, `META_APP_SECRET`, `META_IG_CONFIG_ID`, `META_LEADS_CONFIG_ID`, `META_WEBHOOK_VERIFY_TOKEN`.

## 9. Simulator behaviours

- **Transport parity:** the mock posts real-shaped payloads, signed with a mock app secret, to the same webhook route. It can replay duplicates, deliver out of order, and batch.
- **State:** users (igsid, username, follows-business, consent, blocked), threads (`lastUserActionAt`, window kind 24h or 7-day ad), media, stories (`expiresAt = +24h`), comments (`createdAt`, `privateReplyMid`), and an injectable clock for time travel.
- **24h window:** a send with `now - lastUserActionAt > 24h` fails with `OUTSIDE_WINDOW`. With `humanAgent: true` it is allowed up to 7 days, and rejected when the sender is the AI. Message, reaction, postback and ig.me referral reset the window; an ad referral opens 7 days.
- **Story reply:** inbound `reply_to.story{id,url}` pointing at a mock CDN route that returns 404/410 after `expiresAt`. A story mention has the same expiry, plus an assertion that media bytes are never persisted.
- **Comment flow:** comment webhook, then `sendPrivateReply` succeeds once. A second call fails with `PRIVATE_REPLY_ALREADY_SENT` (10900); after 7 days `COMMENT_TOO_OLD`. The thread stays closed and `getUserProfile` returns `CONSENT_REQUIRED` until the simulated user answers, which opens 24 hours. A public reply to a hidden comment or a reply-to-reply follows the real rules.
- **Other events:** echo when the owner replies from the phone (pauses the AI); `is_deleted` (purges content); quick-reply tap; postback; `is_unsupported`; `message_edit`.
- **Failure toggles:** messaging access off (#200), account turned personal (#10), token revoked (190), recipient blocked (551), rate limit (613; 750 private replies per hour).
- **Lead Ads mock:** `object:"page"` leadgen ping, `getLead` returning `full_name`, `phone_number`, `email`; an organic test lead without `ad_id`; delayed and duplicate pings.
- A dev-only customer-phone page drives all of the above and is reused by Playwright.


---

## Decisions

- **Build the real InstagramProvider on Instagram API with Unified Login (graph.facebook.com, Business Integration System User token), with the flavour isolated behind a small strategy (host, auth, ID mapping, payload normaliser) so Instagram Login can be added as a fallback.** — Meta marks Unified Login as recommended for new integrations and says new Instagram API features ship only there. The token belongs to the client's portfolio, does not expire by default, needs no Facebook Page, and the same Meta app and login family also serve Lead Ads. Two risks justify the fallback seam: clients must have or create a business portfolio (friction for small businesses), and Meta documents a messaging-webhook delivery issue when a linked Page is not shared.
- **Ship two Facebook Login for Business configurations: an Instagram one (instagram_basic, instagram_manage_messages, instagram_manage_comments) and an Instagram-plus-Page one that adds pages_show_list.** — This is Meta's documented workaround for missing messages webhooks when the IG account is linked to a Page. The same Page-selecting step can later be extended with the Lead Ads permissions.
- **Pin the Graph version in an env var (v27.0 today) and call the Graph API with plain fetch through a thin typed client; no SDK.** — The surface is a handful of endpoints. facebook-nodejs-business-sdk (27.0.0) is aimed at the Marketing API and adds weight without covering Instagram messaging. Versions retire roughly two years after release, so the pin must be easy to bump.
- **One webhook route for object=instagram and object=page: verify X-Hub-Signature-256 on the raw body, enqueue to pg-boss with a singleton key (mid, comment ID or leadgen_id) and return 200 at once; the worker does the rest.** — Meta batches, retries for 36 hours and can deliver duplicates, and expects a fast 200. Meta's policy requires automated bots to answer within 30 seconds, so Instagram reply jobs need a high-priority queue.
- **The webhook parser accepts both entry[].messaging[] and entry[].changes[]{field,value}, and both value.id and value.comment_id for comments.** — The examples page documents different envelopes per setup and shows no Unified Login messaging example, so the exact shape must be confirmed with a live test account.
- **Enforce the messaging window in our own domain layer (lastUserActionAt, windowExpiresAt, windowKind) and let the AI send only inside the standard window; HUMAN_AGENT is used only for messages typed by a human operator in the inbox.** — The Human Agent feature is defined for human replies within 7 days. Instagram has no other tag, so automated follow-ups and broadcasts past 24 hours are not possible; Instagram contacts outside the window must be excluded from broadcasts and follow-up sequences.
- **Model comment-to-DM as a one-shot state machine: comment received, optional public reply, exactly one private reply within 7 days, then wait for the user's message before any further send or profile lookup.** — Meta allows one private reply per comment, follow-ups only after the user responds (then 24 hours), and the profile API returns a consent error for comment-only users.
- **For story replies and mentions store only the story ID, the CDN URL and a timestamp, never the media; render from the URL with a 'story no longer available' placeholder. Give the AI context from a snapshot of the tenant's own story and post metadata keyed by media ID.** — Meta forbids storing story-mention media and the URL dies with the story. The story a customer replies to is the tenant's own, so its caption or linked product can be known by ID without keeping the customer-facing CDN content.
- **Honour is_deleted by purging the stored message content, and treat is_echo as a signal that the owner replied from the Instagram app (pause the AI on that thread).** — Deleting messages when a webhook instructs it is listed as a platform requirement and is checked in App Review (unsent-message handling). Echoes are the only way to keep the unified inbox in sync with replies sent outside our app.
- **Key Instagram contacts on (igAccountId, igsid) and never assume a phone. Merge with other channels only through an explicit signal: a phone typed in chat, a Lead Ads form, or an ig.me link carrying our ref token.** — The Instagram-scoped ID is specific to the person and the account, and the profile API exposes no phone or email. Phone and email quick replies are disabled on Instagram.
- **Make LeadAdsProvider a separate, Page-based provider with its own connect step and permissions; treat Click-to-WhatsApp and Click-to-Instagram-Direct referrals as attribution fields on the first inbound message, not as leads from this provider.** — Lead Ads require a Page token and a heavier permission set (leads_retrieval, pages_manage_ads, ads_management) with its own App Review. Keeping it separate lets Instagram messaging go live first. Lead forms give a phone number, which is the best merge key.
- **The mock providers emit signed, real-shaped webhooks through the same HTTP route and return the same typed errors as the real ones, with an injectable clock.** — This exercises signature checking, dedupe, window logic and the one-private-reply rule today without keys, and lets Playwright cover story replies, comment flows and window expiry by time travel.

## Owner steps

1. Secure a personal Facebook account with two-factor authentication and create (or confirm full control of) a Meta business portfolio for the company at business.facebook.com. This portfolio must be separate from any client's.
2. Register as a Meta developer at developers.facebook.com using that account.
3. Complete Business Verification for the portfolio (legal entity documents, business phone or domain email, website). It is required for Advanced Access and for the Human Agent feature.
4. Prepare a test Instagram professional account (public, business or creator), a Facebook Page linked to it, and turn on Settings > Messages and story replies > Message controls > Connected Tools > Allow access to messages.
5. Provide a public HTTPS production domain with a privacy policy page, terms, a data-deletion instructions or callback URL, a 1024x1024 app icon, an app category and a contact email.
6. Create a Meta app owned by the portfolio with the use case 'Manage messaging & content on Instagram'. In 'API setup with Unified login' create the configuration (instagram_basic, instagram_manage_messages, instagram_manage_comments), set the redirect URL, and hand the developer the Meta App ID, App Secret and config_id.
7. In the same app create the second configuration that also requests the linked Facebook Page with pages_show_list (the webhook workaround), and later the Lead Ads configuration (pages_manage_metadata, pages_read_engagement, pages_manage_ads, leads_retrieval, ads_management).
8. In the App Dashboard under 'Configure webhooks' enter the callback URL and verify token supplied by the developer and select the fields: messages, messaging_postbacks, messaging_seen, messaging_referral, message_reactions, comments (optionally live_comments, mentions).
9. Add the test Instagram account as an Instagram Tester, accept the invite in Instagram, connect it through the product, and confirm a real DM, a story reply and a comment reach the inbox.
10. For Lead Ads: create a test lead form on the Page, create a test lead with the Lead Ads Testing Tool, and confirm it appears in the CRM.
11. Submit App Review for Advanced Access to each permission and for the Human Agent feature: record the screencasts (login, granting permissions, automated reply within 30 seconds, human takeover in the inbox, unsent-message handling, private reply to a comment), write the usage descriptions including why agents may need up to 7 days, and answer the data-handling questions.
12. After approval, switch the app to Live mode and connect a first real client as a pilot.
13. Publish a short onboarding guide for clients: switch to a professional account, have or create a business portfolio, turn on 'Allow access to messages', select the Instagram account (and its linked Page) during connection; for Lead Ads, grant the app access in Leads Access Manager if access was customised.
14. Ongoing: complete Meta's annual Data Use Checkup, watch the Graph API and Instagram Platform changelogs, and approve version bumps before the pinned version retires.

## Unverified

- Exact shape of a Unified Login `messages` webhook (entry[].messaging[] versus entry[].changes[]): the examples page shows messaging only in the Instagram Login shape; the migration guide says only that Unified payloads follow the Facebook Login for Business format.
- Whether Unified Login delivers echoes inside `messages` with is_echo; `message_echoes` is not listed for Unified Login in the fields matrix.
- Exact lifetime of the story-reply CDN URL (reply_to.story.url). Meta's docs state the rule for story mentions (24 hours, do not store media); the 24-hour figure for story replies comes from a third-party doc (CM.com).
- The `link_sticker_url` field in reply_to.story appears in the Instagram Platform changelog (2025-12-12) but not in the current examples page.
- Error code and subcode for sending outside the window (commonly reported as code 10, subcode 2018278) and for a private reply to a comment older than 7 days; the Send API reference page did not render. 10900 'Activity already replied to' is listed in the Graph reference, but its mapping to a duplicate private reply is my inference.
- A literal JSON example with "messaging_type":"MESSAGE_TAG","tag":"HUMAN_AGENT" for Instagram was not retrieved; the enum values and 'Only HUMAN_AGENT is available for Instagram Messaging' come from the Graph API Page Messages reference. The Instagram overview writes the tag as lowercase `human_agent`.
- Whether the Human Agent feature is granted together with the messages permission or needs its own review item: one page says it is added automatically when requesting instagram_business_manage_messages, another says it is optional and separately justified.
- Whether private replies accept anything beyond plain text (quick replies, templates); the docs show only text.
- Whether the app secret used to sign webhooks under Instagram Login is the Instagram app secret or the Meta app secret; the docs say only 'your app's App Secret'.
- User Profile, Conversations, quick-reply and generic-template endpoints under Unified Login on graph.facebook.com are assumed to mirror the documented Instagram Login and Messenger Platform versions; the fetched pages show examples only for those two.
- Whether a client with no business portfolio can create one inside the Unified Login flow; the Facebook Login for Business page says the client 'must have or create' one, the onboarding page is silent.
- Whether Access Verification (Tech Provider) is required in addition to Business Verification; the Facebook Login for Business page says system-user tokens are 'Tech Providers only' without detailing the step.
- Short-lived Instagram User token lifetime (commonly 1 hour) is not stated on the fetched page.
- Lead node fields beyond id, created_time, ad_id, form_id, field_data, custom_disclaimer_responses (for example platform, campaign_name, is_organic as an API field): the reference page returned 404.
- The 90-day availability of lead data comes from third-party sources and Meta's Leads Center help, not from the developer docs fetched; the docs mention 90 days only in the rate-limit formula.
- Whether a Unified Login system-user token can read leads and subscribe a Page to leadgen, or whether a Page access token is strictly required; the Lead Ads docs describe only Page and User tokens.
- No Kazakhstan-specific availability or restriction statement was found for Instagram messaging or Lead Ads; the EEA/Japan restrictions page covers Messenger only and was last updated in 2023.
- Launch date of Unified Login: not in the Instagram Platform changelog and no announcement found.
- Whether own-story metadata remains readable by story ID after the 24-hour expiry (needed for AI context on late-read story replies) was not checked.
- Whether comment webhooks also fire for the business's own comments and replies (loop risk) was not confirmed; filter on from.id defensively.
- Send API limit of 100 calls per second is as stated in the current overview; older docs quoted different figures and there is no documented per-hour cap for DMs.
