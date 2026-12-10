"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CircleAlertIcon, MailWarningIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ROUTES } from "@/config/routes";
import { authClient } from "@/lib/auth-client";
import { authLinkClass } from "../_components/auth-card";
import { Notice } from "../_components/notice";
import { PasswordInput } from "../_components/password-input";
import { authErrorKind, looksLikeEmail } from "../_lib/auth-errors";
import { loginHref } from "../_lib/next-path";

type Method = "password" | "link";
type View = "form" | "linkSent" | "unverified";

export function LoginForm({
  next,
  initialEmail,
  initialMethod,
  linkFailed,
  outboxHint,
}: {
  next: string;
  initialEmail: string;
  initialMethod: Method;
  linkFailed: boolean;
  /** Подсказка «почта не подключена» — готовится на сервере, здесь только показывается. */
  outboxHint: ReactNode;
}) {
  const t = useTranslations("auth");
  const id = useId();
  const [method, setMethod] = useState<Method>(initialMethod);
  const [view, setView] = useState<View>("form");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(linkFailed ? t("login.linkFailed") : null);
  const [pending, setPending] = useState(false);

  // Ссылки из писем возвращают на страницу входа: уже вошедшего она отправит дальше,
  // а при ошибке покажет, что ссылка не сработала.
  const emailCallback = loginHref({ next });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const address = email.trim();
    const nextErrors: typeof errors = {};
    if (!looksLikeEmail(address)) nextErrors.email = t("validation.emailInvalid");
    if (method === "password" && password.length === 0) nextErrors.password = t("validation.passwordRequired");
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    try {
      if (method === "password") {
        const { data, error } = await authClient.signIn.email({ email: address, password, callbackURL: emailCallback });
        if (!error) {
          // Клиент входа сам переходит по callbackURL; запасной переход — если он этого не сделал.
          if (!data?.redirect) window.location.assign(next);
          return;
        }
        const kind = authErrorKind(error);
        if (kind === "emailNotVerified") setView("unverified");
        else if (kind === "invalidCredentials") setFormError(t("login.invalidCredentials"));
        else if (kind === "invalidEmail") setErrors({ email: t("validation.emailInvalid") });
        else if (kind === "tooManyAttempts") setFormError(t("errors.tooManyAttempts"));
        else setFormError(t("errors.unexpected"));
      } else {
        const { error } = await authClient.signIn.magicLink({
          email: address,
          callbackURL: next,
          errorCallbackURL: loginHref({ next, method: "link" }),
        });
        if (!error) setView("linkSent");
        else if (authErrorKind(error) === "tooManyAttempts") setFormError(t("errors.tooManyAttempts"));
        else if (authErrorKind(error) === "invalidEmail") setErrors({ email: t("validation.emailInvalid") });
        else setFormError(t("errors.unexpected"));
      }
    } catch {
      setFormError(t("errors.unexpected"));
    }
    setPending(false);
  }

  if (view !== "form") {
    const sent = view === "linkSent";
    return (
      <Notice
        icon={sent ? undefined : MailWarningIcon}
        title={sent ? t("login.linkSentTitle") : t("login.unverifiedTitle")}
        actions={
          <Button
            variant="outline"
            size="lg"
            onClick={() => {
              setView("form");
              setPassword("");
            }}
          >
            {sent ? t("login.otherEmail") : t("login.backToForm")}
          </Button>
        }
      >
        <p>{sent ? t("login.linkSentText", { email: email.trim() }) : t("login.unverifiedText", { email: email.trim() })}</p>
        {outboxHint}
      </Notice>
    );
  }

  const emailErrorId = `${id}-email-error`;
  const passwordErrorId = `${id}-password-error`;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <Tabs
        className="gap-5"
        value={method}
        onValueChange={(value) => {
          setMethod(value === "link" ? "link" : "password");
          setErrors({});
          setFormError(null);
        }}
      >
        <TabsList aria-label={t("login.methodLabel")} className="h-10 w-full rounded-full">
          <TabsTrigger value="password" className="rounded-full">
            {t("login.methodPassword")}
          </TabsTrigger>
          <TabsTrigger value="link" className="rounded-full">
            {t("login.methodLink")}
          </TabsTrigger>
        </TabsList>

        {/* Одна панель на оба способа: поле почты общее и при переключении не теряет введённое. */}
        <TabsContent value={method} className="flex flex-col gap-5">
          {formError ? (
            <Alert variant="destructive">
              <CircleAlertIcon aria-hidden="true" />
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Field data-invalid={errors.email ? true : undefined}>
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
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? emailErrorId : undefined}
                autoFocus={!initialEmail}
                required
              />
              {errors.email ? <FieldError id={emailErrorId}>{errors.email}</FieldError> : null}
            </Field>

            {method === "password" ? (
              <Field data-invalid={errors.password ? true : undefined}>
                <div className="flex items-baseline justify-between gap-3">
                  <FieldLabel htmlFor={`${id}-password`}>{t("fields.password")}</FieldLabel>
                  <Link href={ROUTES.forgotPassword} className={`${authLinkClass} text-small font-normal`}>
                    {t("login.forgot")}
                  </Link>
                </div>
                <PasswordInput
                  id={`${id}-password`}
                  name="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-invalid={errors.password ? true : undefined}
                  aria-describedby={errors.password ? passwordErrorId : undefined}
                  autoFocus={Boolean(initialEmail)}
                  required
                />
                {errors.password ? <FieldError id={passwordErrorId}>{errors.password}</FieldError> : null}
              </Field>
            ) : (
              <FieldDescription>{t("login.linkHint")}</FieldDescription>
            )}
          </FieldGroup>
        </TabsContent>
      </Tabs>

      <Button type="submit" size="lg" className="w-full" disabled={pending} aria-busy={pending}>
        {pending ? <Spinner aria-hidden="true" /> : null}
        {method === "password" ? t("login.submitPassword") : t("login.submitLink")}
      </Button>
    </form>
  );
}
