"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CircleAlertIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { ROUTES } from "@/config/routes";
import { authClient } from "@/lib/auth-client";
import { Notice } from "../_components/notice";
import { authErrorKind, looksLikeEmail } from "../_lib/auth-errors";

export function ForgotPasswordForm({ outboxHint }: { outboxHint: ReactNode }) {
  const t = useTranslations("auth");
  const id = useId();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const address = email.trim();
    setFormError(null);
    if (!looksLikeEmail(address)) {
      setEmailError(t("validation.emailInvalid"));
      return;
    }
    setEmailError(null);

    setPending(true);
    try {
      // Ответ одинаков, есть такой аккаунт или нет.
      const { error } = await authClient.requestPasswordReset({ email: address, redirectTo: ROUTES.resetPassword });
      if (!error) setSent(true);
      else if (authErrorKind(error) === "tooManyAttempts") setFormError(t("errors.tooManyAttempts"));
      else if (authErrorKind(error) === "invalidEmail") setEmailError(t("validation.emailInvalid"));
      else setFormError(t("errors.unexpected"));
    } catch {
      setFormError(t("errors.unexpected"));
    }
    setPending(false);
  }

  if (sent) {
    return (
      <Notice
        title={t("forgot.sentTitle")}
        actions={
          <Button variant="outline" size="lg" onClick={() => setSent(false)}>
            {t("forgot.otherEmail")}
          </Button>
        }
      >
        <p>{t("forgot.sentText", { email: email.trim() })}</p>
        {outboxHint}
      </Notice>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <Field data-invalid={emailError ? true : undefined}>
        <FieldLabel htmlFor={`${id}-email`}>{t("fields.email")}</FieldLabel>
        <Input
          id={`${id}-email`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={t("fields.emailPlaceholder")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? `${id}-email-error` : undefined}
          autoFocus
          required
        />
        {emailError ? <FieldError id={`${id}-email-error`}>{emailError}</FieldError> : null}
      </Field>

      <Button type="submit" size="lg" className="w-full" disabled={pending} aria-busy={pending}>
        {pending ? <Spinner aria-hidden="true" /> : null}
        {t("forgot.submit")}
      </Button>
    </form>
  );
}
