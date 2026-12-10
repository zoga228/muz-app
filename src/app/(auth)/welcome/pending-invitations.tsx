"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { CircleAlertIcon, UsersIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { acceptPendingInvitationAction } from "@/server/workspaces/actions";
import type { FormState } from "@/server/workspaces/action-types";
import { inviteErrorKey } from "../_lib/invite-errors";

type PendingInvitation = { id: string; workspaceName: string; line: string };

/** Действующие приглашения на почту пользователя: можно войти в чужую команду вместо своего воркспейса. */
export function PendingInvitations({ invitations }: { invitations: PendingInvitation[] }) {
  const t = useTranslations("auth");
  const [state, formAction, pending] = useActionState<FormState, FormData>(acceptPendingInvitationAction, null);

  return (
    <section aria-labelledby="pending-invitations-title" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="pending-invitations-title" className="text-h3">
          {t("welcome.invitationsTitle")}
        </h2>
        <p className="text-small text-muted-foreground">{t("welcome.invitationsDescription")}</p>
      </div>

      {state ? (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>{t(`inviteErrors.${inviteErrorKey(state.error)}`)}</AlertDescription>
        </Alert>
      ) : null}

      <ul className="flex flex-col gap-2">
        {invitations.map((invitation) => (
          <li key={invitation.id} className="flex items-center gap-3 rounded-lg bg-muted p-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <UsersIcon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{invitation.workspaceName}</p>
              <p className="text-small text-pretty text-muted-foreground">{invitation.line}</p>
            </div>
            <form action={formAction}>
              <input type="hidden" name="invitationId" value={invitation.id} />
              <Button type="submit" size="sm" disabled={pending} aria-busy={pending}>
                {pending ? <Spinner aria-hidden="true" /> : null}
                {t("welcome.accept")}
              </Button>
            </form>
          </li>
        ))}
      </ul>

      <div className="flex items-center gap-3 pt-2 text-small text-muted-foreground" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        {t("welcome.orCreate")}
        <span className="h-px flex-1 bg-border" />
      </div>
    </section>
  );
}
