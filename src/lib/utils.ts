import { createCn } from "cn/config";

/**
 * Объединение классов Tailwind с разрешением конфликтов.
 *
 * Наши собственные утилиты нужно назвать явно, иначе объединитель принимает их за другое:
 * `text-h2` — за цвет текста (и выбрасывает рядом с `text-muted-foreground`),
 * `rounded-card` и `shadow-float` — не видит их конфликта со стандартными радиусами и тенями.
 */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [{ text: ["display", "h1", "h2", "h3", "lead", "body", "small"] }],
      rounded: [{ rounded: ["card", "hero"] }],
      shadow: [{ shadow: ["float"] }],
    },
  },
});
