import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ROUTES } from "@/config/routes";
import { getWorkspaceContext, requireUser } from "@/server/auth/session";
import { listPendingInvitationsForUser } from "@/server/workspaces/invitations";
import { WORKSPACE_NAME_MAX, WORKSPACE_NAME_MIN } from "@/server/workspaces/service";
import { AuthCard } from "../_components/auth-card";
import { SignOutButton } from "../_components/sign-out-button";
import { PendingInvitations } from "./pending-invitations";
import { WelcomeForm } from "./welcome-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.welcome");
  return { title: t("metaTitle") };
}

export default async function WelcomePage() {
  const user = await requireUser();
  if (await getWorkspaceContext()) redirect(ROUTES.home);

  const [t, tRoles, invitations] = await Promise.all([
    getTranslations("auth.welcome"),
    getTranslations("common.roles"),
    listPendingInvitationsForUser(user.id),
  ]);

  return (
    <AuthCard
      title={t("title")}
      description={t("description")}
      footer={
        <>
          {t("signedInAs", { email: user.email })}{" "}
          <SignOutButton redirectTo={ROUTES.login} variant="link" size="sm" className="h-auto p-0 align-baseline">
            {t("signOut")}
          </SignOutButton>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {invitations.length > 0 ? (
          <PendingInvitations
            invitations={invitations.map((invitation) => ({
              id: invitation.id,
              workspaceName: invitation.workspaceName,
              line: t("invitationLine", { inviter: invitation.inviterName, role: tRoles(invitation.role) }),
            }))}
          />
        ) : null}
        <WelcomeForm
          askUserName={user.name.trim().length === 0}
          nameMin={WORKSPACE_NAME_MIN}
          nameMax={WORKSPACE_NAME_MAX}
        />
      </div>
    </AuthCard>
  );
}
