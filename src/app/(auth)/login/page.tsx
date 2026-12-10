import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BRAND_NAME } from "@/config/brand";
import { getSessionUser } from "@/server/auth/session";
import { AuthCard, authLinkClass } from "../_components/auth-card";
import { OutboxHint } from "../_components/outbox-hint";
import { firstParam, postLoginPath, signupHref } from "../_lib/next-path";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.login");
  return { title: t("metaTitle") };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = postLoginPath(firstParam(params.next));
  // Уже вошли — сюда же приводят ссылки из писем после подтверждения почты.
  if (await getSessionUser()) redirect(next);

  const t = await getTranslations("auth.login");
  const email = firstParam(params.email)?.slice(0, 254) ?? "";

  return (
    <AuthCard
      title={t("title", { brand: BRAND_NAME })}
      description={t("description")}
      footer={
        <>
          {t("noAccount")}{" "}
          <Link href={signupHref({ next, email })} className={authLinkClass}>
            {t("toSignup")}
          </Link>
        </>
      }
    >
      <LoginForm
        next={next}
        initialEmail={email}
        initialMethod={firstParam(params.method) === "link" ? "link" : "password"}
        // Ссылка из письма не сработала: библиотека входа возвращает сюда с параметром error.
        linkFailed={Boolean(firstParam(params.error))}
        outboxHint={<OutboxHint />}
      />
    </AuthCard>
  );
}
