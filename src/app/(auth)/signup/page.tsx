import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BRAND_NAME } from "@/config/brand";
import { MIN_PASSWORD_LENGTH } from "@/server/auth/auth";
import { getSessionUser } from "@/server/auth/session";
import { AuthCard, authLinkClass } from "../_components/auth-card";
import { OutboxHint } from "../_components/outbox-hint";
import { firstParam, loginHref, postLoginPath } from "../_lib/next-path";
import { SignupForm } from "./signup-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.signup");
  return { title: t("metaTitle") };
}

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = postLoginPath(firstParam(params.next));
  if (await getSessionUser()) redirect(next);

  const t = await getTranslations("auth.signup");
  const email = firstParam(params.email)?.slice(0, 254) ?? "";

  return (
    <AuthCard
      title={t("title", { brand: BRAND_NAME })}
      description={t("description")}
      footer={
        <>
          {t("haveAccount")}{" "}
          <Link href={loginHref({ next, email })} className={authLinkClass}>
            {t("toLogin")}
          </Link>
        </>
      }
    >
      <SignupForm
        next={next}
        initialEmail={email}
        minPasswordLength={MIN_PASSWORD_LENGTH}
        outboxHint={<OutboxHint />}
      />
    </AuthCard>
  );
}
