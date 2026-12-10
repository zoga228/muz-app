import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { LinkIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";
import { getSessionUser, getWorkspaceContext } from "@/server/auth/session";
import { findActiveInvitationByToken, normalizeEmail } from "@/server/workspaces/invitations";
import { AuthCard } from "../../_components/auth-card";
import { Notice } from "../../_components/notice";
import { SignOutButton } from "../../_components/sign-out-button";
import { loginHref, signupHref } from "../../_lib/next-path";
import { AcceptInvitationForm } from "./accept-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.invite");
  // Секрет в адресе: страницу не индексируем и не отдаём её адрес другим сайтам.
  return { title: t("metaTitle"), referrer: "no-referrer", robots: { index: false, follow: false } };
}

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [t, tRoles, format, invitation, user] = await Promise.all([
    getTranslations("auth.invite"),
    getTranslations("common.roles"),
    getFormatter(),
    findActiveInvitationByToken(token),
    getSessionUser(),
  ]);

  // Нет такого, истекло, отозвано, уже принято — одно нейтральное сообщение:
  // по ответу нельзя понять, существовало ли приглашение и в какой воркспейс.
  if (!invitation) {
    const hasWorkspace = user ? Boolean(await getWorkspaceContext()) : false;
    return (
      <AuthCard title={t("invalidTitle")}>
        <Notice
          icon={LinkIcon}
          actions={
            user ? (
              <Link href={hasWorkspace ? ROUTES.home : ROUTES.welcome} className={buttonVariants({ size: "lg" })}>
                {t("toHome")}
              </Link>
            ) : (
              <>
                <Link href={ROUTES.login} className={buttonVariants({ size: "lg" })}>
                  {t("toLogin")}
                </Link>
                <Link href={ROUTES.landing} className={buttonVariants({ size: "lg", variant: "outline" })}>
                  {t("toSite")}
                </Link>
              </>
            )
          }
        >
          <p>{t("invalidText")}</p>
        </Notice>
      </AuthCard>
    );
  }

  const here = ROUTES.invite(token);
  const sameEmail = user ? normalizeEmail(user.email) === normalizeEmail(invitation.email) : false;

  return (
    <AuthCard title={t("title")}>
      <div className="flex flex-col gap-6">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg bg-muted p-4 text-body">
          <dt className="text-muted-foreground">{t("workspace")}</dt>
          <dd className="min-w-0 font-medium break-words">{invitation.workspaceName}</dd>
          <dt className="text-muted-foreground">{t("inviter")}</dt>
          <dd className="min-w-0 break-words">{invitation.inviterName}</dd>
          <dt className="text-muted-foreground">{t("role")}</dt>
          <dd>{tRoles(invitation.role)}</dd>
          <dt className="text-muted-foreground">{t("forEmail")}</dt>
          <dd className="min-w-0 break-all">{invitation.email}</dd>
          <dt className="text-muted-foreground">{t("expires")}</dt>
          <dd className="tabular-nums">{format.dateTime(invitation.expiresAt, { dateStyle: "long", timeStyle: "short" })}</dd>
        </dl>

        {!user ? (
          <div className="flex flex-col gap-3">
            <p className="text-body text-pretty text-muted-foreground">{t("guestText", { email: invitation.email })}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link
                href={loginHref({ next: here, email: invitation.email })}
                className={buttonVariants({ size: "lg", className: "flex-1" })}
              >
                {t("login")}
              </Link>
              <Link
                href={signupHref({ next: here, email: invitation.email })}
                className={buttonVariants({ size: "lg", variant: "outline", className: "flex-1" })}
              >
                {t("signup")}
              </Link>
            </div>
          </div>
        ) : sameEmail ? (
          <AcceptInvitationForm
            token={token}
            hint={t("acceptHint", { email: user.email })}
          />
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="text-h3">{t("mismatchTitle")}</h2>
              <p className="text-body text-pretty text-muted-foreground">
                {t("mismatchText", { current: user.email, invited: invitation.email })}
              </p>
            </div>
            <SignOutButton
              redirectTo={loginHref({ next: here, email: invitation.email })}
              variant="default"
              className="w-full"
            >
              {t("switchAccount")}
            </SignOutButton>
          </div>
        )}
      </div>
    </AuthCard>
  );
}
