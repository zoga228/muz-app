/**
 * Подключение Instagram через вход в Instagram (Instagram API with Instagram Login).
 *
 * 1. Владелец уходит на instagram.com/oauth/authorize и разрешает доступ.
 * 2. Instagram возвращает `code` на наш адрес возврата.
 * 3. Код → короткий токен → долгий токен (60 дней) → профиль → подписка на вебхуки сообщений и комментариев.
 */
import { now } from "@/server/clock";
import { instagramRealConfig, metaEndpoints } from "../config";
import { ChannelError } from "../errors";
import { createMetaClient, graphUrl, MetaApiError, type MetaClient } from "../meta/graph";
import { saveRealChannel } from "../service";

export const INSTAGRAM_SCOPES = [
  "instagram_business_basic",
  "instagram_business_manage_messages",
  "instagram_business_manage_comments",
] as const;

export function instagramAuthorizeUrl(state: string): string {
  const config = instagramRealConfig();
  if (!config) throw new ChannelError("not_configured");
  const url = new URL("https://www.instagram.com/oauth/authorize");
  url.searchParams.set("client_id", config.appId);
  url.searchParams.set("redirect_uri", metaEndpoints().instagramRedirect);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", INSTAGRAM_SCOPES.join(","));
  url.searchParams.set("state", state);
  return url.toString();
}

type ShortTokenResponse =
  | { access_token: string; user_id: string | number }
  | { data: Array<{ access_token: string; user_id: string | number }> };

export async function connectInstagram(
  input: { workspaceId: string; actorUserId: string | null; code: string },
  client: MetaClient = createMetaClient(),
) {
  const config = instagramRealConfig();
  if (!config) throw new ChannelError("not_configured");

  try {
    // Instagram дописывает к коду «#_» — это не часть кода.
    const code = input.code.replace(/#_$/, "");
    const short = await client.request<ShortTokenResponse>("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      form: {
        client_id: config.appId,
        client_secret: config.appSecret,
        grant_type: "authorization_code",
        redirect_uri: metaEndpoints().instagramRedirect,
        code,
      },
    });
    const shortToken = "data" in short ? short.data[0]?.access_token : short.access_token;
    if (!shortToken) throw new ChannelError("meta_failed", "Instagram не выдал токен");

    const long = await client.request<{ access_token: string; expires_in?: number }>("https://graph.instagram.com/access_token", {
      query: { grant_type: "ig_exchange_token", client_secret: config.appSecret, access_token: shortToken },
    });
    const token = long.access_token;

    // `user_id` — id профессионального аккаунта: он приходит в вебхуках как entry.id.
    const profile = await client.request<{ user_id?: string | number; id?: string; username?: string }>(graphUrl("instagram", "me"), {
      query: { fields: "user_id,username" },
      token,
    });
    const accountId = profile.user_id !== undefined ? String(profile.user_id) : undefined;
    if (!accountId) throw new ChannelError("meta_failed", "Instagram не вернул id аккаунта");

    await client.request(graphUrl("instagram", "me/subscribed_apps"), {
      method: "POST",
      query: { subscribed_fields: "messages,comments" },
      token,
    });

    const expiresAt = long.expires_in ? new Date(now().getTime() + long.expires_in * 1000).toISOString() : null;
    return await saveRealChannel({
      workspaceId: input.workspaceId,
      actorUserId: input.actorUserId,
      type: "INSTAGRAM",
      externalId: accountId,
      name: profile.username ? `@${profile.username}` : accountId,
      details: { username: profile.username ?? null, tokenExpiresAt: expiresAt },
      secrets: { accessToken: token },
    });
  } catch (error) {
    if (error instanceof MetaApiError) throw new ChannelError("meta_failed", error.message);
    throw error;
  }
}
