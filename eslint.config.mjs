import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    ".next-*/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".data/**",
    "src/generated/**",
    "public/widget.js",
    // Сторонние компоненты (shadcn/ui, Magic UI, Dice UI, ElevenLabs UI) храним как есть:
    // их стиль кода проверяют авторы, цвета — наш `npm run lint:tokens`.
    "src/components/ui/**",
    "src/components/voice/waveform.tsx",
    "src/components/kanban/kanban.tsx",
    "src/hooks/use-mobile.ts",
  ]),
]);

export default eslintConfig;
