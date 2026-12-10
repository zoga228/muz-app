"use client";

import { useActionState, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { CircleAlertIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { createWorkspaceAction } from "@/server/workspaces/actions";
import type { FormState } from "@/server/workspaces/action-types";

export function WelcomeForm({
  askUserName,
  nameMin,
  nameMax,
}: {
  /** Вошедшие по ссылке ещё не представились — спрашиваем имя здесь же. */
  askUserName: boolean;
  nameMin: number;
  nameMax: number;
}) {
  const t = useTranslations("auth");
  const id = useId();
  const [state, formAction, pending] = useActionState<FormState, FormData>(createWorkspaceAction, null);
  const [errors, setErrors] = useState<{ name?: string; userName?: string }>({});
  // Поля управляемые: после ответа сервера с ошибкой введённое не пропадает.
  const [name, setName] = useState("");
  const [userName, setUserName] = useState("");

  // Проверка до отправки: то же правило, что на сервере, но ответ приходит сразу.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const trimmed = name.trim();
    const nextErrors: typeof errors = {};
    if (trimmed.length < nameMin || trimmed.length > nameMax) {
      nextErrors.name = t("validation.businessNameLength", { min: nameMin, max: nameMax });
    }
    if (askUserName && userName.trim().length === 0) {
      nextErrors.userName = t("validation.nameRequired");
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) event.preventDefault();
  }

  const serverError =
    state?.error === "validation" || state?.error === "invalid_name"
      ? t("validation.businessNameLength", { min: nameMin, max: nameMax })
      : state
        ? t("errors.unexpected")
        : null;

  return (
    <form action={formAction} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {serverError ? (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      ) : null}

      <FieldGroup>
        {askUserName ? (
          <Field data-invalid={errors.userName ? true : undefined}>
            <FieldLabel htmlFor={`${id}-user`}>{t("fields.name")}</FieldLabel>
            <Input
              id={`${id}-user`}
              name="userName"
              autoComplete="name"
              placeholder={t("fields.namePlaceholder")}
              maxLength={80}
              value={userName}
              onChange={(event) => setUserName(event.target.value)}
              aria-invalid={errors.userName ? true : undefined}
              aria-describedby={errors.userName ? `${id}-user-error` : undefined}
              autoFocus
              required
            />
            {errors.userName ? <FieldError id={`${id}-user-error`}>{errors.userName}</FieldError> : null}
          </Field>
        ) : null}

        <Field data-invalid={errors.name ? true : undefined}>
          <FieldLabel htmlFor={`${id}-name`}>{t("fields.businessName")}</FieldLabel>
          <Input
            id={`${id}-name`}
            name="name"
            autoComplete="organization"
            placeholder={t("fields.businessNamePlaceholder")}
            maxLength={nameMax}
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${id}-name-error ${id}-name-hint` : `${id}-name-hint`}
            autoFocus={!askUserName}
            required
          />
          <FieldDescription id={`${id}-name-hint`}>{t("fields.businessNameHint")}</FieldDescription>
          {errors.name ? <FieldError id={`${id}-name-error`}>{errors.name}</FieldError> : null}
        </Field>
      </FieldGroup>

      <Button type="submit" size="lg" className="w-full" disabled={pending} aria-busy={pending}>
        {pending ? <Spinner aria-hidden="true" /> : null}
        {t("welcome.submit")}
      </Button>
    </form>
  );
}
