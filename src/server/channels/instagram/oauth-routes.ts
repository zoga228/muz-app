/**
 * Адреса подключения Instagram: `/api/channels/instagram/start` и `/callback`.
 *
 * Состояние (`state`) — случайная строка в httpOnly-cookie вместе с id воркспейса: возврат от Instagram
 * принимается, только если он пришёл в тот же браузер и в тот же воркспейс, откуда начали.
 */
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ROUTES } from "@/config/routes";
import { ForbiddenError } from "@/server/auth/permissions";
import { requirePermission } from "@/server/auth/session";
import { generateToken } from "@/server/crypto/tokens";
import { isChannelError } from "../errors";
import { connectInstagram, instagramAuthorizeUrl } from "./connect";

const STATE_COOKIE = "muz_ig_state";
const STATE_SECONDS = 10 * 60;

function back(request: Request, params: Record<string, string>): NextResponse {
  const url = new URL(ROUTES.channels, request.url);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return NextResponse.redirect(url);
}

async function owner() {
  try {
    return await requirePermission("channels.manage");
  } catch (error) {
    if (error instanceof ForbiddenError) return null;
    throw error;
  }
}

export async function startInstagram(request: Request): Promise<Response> {
  const ctx = await owner();
  if (!ctx) return new Response("not found", { status: 404 });
  const state = generateToken(24);
  let target: string;
  try {
    target = instagramAuthorizeUrl(state);
  } catch (error) {
    if (isChannelError(error)) return back(request, { error: error.code });
    throw error;
  }
  const response = NextResponse.redirect(target);
  response.cookies.set(STATE_COOKIE, `${state}.${ctx.workspace.id}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:",
    path: "/api/channels/instagram",
    maxAge: STATE_SECONDS,
  });
  return response;
}

export async function finishInstagram(request: Request): Promise<Response> {
  const ctx = await owner();
  if (!ctx) return new Response("not found", { status: 404 });

  const params = new URL(request.url).searchParams;
  const store = await cookies();
  const saved = store.get(STATE_COOKIE)?.value ?? "";
  store.delete({ name: STATE_COOKIE, path: "/api/channels/instagram" });

  if (params.get("error")) return back(request, { error: "cancelled" });
  const [state, workspaceId] = saved.split(".");
  if (!state || state !== params.get("state") || workspaceId !== ctx.workspace.id) {
    return back(request, { error: "invalid_state" });
  }
  const code = params.get("code");
  if (!code) return back(request, { error: "invalid_state" });

  try {
    await connectInstagram({ workspaceId: ctx.workspace.id, actorUserId: ctx.user.id, code });
  } catch (error) {
    if (isChannelError(error)) {
      if (error.code === "meta_failed") console.error("Подключение Instagram: ошибка Meta:", error.message);
      return back(request, { error: error.code });
    }
    console.error("Подключение Instagram завершилось ошибкой", error);
    return back(request, { error: "unexpected" });
  }
  return back(request, { connected: "instagram" });
}
