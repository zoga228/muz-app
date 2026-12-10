"use client";

import { useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CheckIcon, CopyIcon, UserPlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { inviteMemberAction } from "@/server/workspaces/actions";
import type { CreatedInvitation } from "@/server/workspaces/action-types";
import { settingsErrorKey } from "../_lib/error-key";

export function InviteForm({ roleLabel, outboxHint }: { roleLabel: string; outboxHint: ReactNode }) {
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");
  const id = useId();
  const linkRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedInvitation | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError(t("errors.invalid_email"));
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const result = await inviteMemberAction({ email: address });
        if (result.ok) {
          setCreated(result.data);
          setCopyState("idle");
          setDialogOpen(true);
          setEmail("");
        } else {
          setError(t(`errors.${settingsErrorKey(result.error)}`));
        }
      } catch {
        setError(t("errors.unexpected"));
      }
    });
  }

  async function copyLink() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.url);
      setCopyState("copied");
    } catch {
      // Буфер обмена недоступен (старый браузер, страница не по https): выделяем ссылку для ручного копирования.
      linkRef.current?.select();
      setCopyState("failed");
    }
  }

  return (
    <>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field data-invalid={error ? true : undefined} className="flex-1">
            <FieldLabel htmlFor={`${id}-email`}>{t("team.emailLabel")}</FieldLabel>
            <Input
              id={`${id}-email`}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t("team.emailPlaceholder")}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-email-error ${id}-role` : `${id}-role`}
              required
            />
          </Field>
          <Button type="submit" disabled={pending} aria-busy={pending} className="sm:w-auto">
            {pending ? <Spinner aria-hidden="true" /> : <UserPlusIcon aria-hidden="true" />}
            {t("team.submit")}
          </Button>
        </div>
        {error ? <FieldError id={`${id}-email-error`}>{error}</FieldError> : null}
        <FieldDescription id={`${id}-role`}>
          {t("team.roleLabel")}: {roleLabel}
        </FieldDescription>
      </form>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent showCloseButton={false} className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("team.linkTitle")}</DialogTitle>
            <DialogDescription>
              {created
                ? created.emailSent
                  ? t("team.linkSentText", { email: created.email })
                  : t("team.linkNotSentText", { email: created.email })
                : null}
            </DialogDescription>
          </DialogHeader>

          {created?.emailSent ? outboxHint : null}

          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-link`} className="text-sm font-medium text-foreground">
              {t("team.linkLabel")}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                ref={linkRef}
                id={`${id}-link`}
                readOnly
                value={created?.url ?? ""}
                onFocus={(event) => event.currentTarget.select()}
                className="min-w-0 flex-1 font-mono text-xs md:text-xs"
              />
              <Button type="button" variant="outline" onClick={copyLink} className="shrink-0">
                {copyState === "copied" ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
                {copyState === "copied" ? tCommon("actions.copied") : tCommon("actions.copy")}
              </Button>
            </div>
            <p className="text-sm text-pretty text-muted-foreground" role="status">
              {copyState === "failed" ? t("team.copyFailed") : t("team.linkOnce")}
            </p>
          </div>

          <DialogFooter>
            <Button type="button" onClick={() => setDialogOpen(false)}>
              {t("team.done")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
