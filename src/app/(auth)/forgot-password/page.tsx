import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ROUTES } from "@/config/routes";
import { AuthCard, authLinkClass } from "../_components/auth-card";
import { OutboxHint } from "../_components/outbox-hint";
import { ForgotPasswordForm } from "./forgot-password-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.forgot");
  return { title: t("metaTitle") };
}

export default async function ForgotPasswordPage() {
  const t = await getTranslations("auth.forgot");
  return (
    <AuthCard
      title={t("title")}
      description={t("description")}
      footer={
        <Link href={ROUTES.login} className={authLinkClass}>
          {t("backToLogin")}
        </Link>
      }
    >
      <ForgotPasswordForm outboxHint={<OutboxHint />} />
    </AuthCard>
  );
}
