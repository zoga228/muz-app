"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { CircleAlertIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { acceptInvitationAction } from "@/server/workspaces/actions";
import type { FormState } from "@/server/workspaces/action-types";
import { inviteErrorKey } from "../../_lib/invite-errors";

/** Принятие приглашения — отправкой формы: само открытие ссылки ничего не меняет. */
export function AcceptInvitationForm({ token, hint }: { token: string; hint: string }) {
  const t = useTranslations("auth");
  const [state, formAction, pending] = useActionState<FormState, FormData>(acceptInvitationAction, null);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      {state ? (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>{t(`inviteErrors.${inviteErrorKey(state.error)}`)}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending} aria-busy={pending}>
        {pending ? <Spinner aria-hidden="true" /> : null}
        {t("invite.accept")}
      </Button>
      <p className="text-small text-pretty text-muted-foreground">{hint}</p>
    </form>
  );
}
