import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';

// Preserve the supplied artwork; only trim transparent margins and size each asset.
const source = await readFile('assets/menunest-source.png');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  // tsx preserves function names using this helper in serialized browser callbacks.
  await page.evaluate('globalThis.__name = (value) => value');
  const assets = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let left = image.width,
      top = image.height,
      right = 0,
      bottom = 0;
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        if (pixels[(y * image.width + x) * 4 + 3] > 0) {
          left = Math.min(left, x);
          top = Math.min(top, y);
          right = Math.max(right, x);
          bottom = Math.max(bottom, y);
        }
      }
    }
    const width = right - left + 1,
      height = bottom - top + 1;
    function render(size: number, coverage: number, background?: string) {
      const target = document.createElement('canvas');
      target.width = target.height = size;
      const ctx = target.getContext('2d')!;
      if (background) {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, size, size);
      }
      const scale = (size * coverage) / Math.max(width, height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        image,
        left,
        top,
        width,
        height,
        (size - width * scale) / 2,
        (size - height * scale) / 2,
        width * scale,
        height * scale,
      );
      return target.toDataURL('image/png').split(',')[1];
    }
    return {
      'logo.png': render(1024, 0.96),
      'icon.png': render(1024, 0.84, '#F6F4ED'),
      'android-icon-foreground.png': render(1024, 0.6),
      'splash-icon.png': render(1024, 0.84),
      'favicon.png': render(64, 0.9, '#F6F4ED'),
    };
  }, source.toString('base64'));
  for (const [name, data] of Object.entries(assets)) {
    await writeFile(`assets/${name}`, Buffer.from(data, 'base64'));
  }
} finally {
  await browser.close();
}
