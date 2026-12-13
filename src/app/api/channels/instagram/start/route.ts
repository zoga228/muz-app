/** Начало подключения Instagram: переход на Meta Unified Login. */
import { startInstagram } from "@/server/channels/instagram/oauth-routes";

export function GET(request: Request) {
  return startInstagram(request);
}
