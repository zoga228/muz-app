/**
 * Готовит картинки лендинга из исходников, сгенерированных в Higgsfield (студийные снимки на белом
 * или прозрачном фоне). Исходники в репозиторий не кладём — они большие; результат лежит в public/landing.
 *
 *   npx tsx scripts/assets/prepare-landing-images.ts <папка с исходниками>
 *
 * - hermes.png → hermes-map.png: карта яркости бюста для ASCII-героя. Белый фон, связанный с краем
 *   кадра, становится прозрачным (заливка от краёв), остальное — оттенки серого.
 * - receipt/bell/clock/bubbles.png → *.webp шириной 960 px с прозрачностью.
 */
import path from "node:path";
import sharp from "sharp";

const source = process.argv[2];
if (!source) {
  console.error("Укажите папку с исходниками: npx tsx scripts/assets/prepare-landing-images.ts <папка>");
  process.exit(1);
}
const out = path.resolve("public/landing");

/** Ширина карты яркости: при ячейке 7–9 px этого хватает на героя шириной до ~2000 px. */
const MAP_WIDTH = 300;

async function prepareHermes(): Promise<void> {
  const image = sharp(path.join(source, "hermes.png")).resize(MAP_WIDTH).removeAlpha();
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const luminance = new Uint8Array(width * height);
  const nearWhite = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = data[i * channels];
    const g = data[i * channels + 1];
    const b = data[i * channels + 2];
    const l = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    luminance[i] = l;
    nearWhite[i] = l >= 249 && Math.max(r, g, b) - Math.min(r, g, b) < 8 ? 1 : 0;
  }

  // Заливка от краёв: фоном считается только белое, до которого можно дойти от края кадра.
  const background = new Uint8Array(width * height);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = y * width + x;
    if (background[i] || !nearWhite[i]) return;
    background[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % width;
    const y = (i - x) / width;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }

  // Яркость для рисунка — с выравниванием локального контраста (CLAHE): иначе светлая ткань
  // забивает всё плотными знаками, а лицо в полутени выходит бледным. Затем тона растягиваются
  // по самой фигуре: 2-й и 98-й перцентили становятся чёрным и белым.
  const { data: eq } = await sharp(path.join(source, "hermes.png"))
    .resize(MAP_WIDTH)
    .grayscale()
    .clahe({ width: 28, height: 28, maxSlope: 4 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const inside: number[] = [];
  for (let i = 0; i < width * height; i++) if (!background[i]) inside.push(eq[i]);
  inside.sort((a, b) => a - b);
  const low = inside[Math.floor(inside.length * 0.02)] ?? 0;
  const high = inside[Math.floor(inside.length * 0.98)] ?? 255;
  for (let i = 0; i < width * height; i++) {
    luminance[i] = Math.round(Math.min(255, Math.max(0, ((eq[i] - low) / Math.max(1, high - low)) * 255)));
  }

  // Серый + альфа. Край фигуры смягчаем: пиксель рядом с фоном получает половинную прозрачность.
  const rgba = Buffer.alloc(width * height * 2);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let alpha = background[i] ? 0 : 255;
      if (!background[i]) {
        const edge =
          (x > 0 && background[i - 1]) ||
          (x < width - 1 && background[i + 1]) ||
          (y > 0 && background[i - width]) ||
          (y < height - 1 && background[i + width]);
        if (edge) alpha = 128;
      }
      rgba[i * 2] = luminance[i];
      rgba[i * 2 + 1] = alpha;
    }
  }
  await sharp(rgba, { raw: { width, height, channels: 2 } })
    .png({ compressionLevel: 9 })
    .toFile(path.join(out, "hermes-map.png"));
  console.log(`hermes-map.png ${width}×${height}`);
}

async function prepareObject(name: string): Promise<void> {
  await sharp(path.join(source, `${name}.png`))
    .resize(960)
    .webp({ quality: 86, alphaQuality: 90, effort: 6 })
    .toFile(path.join(out, `${name}.webp`));
  console.log(`${name}.webp`);
}

await import("node:fs").then((fs) => fs.mkdirSync(out, { recursive: true }));
await prepareHermes();
for (const name of ["receipt", "bell", "clock", "bubbles"]) await prepareObject(name);
