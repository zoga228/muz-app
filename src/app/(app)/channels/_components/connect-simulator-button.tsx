"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { FlaskConicalIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { connectSimulatorAction } from "@/server/channels/actions";
import type { ChannelTypeName } from "@/server/channels/types";
import { channelErrorKey } from "../_lib/error-key";

export function ConnectSimulatorButton({ type, variant }: { type: ChannelTypeName; variant: "default" | "outline" }) {
  const t = useTranslations("channels");
  const [pending, startTransition] = useTransition();

  function connect() {
    startTransition(async () => {
      try {
        const result = await connectSimulatorAction({ type });
        if (!result.ok) toast.error(t(`errors.${channelErrorKey(result.error)}`));
      } catch {
        toast.error(t("errors.unexpected"));
      }
    });
  }

  return (
    <Button type="button" variant={variant} onClick={connect} disabled={pending} aria-busy={pending}>
      {pending ? <Spinner aria-hidden="true" /> : <FlaskConicalIcon aria-hidden="true" />}
      {t("connect.simulator")}
    </Button>
  );
}
