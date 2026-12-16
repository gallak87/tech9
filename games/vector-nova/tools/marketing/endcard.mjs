import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

// Layout in output pixels, sampled at 2x. Animation is driven by frame number,
// never by the browser's clock, so the mark hits on the same beat every time.
async function installCard(font) {
  const display = new FontFace(
    'Barlow Condensed',
    'url(data:font/woff2;base64,' + font + ')',
    {
      style: 'italic',
      weight: '700',
    },
  );
  document.fonts.add(await display.load());
  function canvas(scale) {
    const surface = document.createElement('canvas');
    surface.width = 1600 * scale;
    surface.height = 900 * scale;
    const context = surface.getContext('2d', { alpha: false });
    context.scale(scale, scale);
    return context;
  }
  const output = canvas(1);
  const g = canvas(2);
  const ramp = (f, a, b) => Math.min(1, Math.max(0, (f - a) / (b - a)));
  const out = (f, a, b) => 1 - (1 - ramp(f, a, b)) ** 3;
  function wash(x, y, radius, color) {
    const halo = g.createRadialGradient(x, y, 0, x, y, radius);
    halo.addColorStop(0, color);
    halo.addColorStop(1, color.slice(0, 7) + '00');
    g.fillStyle = halo;
    g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  function band(x, width, color) {
    g.fillStyle = color;
    g.fillRect(x, -450, width, 900);
  }
  function gradient(start, end, left, right) {
    const value = g.createLinearGradient(start, 0, end, 0);
    value.addColorStop(0, left);
    value.addColorStop(1, right);
    return value;
  }
  // The slant of the pressed panels follows the two cuts in the wordmark.
  function graphite(f) {
    g.fillStyle = '#0a0b0d';
    g.fillRect(-800, -450, 1600, 900);
    const drift = 185 * (1 - out(f, 0, 38)) + 0.26 * f;
    wash(-550 + f, -480, 920, '#d1d7e62b');
    wash(850 - f, 510, 900, '#c2c7d62a');
    g.save();
    g.transform(1, 0, -0.46, 1, 0, 0);
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, side);
      const edge = 505 + drift;
      band(
        edge - 380,
        380,
        gradient(edge - 380, edge, '#00000000', '#00000068'),
      );
      band(edge, 320, gradient(edge, edge + 320, '#cbd4ec13', '#090a0e55'));
      band(edge, 1, '#eeeeff16');
      band(edge + 258, 350, '#0406087a');
      band(edge + 282, 350, '#0101038a');
      for (let x = 4; x < 258; x += 6) band(edge + x, 2, '#07080d2c');
      const red = 763 + drift;
      band(red - 320, 320, gradient(red - 320, red, '#d0181800', '#970e133c'));
      band(red, 4, '#a81118');
      band(red + 268, 120, '#d01818');
      g.restore();
    }
    g.restore();
    wash(0, -35, 720, '#0b0c10e0');
  }
  function wordmark(f) {
    // Match .entry-wordmark, including the span's optical side bearings.
    const em = 166;
    g.font = 'italic 900 ' + em + 'px Arial, sans-serif';
    g.letterSpacing = -0.055 * em + 'px';
    const left = g.measureText('VECTOR').width;
    const right = g.measureText('NOVA').width;
    // Canvas includes trailing negative tracking in measureText. Restore
    // the R's advance to keep its leg clear of the first slash.
    const gap = g.measureText('//').width + 0.09 * em;
    const leftAdvance = left + 0.055 * em;
    const center = (leftAdvance - right) / 2 - 8;
    const zoom = 1 + 22 * (1 - out(f, 0, 20)) ** 1.5;
    const separation = 580 * (1 - out(f, 6, 24));
    g.save();
    g.translate(center * out(f, 0, 22), -39);
    g.save();
    g.scale(zoom, zoom);
    g.fillStyle = '#d01818';
    g.fillText('//', -gap / 2 + 0.045 * em, 57);
    g.restore();
    if (f > 6) {
      const light = -875 + 1720 * ramp(f, 21, 76);
      const paper = g.createLinearGradient(light - 160, 0, light + 160, 120);
      paper.addColorStop(0, '#e8e8e8');
      paper.addColorStop(0.48, '#ffffff');
      paper.addColorStop(1, '#e8e8e8');
      g.fillStyle = paper;
      for (let trail = 5; trail >= 0; trail--) {
        const offset = separation * (1 + 0.065 * trail);
        g.globalAlpha =
          ramp(f, 6, 15) * (trail ? 0.065 * (1 - ramp(f, 13, 20)) : 1);
        g.fillText('VECTOR', -gap / 2 - leftAdvance - offset, 57);
        g.fillText('NOVA', gap / 2 + offset, 57);
      }
    }
    g.restore();
  }
  function wishlist(f) {
    if (f < 36) return;
    const reveal = out(f, 36, 59);
    const width = 270 * reveal;
    g.save();
    g.beginPath();
    g.rect(-width, 59, 2 * width, 92);
    g.clip();
    g.font = 'italic 700 46px "Barlow Condensed"';
    g.letterSpacing = '6px';
    g.textAlign = 'center';
    g.fillStyle = '#edf0f4';
    g.fillText('WISHLIST ON STEAM', 3, 115 + 28 * (1 - reveal));
    g.restore();
    const extent = 372 * out(f, 36, 67);
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      g.fillStyle = '#d01818';
      g.fillRect(width, 97, extent - width, 4);
      g.restore();
    }
  }
  window.drawCard = (f) => {
    g.save();
    g.translate(800, 450);
    graphite(f);
    const scale = 1 + 0.042 * (1 - out(f, 21, 42)) + 0.033 * ramp(f, 42, 239);
    g.scale(scale, scale);
    wordmark(f);
    wishlist(f);
    g.restore();
    output.drawImage(g.canvas, 0, 0, 1600, 900);
    return output.canvas.toDataURL().split(',')[1];
  };
}

const target = process.argv[2];
if (process.argv.length !== 3 || !target.endsWith('.mp4'))
  throw new Error('Usage: node tools/marketing/endcard.mjs <output.mp4>');
const browser = await chromium.launch({
  channel: process.env.VN_BROWSER_CHANNEL ?? 'chrome',
  headless: true,
  args: ['--mute-audio'],
});
try {
  const page = await browser.newPage();
  const font = await readFile(
    new URL(
      '../../src/ui/fonts/barlow-condensed-700-italic.woff2',
      import.meta.url,
    ),
    'base64',
  );
  await page.evaluate(installCard, font);
  const encoder = spawn(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-n',
      '-f',
      'image2pipe',
      '-framerate',
      '60',
      '-c:v',
      'png',
      '-i',
      '-',
      '-an',
      '-vf',
      'scale=out_color_matrix=bt709,format=yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-c:v',
      'libx264',
      '-crf',
      '12',
      resolve(target),
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  // Surface encoder errors even when it refuses the file before frame one.
  const finished = once(encoder, 'close');
  encoder.stdin.on('error', () => encoder.kill());
  try {
    for (let i = 0; i < 240 && encoder.exitCode === null; i++) {
      const png = await page.evaluate((frame) => window.drawCard(frame), i);
      if (encoder.stdin.destroyed) break;
      if (!encoder.stdin.write(Buffer.from(png, 'base64')))
        await Promise.race([once(encoder.stdin, 'drain'), finished]);
    }
  } finally {
    encoder.stdin.end();
  }
  const [status] = await finished;
  if (status !== 0) throw new Error('Endcard encode failed.');
} finally {
  await browser.close();
}
