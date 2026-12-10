/**
 * Общий код адресов вебхуков `/api/webhooks/whatsapp` и `/api/webhooks/instagram`.
 *
 * GET — проверка адреса при настройке в Meta: отвечаем `hub.challenge`, если `hub.verify_token` совпал.
 * POST — подпись → запись событий → задачи. Meta ждёт ответ 200 быстро; после ответа тот же
 * процесс сразу выполняет поставленные задачи (на Vercel воркера нет, локально их заберёт и воркер).
 */
import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { env } from "@/config/env";
import { ingestWebhook } from "./ingest";
import { drainInbound } from "./service";
import { SIGNATURE_HEADER } from "./signature";
import type { ChannelTypeName } from "./types";

function sameString(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

export function verifyWebhookSubscription(request: Request): Response {
  const params = new URL(request.url).searchParams;
  const expected = env().META_WEBHOOK_VERIFY_TOKEN;
  const token = params.get("hub.verify_token") ?? "";
  const challenge = params.get("hub.challenge") ?? "";
  if (params.get("hub.mode") === "subscribe" && expected && sameString(token, expected) && /^[\w-]{1,200}$/.test(challenge)) {
    return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
  }
  return new Response("forbidden", { status: 403 });
}

export async function receiveWebhook(type: ChannelTypeName, request: Request): Promise<Response> {
  const body = await request.text();
  const result = await ingestWebhook(type, body, request.headers.get(SIGNATURE_HEADER));
  if (!result.ok) {
    const status = result.reason === "signature" ? 401 : result.reason === "too_large" ? 413 : 400;
    return new Response(result.reason, { status });
  }
  if (result.accepted > 0) {
    after(async () => {
      try {
        await drainInbound(result.accepted + 5);
      } catch (error) {
        // Задачи остались в очереди: их выполнит воркер или следующий вебхук.
        console.error(`[webhook] ${type}: не удалось сразу обработать события`, error);
      }
    });
  }
  return Response.json({ ok: true });
}
