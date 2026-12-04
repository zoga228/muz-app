import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/server/auth/auth";

// Обработчик создаётся при первом запросе: сборке не нужно готовое окружение.
const handler = () => toNextJsHandler(getAuth());

export async function GET(request: Request): Promise<Response> {
  return handler().GET(request);
}

export async function POST(request: Request): Promise<Response> {
  return handler().POST(request);
}
