"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightIcon, CircleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { ROUTES } from "@/config/routes";
import { cx, pillClass } from "./primitives";
import { parseSiteAddress, SITE_ADDRESS_MAX_LENGTH } from "./site-address";

/**
 * Форма «адрес сайта → создать агента». Обычная GET-форма на мастер: без JavaScript уходит как есть,
 * с JavaScript — проверяет адрес и переходит без перезагрузки страницы.
 */
export function SiteForm({
  tone = "default",
  align = "center",
  intro = false,
  className,
}: {
  /** default — на светлом фоне, inverse — на тёмной плитке, hero — на насыщенной панели первого экрана. */
  tone?: "default" | "inverse" | "hero";
  /** Выравнивание подсказки и ошибки под полем. */
  align?: "center" | "start";
  intro?: boolean;
  className?: string;
}) {
  const t = useTranslations("landing.siteForm");
  const router = useRouter();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<"empty" | "invalid" | null>(null);

  const inputId = `${id}-site`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = inputRef.current?.value ?? "";
    const parsed = parseSiteAddress(value);
    if (!parsed.ok) {
      setError(parsed.reason);
      inputRef.current?.focus();
      return;
    }
    setError(null);
    router.push(`${ROUTES.start}?site=${encodeURIComponent(value.trim())}`);
  }

  const quiet =
    tone === "inverse" ? "text-inverse-foreground/75" : tone === "hero" ? "text-hero-muted" : "text-muted-foreground";
  const onDark = tone !== "default";
  const shell =
    tone === "hero"
      ? "sm:border-hero-foreground/25 sm:bg-hero-foreground/10 sm:backdrop-blur-md sm:focus-within:ring-hero-foreground/70"
      : "sm:border-input sm:bg-card sm:focus-within:ring-ring";
  const field =
    tone === "hero"
      ? "border-hero-foreground/25 bg-hero-foreground/10 text-hero-foreground placeholder:text-hero-muted focus-visible:ring-hero-foreground/70"
      : "border-input bg-card text-foreground placeholder:text-muted-foreground focus-visible:ring-ring";

  return (
    <form
      action={ROUTES.start}
      method="get"
      noValidate
      onSubmit={handleSubmit}
      className={cx("flex w-full flex-col gap-3", intro && "hero-intro [--hero-intro-delay:375ms]", className)}
    >
      <label htmlFor={inputId} className="sr-only">
        {t("label")}
      </label>
      <div className={cx("flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-0 sm:rounded-full sm:border sm:p-1.5 sm:focus-within:ring-2", shell)}>
        <input
          ref={inputRef}
          id={inputId}
          name="site"
          type="text"
          inputMode="url"
          autoComplete="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={SITE_ADDRESS_MAX_LENGTH}
          placeholder={t("placeholder")}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${errorId} ${hintId}` : hintId}
          onChange={() => {
            if (error) setError(null);
          }}
          className={cx("h-12 w-full min-w-0 rounded-full border px-5 text-base outline-none focus-visible:ring-2 sm:h-11 sm:w-auto sm:flex-1 sm:border-0 sm:bg-transparent sm:backdrop-blur-none sm:focus-visible:ring-0", field)}
        />
        <button type="submit" className={pillClass(tone === "hero" ? "hero" : "primary", "form", intro ? "hero-intro [--hero-intro-delay:515ms]" : undefined)}>
          {t("submit")}
          <ArrowRightIcon aria-hidden />
        </button>
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className={cx(
            "flex items-start gap-1.5 text-small font-medium",
            align === "center" ? "justify-center" : "justify-start",
            tone === "hero" ? "text-hero-foreground" : tone === "inverse" ? "text-inverse-foreground" : "text-foreground",
          )}
        >
          <CircleAlertIcon
            aria-hidden
            className={cx("mt-0.5 size-4 shrink-0", onDark ? "text-current" : "text-destructive")}
          />
          {t(`errors.${error}`)}
        </p>
      ) : null}

      <p id={hintId} className={cx("text-small text-pretty", align === "center" ? "text-center" : "text-start", quiet)}>
        {t("hint")}
      </p>
    </form>
  );
}
