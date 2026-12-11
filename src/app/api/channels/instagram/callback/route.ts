/** Возврат от Instagram после разрешения доступа. */
import { finishInstagram } from "@/server/channels/instagram/oauth-routes";

export function GET(request: Request) {
  return finishInstagram(request);
}
