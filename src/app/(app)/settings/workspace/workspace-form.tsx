"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CircleAlertIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { updateWorkspaceAction } from "@/server/workspaces/actions";
import { settingsErrorKey } from "../_lib/error-key";

export function WorkspaceForm({
  initialName,
  initialTimeZone,
  timeZones,
  nameMin,
  nameMax,
}: {
  initialName: string;
  initialTimeZone: string;
  timeZones: Array<{ value: string; label: string }>;
  nameMin: number;
  nameMax: number;
}) {
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");
  const id = useId();
  const [name, setName] = useState(initialName);
  const [timeZone, setTimeZone] = useState(initialTimeZone);
  // С чем сравнивать «изменено ли»: после сохранения — уже с сохранённым.
  const [saved, setSaved] = useState({ name: initialName, timeZone: initialTimeZone });
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const dirty = name.trim() !== saved.name || timeZone !== saved.timeZone;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const trimmed = name.trim();
    setFormError(null);
    if (trimmed.length < nameMin || trimmed.length > nameMax) {
      setNameError(t("errors.invalid_name"));
      return;
    }
    setNameError(null);
    startTransition(async () => {
      try {
        const result = await updateWorkspaceAction({ name: trimmed, timezone: timeZone });
        if (result.ok) {
          setSaved({ name: trimmed, timeZone });
          setName(trimmed);
          toast.success(t("workspace.saved"));
        } else if (result.error === "invalid_name") {
          setNameError(t("errors.invalid_name"));
        } else {
          setFormError(t(`errors.${settingsErrorKey(result.error)}`));
        }
      } catch {
        setFormError(t("errors.unexpected"));
      }
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5 border-t border-border pt-5">
      {formError ? (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <FieldGroup>
        <Field data-invalid={nameError ? true : undefined}>
          <FieldLabel htmlFor={`${id}-name`}>{t("workspace.nameLabel")}</FieldLabel>
          <Input
            id={`${id}-name`}
            name="name"
            autoComplete="organization"
            maxLength={nameMax}
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? `${id}-name-error ${id}-name-hint` : `${id}-name-hint`}
            className="max-w-md"
            required
          />
          <FieldDescription id={`${id}-name-hint`}>{t("workspace.nameHint", { min: nameMin, max: nameMax })}</FieldDescription>
          {nameError ? <FieldError id={`${id}-name-error`}>{nameError}</FieldError> : null}
        </Field>

        <Field>
          <FieldLabel htmlFor={`${id}-timezone`}>{t("workspace.timezoneLabel")}</FieldLabel>
          <Select
            items={timeZones}
            value={timeZone}
            onValueChange={(value) => {
              if (typeof value === "string") setTimeZone(value);
            }}
          >
            <SelectTrigger id={`${id}-timezone`} aria-describedby={`${id}-timezone-hint`} className="w-full max-w-md">
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} className="max-h-72">
              {timeZones.map((zone) => (
                <SelectItem key={zone.value} value={zone.value}>
                  {zone.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription id={`${id}-timezone-hint`}>{t("workspace.timezoneHint")}</FieldDescription>
        </Field>
      </FieldGroup>

      <div>
        <Button type="submit" disabled={pending || !dirty} aria-busy={pending}>
          {pending ? <Spinner aria-hidden="true" /> : null}
          {tCommon("actions.save")}
        </Button>
      </div>
    </form>
  );
}
