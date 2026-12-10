import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Geist_Mono, Onest } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { AppProviders } from "@/components/providers/app-providers";
import { BRAND_NAME, BRAND_TAGLINE } from "@/config/brand";
import "./globals.css";

// Шрифты скачиваются при сборке и раздаются с нашего сервера. Казахские буквы (ә ғ қ ң ө ұ ү һ і)
// лежат в наборе cyrillic-ext, знак ₸ у Onest — в latin-ext; это проверяет tests/unit/fonts.test.ts.
const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  // Основа для абсолютных ссылок (Open Graph, canonical). Публичный адрес, не секрет.
  metadataBase: new URL(process.env.APP_PUBLIC_URL || "http://localhost:3000"),
  title: {
    default: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
    template: `%s · ${BRAND_NAME}`,
  },
  description: BRAND_TAGLINE,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${onest.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>
          <AppProviders>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
