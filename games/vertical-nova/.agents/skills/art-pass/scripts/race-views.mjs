/* global window, requestAnimationFrame, localStorage */
import process from 'node:process';
import console from 'node:console';
import { URL, URLSearchParams } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { levelAvailable } from '../../../../src/levels/access.js';
import {
  installRenderProbe,
  readRenderProbe,
} from '../../../../tools/browser-render-probe.mjs';
import {
  collectPageErrors,
  launchVerificationBrowser,
} from '../../../../tools/verification-browser.mjs';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    frames: { type: 'string', default: '0' },
    help: { type: 'boolean' },
  },
});
const [level, quality, folder, ...views] = positionals;
const frames = Number(values.frames);
const usage =
  'VN_URL=http://127.0.0.1:5179 node .agents/skills/art-pass/scripts/race-views.mjs nacre high pass2/base 748 2130c 2750 3450 --frames=42';
if (values.help) {
  console.log(
    usage +
      '\nUse distances in metres, adding c for cockpit. Saves JPEGs and metrics.json under .experiments/<folder>/<quality>/. Omit --frames for stills only.',
  );
  process.exit(0);
}
if (
  !process.env.VN_URL ||
  !level?.match(/^[a-z][a-z0-9-]*$/) ||
  !['high', 'low'].includes(quality) ||
  !folder?.split('/').every((s) => /^[a-zA-Z0-9_-]+$/.test(s)) ||
  !views.length ||
  !views.every((s) => /^\d+(\.\d+)?c?$/.test(s)) ||
  !Number.isInteger(frames) ||
  frames < 0 ||
  frames > 120
)
  throw Error(usage);
const dir = resolve(
  import.meta.dirname,
  '../../../../.experiments',
  folder,
  quality,
);
const url = new URL(process.env.VN_URL);
url.search = new URLSearchParams({ level, artPass: '1', music: '0' });
if (!levelAvailable(level)) url.searchParams.set('dev', '1');

// Use the two authored triggers, including the return's minimum approach.
let speed = 112,
  starts = [];
if (level === 'nacre') {
  const { createLevel3Track } =
    await import('../../../../src/levels/nacre/track/model.js');
  const { createLeviathanPath, createLeviathanReturnPath, NACRE_LEVIATHAN } =
    await import('../../../../src/levels/nacre/environment/leviathan/path.js');
  speed = NACRE_LEVIATHAN.referenceSpeed;
  const track = createLevel3Track();
  starts = [createLeviathanPath(track), createLeviathanReturnPath(track)].map(
    (p) =>
      Math.max(p.firstTriggerDistance ?? 0, p.heroDistance - p.heroAge * speed),
  );
}

