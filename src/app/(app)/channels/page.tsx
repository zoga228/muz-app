import { getFormatter, getTranslations } from "next-intl/server";
import { CameraIcon, MessageCircleIcon, TriangleAlertIcon } from "lucide-react";
import { PageHeader } from "@/components/app-shell/page-header";
import { requirePagePermission } from "@/components/app-shell/page-guard";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { instagramRealConfig, missingMetaSettings, whatsAppRealConfig } from "@/server/channels/config";
import { listChannels, type ChannelView } from "@/server/channels/service";
import type { ChannelTypeName } from "@/server/channels/types";
import { ConnectSimulatorButton } from "./_components/connect-simulator-button";
import { DisconnectButton } from "./_components/disconnect-button";
import { SimulatorComposer } from "./_components/simulator-composer";
import { WhatsAppConnectButton } from "./_components/whatsapp-connect-button";
import { channelErrorKey } from "./_lib/error-key";

export const generateMetadata = () => sectionMetadata("channels");

const ICONS = { WHATSAPP: MessageCircleIcon, INSTAGRAM: CameraIcon } as const;
const STATUS_TONE = { ACTIVE: "success", ERROR: "destructive", DISCONNECTED: "neutral" } as const;

export default async function ChannelsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requirePagePermission("channels.manage");
  const [t, format, channels, params] = await Promise.all([
    getTranslations("channels"),
    getFormatter(),
    listChannels(ctx.workspace.id),
    searchParams,
  ]);
  const whatsApp = whatsAppRealConfig();
  const instagramReady = instagramRealConfig() !== null;
  const missing = missingMetaSettings();
  const connected = typeof params.connected === "string" ? params.connected : null;
  const error = typeof params.error === "string" ? params.error : null;
  const date = (value: Date) =>
    format.dateTime(value, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: ctx.workspace.timezone });

  // Обычные функции отрисовки, а не вложенные компоненты: React не пересоздаёт их при каждой отрисовке.
  function renderRow(channel: ChannelView) {
    return (
      <li key={channel.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="min-w-0 flex-1 basis-40">
            <p className="truncate font-medium text-foreground">{channel.name}</p>
            <p className="text-sm text-muted-foreground tabular-nums">{t("connectedAt", { date: date(channel.connectedAt) })}</p>
          </div>
          <Badge variant="outline">{t(`impl.${channel.impl}`)}</Badge>
          <StatusBadge tone={STATUS_TONE[channel.status]}>{t(`status.${channel.status}`)}</StatusBadge>
          <DisconnectButton channelId={channel.id} name={channel.name} />
        </div>
        {channel.lastError ? (
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
            {t("warning", { message: channel.lastError })}
          </p>
        ) : null}
        {channel.impl === "MOCK" && channel.status === "ACTIVE" ? <SimulatorComposer channelId={channel.id} /> : null}
      </li>
    );
  }

  function renderCard(type: ChannelTypeName) {
    const Icon = ICONS[type];
    const own = channels.filter((channel) => channel.type === type);
    const realReady = type === "WHATSAPP" ? whatsApp !== null : instagramReady;
    const missingNames = type === "WHATSAPP" ? missing.whatsapp : missing.instagram;
    return (
      <section aria-labelledby={`channel-${type}`} className="flex flex-col gap-5 rounded-card border border-border bg-card p-5 sm:p-6">
        <header className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
            <Icon aria-hidden="true" className="size-5 text-foreground" />
          </span>
          <div className="min-w-0">
            <h2 id={`channel-${type}`} className="text-h3 text-foreground">
              {t(`types.${type}`)}
            </h2>
            <p className="text-sm text-muted-foreground">{t(`cards.${type}`)}</p>
          </div>
        </header>

        {own.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border border-t border-border pt-4">
            {own.map((channel) => renderRow(channel))}
          </ul>
        )}

        <div className="mt-auto flex flex-col gap-3 border-t border-border pt-4">
          <div className="flex flex-wrap gap-2">
            {realReady ? (
              type === "WHATSAPP" && whatsApp ? (
                <WhatsAppConnectButton appId={whatsApp.appId} configId={whatsApp.configId} graphVersion={whatsApp.graphVersion} />
              ) : (
                // Обычная ссылка, не клиентский переход: адрес уводит на instagram.com.
                <a href="/api/channels/instagram/start" className={buttonVariants()}>
                  {t("connect.INSTAGRAM")}
                </a>
              )
            ) : null}
            <ConnectSimulatorButton type={type} variant={realReady ? "outline" : "default"} />
          </div>
          {realReady ? null : <p className="text-sm text-muted-foreground">{t("notConfigured", { names: missingNames.join(", ") })}</p>}
          <p className="text-sm text-muted-foreground">{t("simulatorHint")}</p>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      {connected === "instagram" ? (
        <Alert>
          <AlertDescription>{t("flash.connected")}</AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{t(`errors.${channelErrorKey(error)}`)}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        {renderCard("WHATSAPP")}
        {renderCard("INSTAGRAM")}
      </div>
    </div>
  );
}
