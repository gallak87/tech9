import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { SHIPS } from '../src/ships/catalog.js';
import { PILOT_FINISHES, pilotPortrait } from '../src/ships/pilot-finishes.js';
import { launchVerificationBrowser } from './verification-browser.mjs';

// Run against the dev server. Render each helmet in every ship's suit once,
// for Campaign, helmet choices and the first frame before the rig is ready.
const base = process.env.VN_URL;
if (!base) throw new Error('Set VN_URL to the local Vertical Nova dev server.');
const helmetId = process.argv[2];
const finishes = PILOT_FINISHES.filter(
  ({ id }) => !helmetId || id === helmetId,
);
if (!finishes.length) throw new Error('Unknown helmet ' + helmetId);
const browser = await launchVerificationBrowser();
try {
  const page = await browser.newPage({
    viewport: { width: 864, height: 672 },
    deviceScaleFactor: 1,
  });
  await page.routeWebSocket('**/*', () => {});
  await page.route('**/pilot-capture.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<style>body{margin:0}.ship-preview{width:100vw;height:100vh}</style><body></body>',
    }),
  );
  await page.goto(new URL('pilot-capture.html', base).href);
  const studio = await page.evaluateHandle(async () => {
    const { createShipPreview } = await import('/src/frontend/ship-preview.js');
    const view = createShipPreview({ presentation: true });
    document.body.append(view.element);
    return view;
  });
  const portraits = new Map();
  for (const { id: ship } of SHIPS) {
    for (const { id: helmet } of finishes) {
      const image = await studio.evaluate(
        async (view, { ship, helmet }) => {
          await view.setPilot(ship, helmet);
          if (view.getState().error) throw new Error(view.getState().error);
          // Read the drawing buffer in the frame scheduled by setPilot.
          return new Promise((resolve) =>
            requestAnimationFrame(() => {
              const canvas = view.element.querySelector('canvas');
              resolve(canvas.toDataURL('image/webp', 0.94).split(',')[1]);
            }),
          );
        },
        { ship, helmet },
      );
      const bytes = Buffer.from(image, 'base64');
      if (bytes.length < 1000) throw new Error('Empty portrait ' + helmet);
      portraits.set(pilotPortrait(helmet, ship), bytes);
    }
  }
  await studio.evaluate((view) => view.dispose());
  await mkdir(resolve('public/assets/menu/pilots'), { recursive: true });
  for (const [path, bytes] of portraits)
    await writeFile(resolve('public', path), bytes);
  console.log('Captured', portraits.size, 'pilot portraits.');
} finally {
  await browser.close();
}
