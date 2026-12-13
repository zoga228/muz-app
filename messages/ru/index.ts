/**
 * Все тексты интерфейса на русском. Каждый файл — отдельный раздел (namespace):
 * `useTranslations("landing")` читает `landing.json` и т. д.
 * Название продукта в текстах не пишется — подставляется как {brand} из `src/config/brand.ts`.
 */
import app from "./app.json";
import auth from "./auth.json";
import channels from "./channels.json";
import common from "./common.json";
import emails from "./emails.json";
import errors from "./errors.json";
import inbox from "./inbox.json";
import landing from "./landing.json";
import plans from "./plans.json";
import privacy from "./privacy.json";
import settings from "./settings.json";

const messages = { app, auth, channels, common, emails, errors, inbox, landing, plans, privacy, settings };

export default messages;
export type Messages = typeof messages;
