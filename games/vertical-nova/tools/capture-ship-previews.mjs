import { launchVerificationBrowser } from './verification-browser.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const base = process.env.VN_URL;
if (!base) throw new Error('Set VN_URL to the current browser build.');
const browser = await launchVerificationBrowser();
const target = resolve('public/assets/menu/ships');
try {
  await mkdir(target, { recursive: true });
  const page = await browser.newPage({
    viewport: { width: 400, height: 225 },
    deviceScaleFactor: 1,
  });
  // Use the studio alone. The title screen waits for a career selection.
  await page.routeWebSocket('**/*', () => {});
  await page.route('**/ship-capture.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<style>body{margin:0;background:#111}.ship-preview,canvas{width:100vw;height:100vh}.ship-preview-status{display:none}</style><body></body>',
    }),
  );
  await page.goto(new URL('ship-capture.html', base).href);
  await page.evaluate(async () => {
    const { createShipPreview } = await import('/src/frontend/ship-preview.js');
    window.captureStudio = createShipPreview({ presentation: true });
    document.body.append(window.captureStudio.element);
  });
  const captures = [];
  for (const id of ['shrike', 'bastion', 'needle', 'kestrel']) {
    await page.evaluate(async (id) => {
      await window.captureStudio.setShip(id, { licenseTier: 'blank' });
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    }, id);
    captures.push([
      id,
      await page
        .locator(`.ship-preview[data-state="ready"][data-ship="${id}"] canvas`)
        .screenshot({ type: 'jpeg', quality: 88 }),
    ]);
    console.log(`Captured ${id}`);
  }
  await page.evaluate(() => window.captureStudio.dispose());
  for (const [id, buffer] of captures)
    await writeFile(resolve(target, `${id}.jpg`), buffer);
} finally {
  await browser.close();
}
