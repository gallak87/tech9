import * as T from 'three';
import {
  LOW_RESERVE,
  SPEED_SWEEP,
  SPEED_TICKS,
  speedProgress,
} from '../../presentation/telemetry.js';

// The marker denotes the start threshold in updateBoostState.
// A boost in progress can continue past it until the core is empty.
const BOOST_START_RESERVE = 12;
const ink = '#070d15';
const white = '#f6fbfd';
const muted = '#c1d0db';
const cyan = '#55e9ff';
const sweep = T.MathUtils.degToRad(SPEED_SWEEP);
const start = -(Math.PI + sweep) / 2;
// Follow the inner edges of the grips when the yoke reaches full lock.
const railInset = (index) => 70 - 4.6 * index;
const railWidth = 37;

function driveStatus(feedback, boosting) {
  const mode = feedback?.motion?.mode ?? feedback?.mode;
  if (mode === 'recovery') return 'RECOVERY';
  if (mode === 'flight') return boosting ? 'AIR BOOST' : 'AIRBORNE';
  if (feedback?.vectorActive) return 'VECTOR';
  return boosting ? 'BOOST' : 'DRIVE';
}

// One atlas for the recessed wings and raised circular face. Pixel positions
// correspond to the three UV islands in assets/ships/cockpits/parts.py.
export function createInstruments(screen, spec, lifetime) {
  const canvas = document.createElement('canvas');
  // Rasterize near the display's on-screen size without rebuilding a
  // mip chain for every changed digit.
  canvas.width = 480;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / 768, canvas.height / 320);
  const map = lifetime.own(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  map.flipY = false;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  screen.material = lifetime.own(
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  );

  const accent = '#' + spec.liveryAccent.toString(16).padStart(6, '0');
  const light = `color-mix(in srgb, ${accent} 78%, white)`;
  const track = `color-mix(in srgb, ${accent} 19%, #354146)`;
  const tick = `color-mix(in srgb, ${light} 38%, #777a7c)`;
  const needle = `color-mix(in srgb, ${light} 54%, white)`;
  const background = ctx.createLinearGradient(0, 32, 0, 288);
  background.addColorStop(0, '#111d2b');
  background.addColorStop(0.58, ink);
  background.addColorStop(1, '#060a10');
  const face = ctx.createRadialGradient(339, 85, 0, 339, 85, 215);
  face.addColorStop(0, '#2c3337');
  face.addColorStop(1, '#101316');

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  function label(text, x, y, size, width, color, family = 'Barlow') {
    ctx.font = `600 ${size}px ${family}, sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, width);
  }

  function arc(radius, from, to, width, color) {
    ctx.beginPath();
    ctx.arc(384, 160, radius, from, to);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function pointer(angle, inner, outer, width, color) {
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(384 + x * inner, 160 + y * inner);
    ctx.lineTo(384 + x * outer, 160 + y * outer);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function dial(speed, boostSpeed) {
    const angle = start + sweep * speedProgress(speed, boostSpeed);
    ctx.beginPath();
    ctx.arc(384, 160, 151, 0, 2 * Math.PI);
    ctx.fillStyle = face;
    ctx.fill();
    arc(146, 0, 2 * Math.PI, 2, tick);
    arc(122, start, start + sweep, 16, track);
    for (const { progress, major } of SPEED_TICKS)
      pointer(
        start + sweep * progress,
        major ? 91 : 98,
        109,
        major ? 4 : 3,
        major ? light : tick,
      );
    ctx.shadowColor = accent;
    ctx.shadowBlur = 5;
    if (speed > 0) arc(122, start, angle, 16, light);
    pointer(angle, 0, 126, 5, needle);
    ctx.shadowBlur = 0;
    arc(4, 0, 2 * Math.PI, 8, ink);
    arc(8, 0, 2 * Math.PI, 2, light);
    label(
      String(speed).padStart(3, '0'),
      384,
      217,
      speed > 999 ? 58 : 72,
      129,
      white,
      'Saira',
    );
    label('KM/H', 384, 270, 28, 75, muted);
  }

  function modePanel(status) {
    const active =
      status === 'BOOST' || status === 'AIR BOOST' || status === 'VECTOR';
    const color = active ? white : accent;
    ctx.fillStyle = color;
    for (const y of [89, 126]) {
      ctx.beginPath();
      ctx.moveTo(123, y + 22);
      ctx.lineTo(153, y);
      ctx.lineTo(183, y + 22);
      ctx.lineTo(183, y + 41);
      ctx.lineTo(153, y + 20);
      ctx.lineTo(123, y + 41);
      ctx.fill();
    }
    if (active) {
      ctx.beginPath();
      ctx.moveTo(112, 178);
      ctx.lineTo(210, 178);
      ctx.lineTo(201, 229);
      ctx.lineTo(103, 229);
      ctx.fill();
    }
    label(status, 156, 202, 32, active ? 86 : 107, active ? ink : muted);
  }

  function rails(reserve, color) {
    // Each bank reads from the bottom up. Keep partial segments so a
    // nearly empty core never looks like a full last bar.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 10; i++) {
        const inset = railInset(i);
        const x = side < 0 ? inset : 768 - railWidth - inset;
        const bottom = 268 - i * 21.6;
        const height = 17 * T.MathUtils.clamp(reserve / 10 - i, 0, 1);
        ctx.fillStyle = '#293949';
        ctx.fillRect(x, bottom - 17, railWidth, 17);
        ctx.fillStyle = color;
        ctx.fillRect(x, bottom - height, railWidth, height);
      }
      const y = 268 - (211 * BOOST_START_RESERVE) / 100;
      ctx.beginPath();
      ctx.moveTo(384 + side * 277, y);
      ctx.lineTo(384 + side * 264, y - 9);
      ctx.lineTo(384 + side * 264, y + 9);
      ctx.fillStyle = muted;
      ctx.fill();
    }
    label(
      color === cyan ? 'CORE' : 'LOW',
      612,
      113,
      38,
      105,
      color === cyan ? muted : color,
    );
    label(
      reserve + '%',
      612,
      178,
      reserve >= 100 ? 44 : 54,
      106,
      color,
      'Saira',
    );
  }

  let previous = '';
  // A parked craft can hold the same reading while the fonts load.
  if (document.fonts) {
    Promise.allSettled([
      document.fonts.load('600 16px Barlow'),
      document.fonts.load('600 16px Saira'),
    ]).then(() => {
      previous = '';
    });
  }
  return ({ state, motion, boostSpeed = spec.handling.boostSpeed }) => {
    const speed = Math.round(state.speed * 3.6);
    const reserve = Math.round(state.energy);
    const color =
      state.energy <= BOOST_START_RESERVE
        ? '#ff7050'
        : state.energy < LOW_RESERVE
          ? '#ffb94c'
          : cyan;
    const status = driveStatus(motion, state.boosting);
    const key = `${speed} ${boostSpeed} ${reserve} ${color} ${status}`;
    if (key === previous) return;
    previous = key;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 768, 320);
    dial(speed, boostSpeed);
    modePanel(status);
    rails(reserve, color);
    map.needsUpdate = true;
  };
}
