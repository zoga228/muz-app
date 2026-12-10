/**
 * Быстрая проверка входа до отрисовки страницы (Next.js 16: `proxy.ts` вместо `middleware.ts`).
 *
 * Проверка оптимистичная — только «есть ли cookie сессии», без похода в базу:
 *   - раздел кабинета без cookie → страница входа с возвратом на исходный адрес;
 *   - вход или регистрация с cookie → в кабинет.
 * Это удобство, а не защита: настоящую проверку сессии и прав делает каждая страница
 * и каждое серверное действие (`requireWorkspace`, `requirePermission`).
 */
import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { postLoginPath } from "@/app/(auth)/_lib/next-path";
import { isCabinetPath, ROUTES } from "@/config/routes";

/**
 * Метка «только что увели со страницы входа в кабинет». Если cookie сессии устарела
 * (сессию отозвали, базу пересоздали), кабинет вернёт на вход — и без метки получился бы
 * бесконечный круг. С меткой второй заход пропускаем: страница входа сама проверит сессию.
 */
const BOUNCE_COOKIE = "muz_bounce";
const BOUNCE_SECONDS = 10;

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = Boolean(getSessionCookie(request));

  if (isCabinetPath(pathname)) {
    if (hasSession) return NextResponse.next();
    const login = new URL(ROUTES.login, request.url);
    login.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(login);
  }

  if ((pathname === ROUTES.login || pathname === ROUTES.signup) && hasSession) {
    if (request.cookies.has(BOUNCE_COOKIE)) return NextResponse.next();
    const target = postLoginPath(request.nextUrl.searchParams.get("next"));
    const response = NextResponse.redirect(new URL(target, request.url));
    response.cookies.set(BOUNCE_COOKIE, "1", {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: BOUNCE_SECONDS,
    });
    return response;
  }

  return NextResponse.next();
}

export const config = {
  // API, служебные адреса Next.js и файлы (всё, где в последнем сегменте есть точка) не трогаем.
  matcher: ["/((?!api/|_next/|.*\\.[^/]+$).*)"],
};
