"use client";

/**
 * Клиент входа для форм в браузере: `authClient.signIn.email(...)`, `authClient.signUp.email(...)`,
 * `authClient.signIn.magicLink(...)`, `authClient.requestPasswordReset(...)`, `authClient.signOut()`.
 */
import { createAuthClient } from "better-auth/react";
import { magicLinkClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  plugins: [magicLinkClient()],
});
