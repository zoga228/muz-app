"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { revokeInvitationAction } from "@/server/workspaces/actions";
import { settingsErrorKey } from "../_lib/error-key";

/** Отзыв приглашения: ссылка из письма перестаёт работать сразу. Отменить легко — пригласить снова. */
export function RevokeInvitationButton({ invitationId, email }: { invitationId: string; email: string }) {
  const t = useTranslations("settings");
  const [pending, startTransition] = useTransition();

  function revoke() {
    startTransition(async () => {
      try {
        const result = await revokeInvitationAction({ id: invitationId });
        if (result.ok) toast.success(t("team.revoked"));
        else toast.error(t(`errors.${settingsErrorKey(result.error)}`));
      } catch {
        toast.error(t("errors.unexpected"));
      }
    });
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={pending}
      aria-busy={pending}
      aria-label={t("team.revokeLabel", { email })}
      onClick={revoke}
    >
      {pending ? <Spinner aria-hidden="true" /> : null}
      {t("team.revoke")}
    </Button>
  );
}
