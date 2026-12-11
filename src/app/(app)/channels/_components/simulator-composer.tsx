"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { SendIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ROUTES } from "@/config/routes";
import { sendSimulatedMessageAction } from "@/server/channels/actions";
import { channelErrorKey } from "../_lib/error-key";

/** Сообщение «от клиента» в канал-симулятор: проходит через настоящий вебхук и появляется в инбоксе. */
export function SimulatorComposer({ channelId }: { channelId: string }) {
  const t = useTranslations("channels");
  const id = useId();
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const clientName = name.trim() || t("simulator.namePlaceholder");
    if (!text.trim()) {
      setError(t("errors.validation"));
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const result = await sendSimulatedMessageAction({ channelId, name: clientName, text });
        if (result.ok) {
          setText("");
          toast.success(t("simulator.sent"), {
            action: { label: t("simulator.openInbox"), onClick: () => window.location.assign(ROUTES.inbox) },
          });
        } else {
          setError(t(`errors.${channelErrorKey(result.error)}`));
        }
      } catch {
        setError(t("errors.unexpected"));
      }
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-card bg-muted p-4">
      <h3 id={`${id}-title`} className="text-sm font-medium text-foreground">
        {t("simulator.title")}
      </h3>
      <Field>
        <FieldLabel htmlFor={`${id}-name`}>{t("simulator.name")}</FieldLabel>
        <Input
          id={`${id}-name`}
          value={name}
          maxLength={60}
          autoComplete="off"
          placeholder={t("simulator.namePlaceholder")}
          onChange={(event) => setName(event.target.value)}
          className="bg-background"
        />
      </Field>
      <Field data-invalid={error ? true : undefined}>
        <FieldLabel htmlFor={`${id}-text`}>{t("simulator.text")}</FieldLabel>
        <Textarea
          id={`${id}-text`}
          value={text}
          maxLength={1000}
          rows={2}
          placeholder={t("simulator.textPlaceholder")}
          onChange={(event) => setText(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="bg-background"
        />
        {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending} aria-busy={pending}>
          {pending ? <Spinner aria-hidden="true" /> : <SendIcon aria-hidden="true" />}
          {t("simulator.send")}
        </Button>
        <Link href={ROUTES.inbox} className="text-sm text-primary underline-offset-4 hover:underline focus-visible:focus-ring">
          {t("simulator.openInbox")}
        </Link>
      </div>
    </form>
  );
}
