import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LinkIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";
import { MIN_PASSWORD_LENGTH } from "@/server/auth/auth";
import { AuthCard } from "../_components/auth-card";
import { Notice } from "../_components/notice";
import { firstParam } from "../_lib/next-path";
import { ResetPasswordForm } from "./reset-password-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.reset");
  // Секрет из ссылки не должен утекать на другие сайты через заголовок Referer.
  return { title: t("metaTitle"), referrer: "no-referrer", robots: { index: false } };
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const t = await getTranslations("auth.reset");
  const token = firstParam(params.token);
  // Библиотека входа возвращает сюда с ?error=INVALID_TOKEN, если ссылка устарела.
  const expired = Boolean(firstParam(params.error)) || !token;

  const expiredNotice = (
    <Notice
      icon={LinkIcon}
      actions={
        <Link href={ROUTES.forgotPassword} className={buttonVariants({ size: "lg" })}>
          {t("requestAgain")}
        </Link>
      }
    >
      <p>{t("expiredText")}</p>
    </Notice>
  );

  if (expired) {
    return <AuthCard title={t("expiredTitle")}>{expiredNotice}</AuthCard>;
  }

  return (
    <AuthCard title={t("title")} description={t("description")}>
      <ResetPasswordForm token={token} minPasswordLength={MIN_PASSWORD_LENGTH} expiredNotice={expiredNotice} />
    </AuthCard>
  );
}
