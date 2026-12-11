"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { disconnectChannelAction } from "@/server/channels/actions";
import { channelErrorKey } from "../_lib/error-key";

/** Отключение — только после подтверждения: перестают приходить сообщения клиентов. */
export function DisconnectButton({ channelId, name }: { channelId: string; name: string }) {
  const t = useTranslations("channels");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await disconnectChannelAction({ channelId });
        if (result.ok) {
          setOpen(false);
          toast.success(t("disconnect.done"));
        } else {
          setError(t(`errors.${channelErrorKey(result.error)}`));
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
        aria-label={t("disconnect.label", { name })}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {t("disconnect.button")}
      </Button>
      <Dialog open={open} onOpenChange={(next) => (pending ? undefined : setOpen(next))}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("disconnect.title", { name })}</DialogTitle>
            <DialogDescription>{t("disconnect.text")}</DialogDescription>
          </DialogHeader>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              {t("disconnect.cancel")}
            </Button>
            <Button type="button" variant="destructive" onClick={confirm} disabled={pending} aria-busy={pending}>
              {pending ? <Spinner aria-hidden="true" /> : null}
              {t("disconnect.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
