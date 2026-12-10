"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { removeMemberAction } from "@/server/workspaces/actions";
import { settingsErrorKey } from "../_lib/error-key";

/** Удаление участника — только после подтверждения: действие лишает человека доступа. */
export function RemoveMemberButton({
  membershipId,
  name,
}: {
  membershipId: string;
  name: string;
}) {
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await removeMemberAction({ id: membershipId });
        if (result.ok) {
          setOpen(false);
          toast.success(t("team.removed"));
        } else {
          setError(t(`errors.${settingsErrorKey(result.error)}`));
        }
      } catch {
        setError(t("errors.unexpected"));
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={t("team.removeLabel", { name })}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {t("team.remove")}
      </Button>

      <Dialog open={open} onOpenChange={(next) => (pending ? undefined : setOpen(next))}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("team.removeTitle")}</DialogTitle>
            <DialogDescription>{t("team.removeText", { name })}</DialogDescription>
          </DialogHeader>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
              {tCommon("actions.cancel")}
            </Button>
            <Button type="button" variant="destructive" disabled={pending} aria-busy={pending} onClick={confirm}>
              {pending ? <Spinner aria-hidden="true" /> : null}
              {t("team.removeConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
