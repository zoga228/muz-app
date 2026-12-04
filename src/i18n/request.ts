import { getRequestConfig } from "next-intl/server";
import messages from "../../messages/ru";
import { DEFAULT_LOCALE, DEFAULT_TIME_ZONE } from "./config";

// Язык не зависит от адреса и запроса: интерфейс пока только на русском.
export default getRequestConfig(async () => ({
  locale: DEFAULT_LOCALE,
  messages,
  timeZone: DEFAULT_TIME_ZONE,
}));