async function capture({ id, frames, quality, starts, speed }) {
  const game = window.__VN,
    track = game.getTrack(),
    distance = parseFloat(id);
  const mode = id.endsWith('c') ? 'cockpit' : 'chase';
  if (distance >= track.length) throw Error('Station outside course: ' + id);
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  window.artStation = true;
  track.scenarios ??= {};
  track.scenarios.__artStation = {
    distance,
    time: distance / speed,
    speed: 0,
    lateral: 0,
    heading: 0,
  };
  game.loadScenario('__artStation');
  game.setCamera(mode);
  await frame();
  await frame();
  const { scene, renderer } = game.getScene();
  const world = scene.getObjectByName(
    'Nacre / ocean planet and living reef canyon',
  )?.userData;
  if (starts.length) {
    // Drive only scenery through each bounded step. Teleporting straight to
    // a station clears the creature clock, even in its signature window.
    const first = starts.findLast((s) => s <= distance);
    if (first !== undefined) {
      const visit = (s, reset = false) =>
        world.updateVehicle({
          ...track.sample(s),
          distance: s,
          speed,
          time: s / speed,
          reset,
          mode: 'racing',
        });
      visit(first - 1, true);
      for (let s = first; s < distance; s += speed / 8) visit(s);
      visit(distance);
    }
  }
  for (let i = 0; i < (frames ? 25 : 10); i++) await frame();
  const gl = renderer.getContext(),
    intervals = [],
    gpu = [],
    queries = [];
  if (frames) {
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (ext) {
      gl.getParameter(ext.GPU_DISJOINT_EXT);
      window.artTimer = (render) => {
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        try {
          render();
        } finally {
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          queries.push(q);
        }
      };
    }
    let ts = await frame();
    for (let i = 0; i < frames; i++) {
      const now = await frame();
      intervals.push(now - ts);
      ts = now;
    }
    window.artTimer = null;
    if (ext) {
      for (let i = 0; i < 8; i++) await frame();
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      for (const q of queries) {
        if (!disjoint && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
          gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(q);
      }
    }
  }
  const snapshot = game.getSnapshot();
  if (
    gl.isContextLost() ||
    snapshot.settings.quality !== quality ||
    snapshot.vehicle.distance !== distance ||
    snapshot.camera.mode !== mode ||
    snapshot.mode !== 'racing'
  )
    throw Error('Camera or simulation did not hold station ' + id);
  const { calls, triangles, estimatedGpuMiB } = game.getMetrics();
  function stats(samples) {
    if (!samples.length) return null;
    samples.sort((a, b) => a - b);
    const at = (p) => +samples[Math.floor(samples.length * p)].toFixed(2);
    return { samples: samples.length, median: at(0.5), p95: at(0.95) };
  }
  return {
    id,
    distance,
    time: snapshot.vehicle.time,
    camera: snapshot.camera,
    creature: world?.getLeviathanPresentation(),
    calls,
    triangles,
    estimatedGpuMiB,
    frameMs: stats(intervals),
    gpuMs: stats(gpu),
  };
}

await mkdir(dir, { recursive: true });
const browser = await launchVerificationBrowser();
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 1,
  });
  await installRenderProbe(page);
  const errors = collectPageErrors(page);
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.addInitScript(
    (quality) =>
      localStorage.setItem(
        'vertical-nova.settings',
        JSON.stringify({ quality, volume: 0, reducedMotion: false }),
      ),
    quality,
  );
  // Patch only this Playwright page's Vite responses. Keep the live rig,
  // bank, postprocessing and material clocks while holding simulation ticks.
  await page.routeWebSocket('**/*', () => {});
  await page.route('**/src/core/game.js*', async (route) => {
    const response = await route.fetch();
    const body = (await response.text())
      .replace(
        'accumulator = Math.min(0.1, accumulator + dt * rate);',
        'accumulator = window.artStation ? 0 : Math.min(0.1, accumulator + dt * rate);',
      )
      .replace(
        'view.render(now);',
        'if(window.artTimer) window.artTimer(()=>view.render(now)); else view.render(now);',
      );
    await route.fulfill({ response, body });
  });
  await page.goto(url.href);
  await page.waitForFunction(
    () => window.__VN?.ready && window.__VN.getSnapshot().mode === 'fly',
    null,
    { timeout: 90000 },
  );
  if (
    (await page.evaluate(() => window.__VN_FRONTEND?.getState().loadedId)) !==
    level
  )
    throw Error('Wrong circuit loaded');
  await page.addStyleTag({
    content:
      '#interface,#front-shell,.transfer-status,.music-player,[data-dev],.dev-audition{visibility:hidden!important;}',
  });
  const stations = [];
  for (const id of views) {
    const data = await page.evaluate(capture, {
      id,
      frames,
      quality,
      starts,
      speed,
    });
    await page.screenshot({ path: resolve(dir, id + '.jpg'), quality: 95 });
    if (errors.length) throw Error(errors.join('\n'));
    stations.push(data);
    console.log(
      id,
      data.calls,
      data.triangles,
      data.frameMs,
      data.gpuMs,
      data.creature?.phase,
    );
  }
  const probe = await readRenderProbe(page);
  await writeFile(
    resolve(dir, 'metrics.json'),
    JSON.stringify({ level, quality, stations, probe }, null, 2) + '\n',
  );
} finally {
  await browser.close();
}
