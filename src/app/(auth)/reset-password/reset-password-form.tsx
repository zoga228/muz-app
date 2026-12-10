"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { ROUTES } from "@/config/routes";
import { authClient } from "@/lib/auth-client";
import { Notice } from "../_components/notice";
import { PasswordInput } from "../_components/password-input";
import { authErrorKind, MAX_PASSWORD_LENGTH } from "../_lib/auth-errors";

export function ResetPasswordForm({
  token,
  minPasswordLength,
  expiredNotice,
}: {
  token: string;
  minPasswordLength: number;
  /** Экран «ссылка больше не работает» — показываем, если сервер отверг ссылку при сохранении. */
  expiredNotice: ReactNode;
}) {
  const t = useTranslations("auth");
  const id = useId();
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [view, setView] = useState<"form" | "done" | "expired">("form");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFormError(null);
    if (password.length < minPasswordLength) {
      setPasswordError(t("validation.passwordTooShort", { min: minPasswordLength }));
      return;
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      setPasswordError(t("validation.passwordTooLong", { max: MAX_PASSWORD_LENGTH }));
      return;
    }
    setPasswordError(null);

    setPending(true);
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token });
      if (!error) {
        setPassword("");
        setView("done");
      } else {
        const kind = authErrorKind(error);
        if (kind === "invalidToken") setView("expired");
        else if (kind === "passwordTooShort") setPasswordError(t("validation.passwordTooShort", { min: minPasswordLength }));
        else if (kind === "passwordTooLong") setPasswordError(t("validation.passwordTooLong", { max: MAX_PASSWORD_LENGTH }));
        else if (kind === "tooManyAttempts") setFormError(t("errors.tooManyAttempts"));
        else setFormError(t("errors.unexpected"));
      }
    } catch {
      setFormError(t("errors.unexpected"));
    }
    setPending(false);
  }

  if (view === "expired") return <>{expiredNotice}</>;

  if (view === "done") {
    return (
      <Notice
        icon={CircleCheckIcon}
        title={t("reset.doneTitle")}
        actions={
          <Link href={ROUTES.login} className={buttonVariants({ size: "lg" })}>
            {t("reset.toLogin")}
          </Link>
        }
      >
        <p>{t("reset.doneText")}</p>
      </Notice>
    );
  }

  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <Field data-invalid={passwordError ? true : undefined}>
        <FieldLabel htmlFor={`${id}-password`}>{t("fields.newPassword")}</FieldLabel>
        <PasswordInput
          id={`${id}-password`}
          name="new-password"
          autoComplete="new-password"
          minLength={minPasswordLength}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={passwordError ? true : undefined}
          aria-describedby={passwordError ? `${errorId} ${hintId}` : hintId}
          autoFocus
          required
        />
        <FieldDescription id={hintId}>{t("fields.passwordHint", { min: minPasswordLength })}</FieldDescription>
        {passwordError ? <FieldError id={errorId}>{passwordError}</FieldError> : null}
      </Field>

      <Button type="submit" size="lg" className="w-full" disabled={pending} aria-busy={pending}>
        {pending ? <Spinner aria-hidden="true" /> : null}
        {t("reset.submit")}
      </Button>
    </form>
  );
}
