/** Подключение профессиональных аккаунтов через Instagram API with Unified Login. */
import { now } from "@/server/clock";
import { instagramRealConfig, metaEndpoints } from "../config";
import { ChannelError } from "../errors";
import { createMetaClient, graphUrl, MetaApiError, type MetaClient } from "../meta/graph";
import { saveRealChannels } from "../service";

const UNIFIED_GRAPH_VERSION = "v27.0";

function unifiedGraphUrl(path: string): string {
  return graphUrl("facebook", path, UNIFIED_GRAPH_VERSION);
}

export function instagramAuthorizeUrl(state: string): string {
  const config = instagramRealConfig();
  if (!config) throw new ChannelError("not_configured");
  const url = new URL("https://www.facebook.com/dialog/oauth");
  url.searchParams.set("client_id", config.appId);
  url.searchParams.set("config_id", config.configId);
  url.searchParams.set("redirect_uri", metaEndpoints().instagramRedirect);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("prompt", "login");
  url.searchParams.set("state", state);
  return url.toString();
}

type AssignedAccounts = {
  data: Array<{ id: string; username?: string }>;
  paging?: { next?: string; cursors?: { after?: string } };
};

async function assignedAccounts(client: MetaClient, token: string) {
  const accounts = new Map<string, string | undefined>();
  const cursors = new Set<string>();
  let after: string | undefined;
  do {
    const page: AssignedAccounts = await client.request(unifiedGraphUrl("me/assigned_instagram_accounts"), {
      query: { fields: "id,username", ...(after ? { after } : {}) },
      token,
    });
    for (const account of page.data) {
      if (typeof account.id !== "string" || !/^\d+$/.test(account.id)) {
        throw new ChannelError("meta_failed", "Meta вернула неверный ID аккаунта Instagram");
      }
      accounts.set(account.id, account.username);
    }
    if (!page.paging?.next) break;
    after = page.paging.cursors?.after;
    if (!after || cursors.has(after)) throw new ChannelError("meta_failed", "Meta вернула неверный курсор списка аккаунтов");
    cursors.add(after);
  } while (after);
  return accounts;
}

export async function connectInstagram(
  input: { workspaceId: string; actorUserId: string | null; code: string },
  client: MetaClient = createMetaClient(),
) {
  const config = instagramRealConfig();
  if (!config) throw new ChannelError("not_configured");

  try {
    const { access_token: token, expires_in: expiresIn } = await client.request<{ access_token: string; expires_in?: number }>(
      unifiedGraphUrl("oauth/access_token"),
      {
        query: {
          client_id: config.appId,
          client_secret: config.appSecret,
          redirect_uri: metaEndpoints().instagramRedirect,
          code: input.code,
        },
      },
    );
    if (!token) throw new ChannelError("meta_failed", "Meta не выдала токен");

    const { client_business_id: businessId } = await client.request<{ client_business_id?: string }>(unifiedGraphUrl("me"), {
      query: { fields: "client_business_id" },
      token,
    });
    if (!businessId) throw new ChannelError("meta_failed", "Meta не вернула ID бизнес-портфолио");

    const accounts = await assignedAccounts(client, token);
    if (accounts.size === 0) throw new ChannelError("no_instagram_accounts");
    const tokenExpiresAt = expiresIn && expiresIn > 0 ? new Date(now().getTime() + expiresIn * 1000).toISOString() : null;

    // Сохраняем выбор только после подписки всех аккаунтов. Повторная подписка обновляет те же поля.
    await Promise.all(
      [...accounts.keys()].map(async (id) => {
        const result = await client.request<{ success?: boolean }>(unifiedGraphUrl(`${id}/subscribed_apps`), {
          method: "POST",
          form: { subscribed_fields: "messages,comments" },
          token,
        });
        if (!result?.success) throw new ChannelError("meta_failed", "Meta не подтвердила подписку на вебхуки Instagram");
      }),
    );

    return await saveRealChannels(
      input.workspaceId,
      [...accounts].map(([id, username]) => ({
        actorUserId: input.actorUserId,
        type: "INSTAGRAM",
        externalId: id,
        name: username ? `@${username}` : id,
        details: { username: username ?? null, tokenExpiresAt, businessId, configId: config.configId },
        secrets: { accessToken: token },
      })),
    );
  } catch (error) {
    if (error instanceof MetaApiError) {
      throw new ChannelError("meta_failed", `Graph API: HTTP ${error.status}, код Meta ${error.metaCode ?? "отсутствует"}`);
    }
    throw error;
  }
}
