import {
  CameraIcon,
  MessagesSquareIcon,
  PanelsTopLeftIcon,
  PhoneCallIcon,
  SendHorizontalIcon,
} from "lucide-react";

/** Якоря секций лендинга. Идентификаторы используются и в навигации, и в самих секциях. */
export const SECTION_IDS = {
  demo: "demo",
  how: "how",
  features: "features",
  channels: "channels",
  closingHour: "closing-hour",
  pricing: "pricing",
  calculator: "calculator",
  security: "security",
  faq: "faq",
} as const;

/** Пункты навигации-пилюли: ключ текста в `landing.nav` и якорь. */
export const NAV_ITEMS = [
  { key: "how", id: SECTION_IDS.how },
  { key: "features", id: SECTION_IDS.features },
  { key: "closingHour", id: SECTION_IDS.closingHour },
  { key: "pricing", id: SECTION_IDS.pricing },
  { key: "faq", id: SECTION_IDS.faq },
] as const;

/**
 * Каналы. Значки — нейтральные пиктограммы lucide одним цветом: фирменные логотипы и цвета
 * мессенджеров не используем (DESIGN.md, 2.3.4), канал всегда подписан названием.
 */
export const CHANNELS = [
  { key: "whatsapp", icon: MessagesSquareIcon },
  { key: "instagram", icon: CameraIcon },
  { key: "telegram", icon: SendHorizontalIcon },
  { key: "site", icon: PanelsTopLeftIcon },
  { key: "phone", icon: PhoneCallIcon },
] as const;

export type ChannelKey = (typeof CHANNELS)[number]["key"];
