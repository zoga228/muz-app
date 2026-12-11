"use client";

/**
 * Подключение WhatsApp кнопкой Meta (Embedded Signup).
 *
 * Окно Meta возвращает два ответа независимо: `code` в обработчик FB.login и id номера с id бизнес-аккаунта
 * в событии `message` от facebook.com. Когда есть оба, они уходят на сервер, где код меняется на токен.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { MessageCircleIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { connectWhatsAppAction } from "@/server/channels/actions";
import { channelErrorKey } from "../_lib/error-key";

type FacebookSdk = {
  init(options: { appId: string; autoLogAppEvents: boolean; xfbml: boolean; version: string }): void;
  login(
    callback: (response: { authResponse?: { code?: string } | null; status?: string }) => void,
    options: Record<string, unknown>,
  ): void;
};

declare global {
  interface Window {
    FB?: FacebookSdk;
    fbAsyncInit?: () => void;
  }
}

const SDK_SRC = "https://connect.facebook.net/en_US/sdk.js";

let sdkPromise: Promise<FacebookSdk> | null = null;

function loadSdk(appId: string, version: string): Promise<FacebookSdk> {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<FacebookSdk>((resolve, reject) => {
    const ready = () => {
      if (!window.FB) return reject(new Error("sdk"));
      window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version });
      resolve(window.FB);
    };
    if (window.FB) return ready();
    window.fbAsyncInit = ready;
    const script = document.createElement("script");
    script.src = SDK_SRC;
    script.async = true;
    script.defer = true;
    script.crossOrigin = "anonymous";
    script.onerror = () => reject(new Error("sdk"));
    document.body.appendChild(script);
  }).catch((error: unknown) => {
    sdkPromise = null;
    throw error;
  });
  return sdkPromise;
}

function isFacebookOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname;
    return host === "facebook.com" || host.endsWith(".facebook.com");
  } catch {
    return false;
  }
}

export function WhatsAppConnectButton({ appId, configId, graphVersion }: { appId: string; configId: string; graphVersion: string }) {
  const t = useTranslations("channels");
  const [phase, setPhase] = useState<"idle" | "opening" | "finishing">("idle");
  const session = useRef<{ code?: string; phoneNumberId?: string; wabaId?: string; done: boolean }>({ done: false });

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (!isFacebookOrigin(event.origin) || typeof event.data !== "string") return;
      let data: { type?: string; event?: string; data?: { phone_number_id?: string; waba_id?: string } };
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      if (data.type !== "WA_EMBEDDED_SIGNUP") return;
      if (data.event === "FINISH" || data.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") {
        session.current.phoneNumberId = data.data?.phone_number_id;
        session.current.wabaId = data.data?.waba_id;
        void finish();
      } else if (data.event === "CANCEL") {
        session.current.done = true;
        setPhase("idle");
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // finish читает только ref и стабильные функции
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function finish() {
    const { code, phoneNumberId, wabaId, done } = session.current;
    if (done || !code || !phoneNumberId || !wabaId) return;
    session.current.done = true;
    setPhase("finishing");
    try {
      const result = await connectWhatsAppAction({ code, phoneNumberId, wabaId });
      if (result.ok) toast.success(t("flash.whatsappConnected"));
      else toast.error(t(`errors.${channelErrorKey(result.error)}`));
    } catch {
      toast.error(t("errors.unexpected"));
    } finally {
      setPhase("idle");
    }
  }

  async function open() {
    session.current = { done: false };
    setPhase("opening");
    let sdk: FacebookSdk;
    try {
      sdk = await loadSdk(appId, graphVersion);
    } catch {
      setPhase("idle");
      toast.error(t("errors.sdk"));
      return;
    }
    sdk.login(
      (response) => {
        const code = response.authResponse?.code;
        if (!code) {
          if (!session.current.done) {
            session.current.done = true;
            setPhase("idle");
            toast.error(t("errors.cancelled"));
          }
          return;
        }
        session.current.code = code;
        void finish();
        // Код есть, а номера нет (окно закрыли до выбора номера) — не висим в ожидании.
        window.setTimeout(() => {
          if (session.current.done) return;
          session.current.done = true;
          setPhase("idle");
          toast.error(t("errors.invalid_state"));
        }, 20_000);
      },
      {
        config_id: configId,
        response_type: "code",
        override_default_response_type: true,
        extras: { setup: {}, sessionInfoVersion: "3" },
      },
    );
  }

  const busy = phase !== "idle";
  return (
    <Button type="button" onClick={open} disabled={busy} aria-busy={busy}>
      {busy ? <Spinner aria-hidden="true" /> : <MessageCircleIcon aria-hidden="true" />}
      {phase === "opening" ? t("connect.opening") : phase === "finishing" ? t("connect.finishing") : t("connect.WHATSAPP")}
    </Button>
  );
}
