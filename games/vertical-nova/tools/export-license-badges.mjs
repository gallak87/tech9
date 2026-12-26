import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { launchVerificationBrowser } from './verification-browser.mjs';

const sources = new URL('../assets/ui/badges/', import.meta.url);
const target = new URL('../public/assets/menu/badges/', import.meta.url);
const { images } = JSON.parse(
  await readFile(new URL('provenance.json', sources)),
);
await mkdir(target, { recursive: true });
const browser = await launchVerificationBrowser();
try {
  const page = await browser.newPage();
  for (const { tier, file } of images) {
    const input = await readFile(new URL(file, sources));
    const output = await page.evaluate(async (png) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + png;
      await image.decode();
      const scale = 512 / Math.max(image.width, image.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/webp', 0.92).split(',')[1];
    }, input.toString('base64'));
    await writeFile(
      new URL(tier + '.webp', target),
      Buffer.from(output, 'base64'),
    );
  }
} finally {
  await browser.close();
}
