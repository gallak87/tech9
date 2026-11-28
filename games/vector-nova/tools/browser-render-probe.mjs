import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { launchVerificationBrowser } from './verification-browser.mjs';

// Runs in the top-level page before app scripts. Durations use the page clock.
function observeRendering({ frameGapMs, webglCallMs }) {
  if (window !== window.top || window.__VN_RENDER_PROBE) return;
  const maxEntries = 500;
  const report = {
    thresholdsMs: { frameGap: frameGapMs, webglCall: webglCallMs },
    animationFrames: { samples: 0, maxGapMs: 0, gaps: [] },
    longAnimationFrames: [],
    longAnimationFrameSupported:
      PerformanceObserver.supportedEntryTypes.includes('long-animation-frame'),
    inputs: [],
    webgl: { contexts: [], calls: {}, slowCalls: [] },
    droppedEntries: {},
  };
  window.__VN_RENDER_PROBE = report;

  function record(name, list, entry) {
    if (list.length < maxEntries) list.push(entry);
    else report.droppedEntries[name] = (report.droppedEntries[name] ?? 0) + 1;
  }

  const frames = report.animationFrames;
  let previousFrame;
  function frame(atMs) {
    if (previousFrame !== undefined && !document.hidden) {
      const gapMs = atMs - previousFrame;
      frames.samples++;
      frames.maxGapMs = Math.max(frames.maxGapMs, gapMs);
      if (gapMs >= frameGapMs)
        record('frameGaps', frames.gaps, { atMs: previousFrame, gapMs });
    }
    previousFrame = atMs;
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => {
    previousFrame = undefined;
  });
  requestAnimationFrame(frame);

  if (report.longAnimationFrameSupported) {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        record('longAnimationFrames', report.longAnimationFrames, {
          atMs: entry.startTime,
          durationMs: entry.duration,
          blockingMs: entry.blockingDuration,
          scripts: entry.scripts.map((script) => ({
            url: script.sourceURL,
            functionName: script.sourceFunctionName,
            durationMs: script.duration,
          })),
        });
    }).observe({ type: 'long-animation-frame', buffered: true });
  }

  for (const type of ['click', 'pointerover']) {
    document.addEventListener(
      type,
      (event) => {
        if (!(event.target instanceof Element)) return;
        const control = event.target.closest(
          'button, a, input, select, [role]',
        );
        if (
          type === 'pointerover' &&
          (!control || control.contains(event.relatedTarget))
        )
          return;
        const target = control ?? event.target;
        record('inputs', report.inputs, {
          atMs: performance.now(),
          type,
          tag: target.localName,
          id: target.id || null,
        });
      },
      true,
    );
  }

  const contextIds = new WeakMap();
  const methods = [
    'compileShader',
    'linkProgram',
    'deleteProgram',
    'getProgramInfoLog',
    'getShaderInfoLog',
    'getProgramParameter',
    'getActiveAttrib',
    'getActiveUniform',
    'getUniformLocation',
    'useProgram',
    'bufferData',
    'texImage2D',
    'texSubImage2D',
    'compressedTexImage2D',
    'compressedTexSubImage2D',
    'generateMipmap',
    'drawElements',
    'drawArrays',
    'drawElementsInstanced',
    'drawArraysInstanced',
  ];
  for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
    const prototype = window[name]?.prototype;
    for (const method of methods) {
      if (!prototype || !Object.hasOwn(prototype, method)) continue;
      const original = prototype[method];
      prototype[method] = function (...args) {
        if (!contextIds.has(this)) {
          const id = report.webgl.contexts.length;
          const debug = this.getExtension('WEBGL_debug_renderer_info');
          contextIds.set(this, id);
          report.webgl.contexts.push({
            id,
            type: name,
            renderer: this.getParameter(
              debug?.UNMASKED_RENDERER_WEBGL ?? this.RENDERER,
            ),
          });
        }
        const atMs = performance.now();
        const result = original.apply(this, args);
        const durationMs = performance.now() - atMs;
        const context = contextIds.get(this);
        const calls = (report.webgl.calls[context] ??= {});
        calls[method] = (calls[method] ?? 0) + 1;
        if (durationMs >= webglCallMs)
          record('webglSlowCalls', report.webgl.slowCalls, {
            atMs,
            durationMs,
            context,
            method,
          });
        return result;
      };
    }
  }
}

export function installRenderProbe(
  context,
  { frameGapMs = 24, webglCallMs = 4 } = {},
) {
  return context.addInitScript(observeRendering, { frameGapMs, webglCallMs });
}

export function readRenderProbe(page) {
  return page.evaluate(() => {
    const report = window.__VN_RENDER_PROBE;
    if (!report)
      throw new Error('Install the rendering probe before navigation.');
    return {
      url: location.href,
      browser: navigator.userAgent,
      viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
      elapsedMs: performance.now(),
      marks: performance
        .getEntriesByType('mark')
        .map(({ name, startTime }) => ({ name, atMs: startTime })),
      ...report,
    };
  });
}

async function main() {
  const { values } = parseArgs({
    options: {
      headed: { type: 'boolean' },
      seconds: { type: 'string', default: '10' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log(
      'VN_URL=<page-url> node tools/browser-render-probe.mjs [--headed] [--seconds 10]',
    );
    return;
  }
  const url = process.env.VN_URL;
  const seconds = Number(values.seconds);
  if (!url || !Number.isFinite(seconds) || seconds <= 0)
    throw new Error('Set VN_URL and use a positive --seconds value.');
  const browser = await launchVerificationBrowser({ headless: !values.headed });
  try {
    const context = await browser.newContext({
      viewport: { width: 1600, height: 900 },
    });
    await installRenderProbe(context);
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(seconds * 1000);
    console.log(JSON.stringify(await readRenderProbe(page), null, 2));
  } finally {
    await browser.close();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
)
  await main();
