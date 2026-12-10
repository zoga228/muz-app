"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";

/** Выход с переходом на заданную страницу (полная перезагрузка: сервер увидит, что сессии нет). */
export function SignOutButton({
  redirectTo,
  children,
  variant = "outline",
  size = "lg",
  className,
}: {
  redirectTo: string;
  children: ReactNode;
  variant?: "outline" | "ghost" | "link" | "default";
  size?: "default" | "sm" | "lg";
  className?: string;
}) {
  const [pending, setPending] = useState(false);
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      disabled={pending}
      aria-busy={pending}
      onClick={async () => {
        setPending(true);
        try {
          await authClient.signOut();
        } finally {
          // Даже если запрос не дошёл, страница входа сама разберётся с сессией.
          window.location.assign(redirectTo);
        }
      }}
    >
      {pending ? <Spinner aria-hidden="true" /> : null}
      {children}
    </Button>
  );
}
