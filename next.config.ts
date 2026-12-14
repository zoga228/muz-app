import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Папка сборки переопределяется, когда рядом с `npm run dev` нужно запустить вторую копию (автотесты).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Значок Next.js в углу скрыт: он перекрывал нижние пункты меню кабинета. Ошибки сборки по-прежнему показываются.
  devIndicators: false,
  // Пакеты, которые работают только на сервере и не должны попадать в сборку страниц.
  serverExternalPackages: ["pg", "pg-boss", "nodemailer"],
  outputFileTracingIncludes: { "/*": ["./prisma/supabase-root-ca-2021.crt"] },
  turbopack: {
    // Корень проекта задан явно: иначе Next.js находит посторонний package-lock.json выше по дереву.
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
