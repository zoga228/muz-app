/**
 * Что из настоящих каналов Meta доступно на этой установке. Без ключей в `.env`
 * настоящая кнопка скрыта, а канал подключается как симулятор (AGENTS.md: интерфейс + настоящая
 * реализация + мок, выбор через `.env`).
 */
import { env } from "@/config/env";

export type WhatsAppClientConfig = { appId: string; configId: string; graphVersion: string };

/** WhatsApp кнопкой Meta: App ID, Configuration ID и секрет (им код меняется на токен). */
export function whatsAppRealConfig(): WhatsAppClientConfig | null {
  const config = env();
  if (!config.META_APP_ID || !config.META_WA_CONFIG_ID || !config.META_APP_SECRET) return null;
  return { appId: config.META_APP_ID, configId: config.META_WA_CONFIG_ID, graphVersion: config.META_GRAPH_VERSION };
}

/** Instagram Unified Login использует приложение Meta и отдельную конфигурацию входа. */
export function instagramRealConfig(): { appId: string; appSecret: string; configId: string } | null {
  const config = env();
  if (!config.META_APP_ID || !config.META_APP_SECRET || !config.META_IG_CONFIG_ID) return null;
  return { appId: config.META_APP_ID, appSecret: config.META_APP_SECRET, configId: config.META_IG_CONFIG_ID };
}

/** Чего не хватает до настоящего подключения — для подсказки владельцу установки. */
export function missingMetaSettings(): { whatsapp: string[]; instagram: string[] } {
  const config = env();
  const whatsapp = [
    !config.META_APP_ID && "META_APP_ID",
    !config.META_WA_CONFIG_ID && "META_WA_CONFIG_ID",
    !config.META_APP_SECRET && "META_APP_SECRET",
  ].filter((name): name is string => Boolean(name));
  const instagram = [
    !config.META_APP_ID && "META_APP_ID",
    !config.META_APP_SECRET && "META_APP_SECRET",
    !config.META_IG_CONFIG_ID && "META_IG_CONFIG_ID",
  ].filter((name): name is string => Boolean(name));
  return { whatsapp, instagram };
}

/** Адреса, которые вписываются в настройки приложения Meta. */
export function metaEndpoints() {
  const base = env().APP_PUBLIC_URL.replace(/\/$/, "");
  return {
    whatsappWebhook: `${base}/api/webhooks/whatsapp`,
    instagramWebhook: `${base}/api/webhooks/instagram`,
    instagramRedirect: `${base}/api/channels/instagram/callback`,
  };
}
