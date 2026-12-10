/** Вебхук Instagram API (вход через Instagram). Логика — в `src/server/channels/webhook-route.ts`. */
import { receiveWebhook, verifyWebhookSubscription } from "@/server/channels/webhook-route";

export function GET(request: Request) {
  return verifyWebhookSubscription(request);
}

export function POST(request: Request) {
  return receiveWebhook("INSTAGRAM", request);
}
