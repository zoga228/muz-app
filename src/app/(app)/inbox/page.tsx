import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeftIcon, CameraIcon, InboxIcon, MessageCircleIcon } from "lucide-react";
import { PageHeader } from "@/components/app-shell/page-header";
import { requirePagePermission } from "@/components/app-shell/page-guard";
import { sectionMetadata } from "@/components/app-shell/section-metadata";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ROUTES } from "@/config/routes";
import { can } from "@/server/auth/permissions";
import { listConversations, listMessages, type ConversationListItem } from "@/server/channels/inbox";
import { cn } from "@/lib/utils";
import { AutoRefresh } from "./_components/auto-refresh";

export const generateMetadata = () => sectionMetadata("inbox");

const ICONS = { WHATSAPP: MessageCircleIcon, INSTAGRAM: CameraIcon } as const;

export default async function InboxPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requirePagePermission("inbox.use");
  const [t, tChannels, format, conversations, params] = await Promise.all([
    getTranslations("inbox"),
    getTranslations("channels"),
    getFormatter(),
    listConversations(ctx.workspace.id),
    searchParams,
  ]);
  const selectedId = typeof params.c === "string" ? params.c : null;
  const selected = conversations.find((conversation) => conversation.id === selectedId) ?? null;
  const messages = selected ? await listMessages(ctx.workspace.id, selected.id) : [];
  const tz = ctx.workspace.timezone;
  const time = (value: Date) => format.dateTime(value, { hour: "2-digit", minute: "2-digit", timeZone: tz });
  const day = (value: Date) => format.dateTime(value, { day: "numeric", month: "short", timeZone: tz });
  const contactName = (conversation: ConversationListItem) =>
    conversation.contact.name ?? (conversation.contact.phone ? `+${conversation.contact.phone}` : t("unknownClient"));

  if (conversations.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <AutoRefresh />
        <PageHeader title={t("title")} description={t("description")} />
        <Empty className="min-h-80 flex-none border border-border bg-card py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <InboxIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="text-base">{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyText")}</EmptyDescription>
          </EmptyHeader>
          {can(ctx.role, "channels.manage") ? (
            <EmptyContent>
              <Link href={ROUTES.channels} className={buttonVariants({ size: "sm" })}>
                {t("toChannels")}
              </Link>
            </EmptyContent>
          ) : null}
        </Empty>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <AutoRefresh />
      <PageHeader title={t("title")} description={t("description")} />
      <div className="grid min-h-[32rem] overflow-hidden rounded-card border border-border bg-card lg:grid-cols-[20rem_1fr]">
        <nav aria-label={t("listLabel")} className={cn("border-border lg:border-r", selected ? "hidden lg:block" : "block")}>
          <ul className="flex flex-col divide-y divide-border">
            {conversations.map((conversation) => {
              const Icon = ICONS[conversation.channel.type];
              const active = conversation.id === selected?.id;
              return (
                <li key={conversation.id}>
                  <Link
                    href={`${ROUTES.inbox}?c=${conversation.id}`}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex gap-3 px-4 py-3 transition-colors hover:bg-muted focus-visible:focus-ring",
                      active && "bg-muted",
                    )}
                  >
                    <Icon aria-label={tChannels(`types.${conversation.channel.type}`)} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="truncate font-medium text-foreground">{contactName(conversation)}</span>
                        <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">{day(conversation.lastMessageAt)}</span>
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">{conversation.preview ?? t("noPreview")}</span>
                      {conversation.channel.impl === "MOCK" ? (
                        <span className="text-xs text-muted-foreground">{t("simulator")}</span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <section aria-label={selected ? contactName(selected) : t("pickConversation")} className={cn("flex min-w-0 flex-col", selected ? "flex" : "hidden lg:flex")}>
          {selected ? (
            <>
              <header className="flex items-center gap-3 border-b border-border px-4 py-3">
                <Link href={ROUTES.inbox} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "lg:hidden")}>
                  <ArrowLeftIcon aria-hidden="true" />
                  {t("back")}
                </Link>
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{contactName(selected)}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {tChannels(`types.${selected.channel.type}`)} · {selected.channel.name}
                    {selected.contact.phone ? ` · +${selected.contact.phone}` : ""}
                  </p>
                </div>
              </header>
              <ol className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
                {messages.map((message) => {
                  const inbound = message.direction === "INBOUND";
                  return (
                    <li key={message.id} className={cn("flex max-w-[80%] flex-col gap-1", inbound ? "self-start" : "self-end items-end")}>
                      <div
                        className={cn(
                          "rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words",
                          inbound ? "bg-muted text-foreground" : "bg-primary text-primary-foreground",
                        )}
                      >
                        {message.text ??
                          (message.mediaType ? t("media", { type: message.mediaType }) : t("unsupported"))}
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {inbound ? null : `${t(`authors.${message.author}`)} · `}
                        {day(message.sentAt)}, {time(message.sentAt)}
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">{t("replyLater")}</p>
            </>
          ) : (
            <p className="m-auto p-6 text-sm text-muted-foreground">{t("pickConversation")}</p>
          )}
        </section>
      </div>
      <p className="text-xs text-muted-foreground">{t("autoRefresh")}</p>
    </div>
  );
}
