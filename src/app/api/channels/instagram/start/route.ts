/** Начало подключения Instagram: переход на instagram.com. */
import { startInstagram } from "@/server/channels/instagram/oauth-routes";

export function GET(request: Request) {
  return startInstagram(request);
}
