"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CircleAlertIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";
import { Notice } from "../_components/notice";
import { PasswordInput } from "../_components/password-input";
import { authErrorKind, looksLikeEmail, MAX_PASSWORD_LENGTH } from "../_lib/auth-errors";
import { loginHref } from "../_lib/next-path";

type Errors = { name?: string; email?: string; password?: string };

export function SignupForm({
  next,
  initialEmail,
  minPasswordLength,
  outboxHint,
}: {
  next: string;
  initialEmail: string;
  minPasswordLength: number;
  outboxHint: ReactNode;
}) {
  const t = useTranslations("auth");
  const id = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const address = email.trim();
    const nextErrors: Errors = {};
    if (name.trim().length === 0) nextErrors.name = t("validation.nameRequired");
    if (!looksLikeEmail(address)) nextErrors.email = t("validation.emailInvalid");
    if (password.length < minPasswordLength) {
      nextErrors.password = t("validation.passwordTooShort", { min: minPasswordLength });
    } else if (password.length > MAX_PASSWORD_LENGTH) {
      nextErrors.password = t("validation.passwordTooLong", { max: MAX_PASSWORD_LENGTH });
    }
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    try {
      // Ответ одинаков для нового и для уже занятого адреса: форма не раскрывает, есть ли аккаунт.
      const { error } = await authClient.signUp.email({
        name: name.trim(),
        email: address,
        password,
        callbackURL: loginHref({ next }),
      });
      if (!error) {
        setPassword("");
        setSent(true);
      } else {
        const kind = authErrorKind(error);
        if (kind === "passwordTooShort") setErrors({ password: t("validation.passwordTooShort", { min: minPasswordLength }) });
        else if (kind === "passwordTooLong") setErrors({ password: t("validation.passwordTooLong", { max: MAX_PASSWORD_LENGTH }) });
        else if (kind === "invalidEmail") setErrors({ email: t("validation.emailInvalid") });
        else if (kind === "tooManyAttempts") setFormError(t("errors.tooManyAttempts"));
        else setFormError(t("errors.unexpected"));
      }
    } catch {
      setFormError(t("errors.unexpected"));
    }
    setPending(false);
  }

  if (sent) {
    return (
      <Notice
        title={t("signup.sentTitle")}
        actions={
          <Button variant="outline" size="lg" onClick={() => setSent(false)}>
            {t("signup.otherEmail")}
          </Button>
        }
      >
        <p>{t("signup.sentText", { email: email.trim() })}</p>
        {outboxHint}
        <p className="text-small">{t("signup.sentExisting")}</p>
      </Notice>
    );
  }

  const ids = {
    name: `${id}-name`,
    email: `${id}-email`,
    password: `${id}-password`,
    passwordHint: `${id}-password-hint`,
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <FieldGroup>
        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor={ids.name}>{t("fields.name")}</FieldLabel>
          <Input
            id={ids.name}
            name="name"
            autoComplete="name"
            placeholder={t("fields.namePlaceholder")}
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${ids.name}-error` : undefined}
            autoFocus
            required
          />
          {errors.name ? <FieldError id={`${ids.name}-error`}>{errors.name}</FieldError> : null}
        </Field>

        <Field data-invalid={errors.email ? true : undefined}>
          <FieldLabel htmlFor={ids.email}>{t("fields.email")}</FieldLabel>
          <Input
            id={ids.email}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={t("fields.emailPlaceholder")}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? `${ids.email}-error` : undefined}
            required
          />
          {errors.email ? <FieldError id={`${ids.email}-error`}>{errors.email}</FieldError> : null}
        </Field>

        <Field data-invalid={errors.password ? true : undefined}>
          <FieldLabel htmlFor={ids.password}>{t("fields.password")}</FieldLabel>
          <PasswordInput
            id={ids.password}
            name="password"
            autoComplete="new-password"
            minLength={minPasswordLength}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? `${ids.password}-error ${ids.passwordHint}` : ids.passwordHint}
            required
          />
          <FieldDescription id={ids.passwordHint}>{t("fields.passwordHint", { min: minPasswordLength })}</FieldDescription>
          {errors.password ? <FieldError id={`${ids.password}-error`}>{errors.password}</FieldError> : null}
        </Field>
      </FieldGroup>

      <Button type="submit" size="lg" className="w-full" disabled={pending} aria-busy={pending}>
        {pending ? <Spinner aria-hidden="true" /> : null}
        {t("signup.submit")}
      </Button>
    </form>
  );
}
