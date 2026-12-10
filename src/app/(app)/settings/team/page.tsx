import { getFormatter, getTranslations } from "next-intl/server";
import { OutboxHint } from "@/app/(auth)/_components/outbox-hint";
import { requirePagePermission } from "@/components/app-shell/page-guard";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { listInvitations } from "@/server/workspaces/invitations";
import { listMembers } from "@/server/workspaces/members";
import { SettingsCard } from "../_components/settings-card";
import { settingsMetadata } from "../_lib/metadata";
import { InviteForm } from "./invite-form";
import { RemoveMemberButton } from "./remove-member-button";
import { RevokeInvitationButton } from "./revoke-invitation-button";

export const generateMetadata = () => settingsMetadata("team");

/** Две буквы для аватара: из имени, а если его нет — из почты. */
function initials(name: string, email: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const source = words.length > 0 ? words.slice(0, 2).map((word) => word[0]) : [email[0] ?? "?"];
  return source.join("").toUpperCase();
}

export default async function TeamSettingsPage() {
  const ctx = await requirePagePermission("team.manage");
  const [t, tCommon, format, members, invitations] = await Promise.all([
    getTranslations("settings.team"),
    getTranslations("common"),
    getFormatter(),
    listMembers(ctx.workspace.id),
    listInvitations(ctx.workspace.id),
  ]);
  const date = (value: Date) =>
    format.dateTime(value, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: ctx.workspace.timezone });

  return (
    <>
      <SettingsCard
        title={t("membersTitle")}
        description={t("description")}
        aside={<p className="text-sm text-muted-foreground tabular-nums">{t("membersCount", { count: members.length })}</p>}
      >
        <ul className="flex flex-col divide-y divide-border border-t border-border">
          {members.map((member) => {
            const isSelf = member.user.id === ctx.user.id;
            const name = member.user.name.trim();
            return (
              <li key={member.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 last:pb-0">
                <Avatar>
                  <AvatarFallback>{initials(name, member.user.email)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1 basis-48">
                  <p className="flex flex-wrap items-baseline gap-x-2 font-medium text-foreground">
                    <span className="truncate">{name || t("noName")}</span>
                    {isSelf ? <span className="text-sm font-normal text-muted-foreground">{t("you")}</span> : null}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">{member.user.email}</p>
                </div>
                <Badge variant="outline">{tCommon(`roles.${member.role}`)}</Badge>
                {/* Себя удалить нельзя; на широком экране место под кнопку сохраняем, чтобы строки не прыгали. */}
                <div className={isSelf ? "hidden w-24 sm:block" : "flex w-24 justify-end"}>
                  {isSelf ? null : (
                    <RemoveMemberButton membershipId={member.id} name={name || member.user.email} />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </SettingsCard>

      <SettingsCard title={t("inviteTitle")} description={t("inviteDescription")}>
        <InviteForm roleLabel={tCommon("roles.MANAGER")} outboxHint={<OutboxHint />} />

        <div className="flex flex-col gap-3 border-t border-border pt-5">
          <h3 className="text-sm font-medium text-foreground">{t("pendingTitle")}</h3>
          {invitations.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("pendingEmpty")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {invitations.map((invitation) => (
                <li key={invitation.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="truncate font-medium text-foreground">{invitation.email}</p>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {tCommon(`roles.${invitation.role}`)}
                      {" · "}
                      {invitation.expired
                        ? t("expiredAt", { date: date(invitation.expiresAt) })
                        : t("expiresAt", { date: date(invitation.expiresAt) })}
                    </p>
                  </div>
                  {invitation.expired ? (
                    <StatusBadge tone="destructive">{t("statusExpired")}</StatusBadge>
                  ) : (
                    <StatusBadge tone="warning">{t("statusPending")}</StatusBadge>
                  )}
                  <RevokeInvitationButton invitationId={invitation.id} email={invitation.email} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </SettingsCard>
    </>
  );
}
