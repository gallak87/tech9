import * as T from 'three';
import { slope } from './construction.js';

// One unlit, non-mipmapped instrument face. Redraw only when a displayed
// value changes. The surrounding lenses, switches and housing are 3D.
export function createInstruments(root, spec, screen, lifetime) {
  const { width, height, y, d } = screen;
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const map = lifetime.own(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const material = lifetime.own(
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  );
  const surface = new T.Mesh(
    lifetime.own(new T.PlaneGeometry(width * d * slope, height * d * slope)),
    material,
  );
  surface.name = 'Live flight instruments';
  surface.position.set(0, y * d * slope, -d);
  root.add(surface);
  const accent = '#' + spec.liveryAccent.toString(16).padStart(6, '0');
  const muted = '#99b1c4',
    white = '#edfaff',
    signal = '#66eaff';
  function label(
    text,
    x,
    y,
    size,
    color = white,
    align = 'center',
    weight = 600,
  ) {
    ctx.font =
      'italic ' + weight + ' ' + size + 'px "Barlow Condensed", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#192636');
  gradient.addColorStop(0.52, '#09111e');
  gradient.addColorStop(1, '#0d1522');
  let previous = '';
  return ({ state, motion: feedback }, power) => {
    const motion = feedback?.motion ?? feedback ?? {};
    const velocity = Math.round(state.speed * 3.6);
    const reserve = Math.round(state.energy);
    const flight = motion.mode === 'flight';
    const vector = feedback?.vectorActive;
    const status =
      motion.mode === 'recovery'
        ? 'RECOVERY'
        : flight
          ? state.boosting
            ? 'AIR BOOST'
            : 'AIRBORNE'
          : vector
            ? 'VECTOR'
            : state.boosting
              ? 'BOOST'
              : 'MAG DRIVE';
    const key = velocity + ' ' + reserve + ' ' + status;
    if (key === previous) return;
    previous = key;
    const energy = reserve < 25 ? '#ff6435' : '#ffbc51';
    const drive = vector ? '#ffb151' : state.boosting ? signal : muted;
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 768, 256);
    const digits = String(velocity).padStart(3, '0');
    if (spec.id === 'shrike') {
      for (const side of [-1, 1]) {
        for (let j = 0; j < 25; j++) {
          const a = (0.19 + (j / 24) * 1.62) * Math.PI;
          ctx.strokeStyle =
            j / 25 < (side < 0 ? power : reserve / 100)
              ? side < 0
                ? accent
                : energy
              : '#30414f';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.arc(384 + side * 236, 127, 98, a, a + 0.149);
          ctx.stroke();
        }
      }
      label('SHRIKE', 148, 103, 37, accent, 'center', 800);
      label('08', 148, 158, 57, white, 'center', 700);
      label(
        digits,
        384,
        114,
        digits.length > 3 ? 120 : 153,
        white,
        'center',
        800,
      );
      label('KM/H   ·   ' + status, 384, 210, 28, drive, 'center', 700);
      label('RESERVE', 619, 96, 27, muted);
      label(reserve + '%', 619, 153, 56, energy, 'center', 700);
    } else if (spec.id === 'bastion') {
      ctx.fillStyle = '#364554';
      for (const x of [195, 550]) ctx.fillRect(x, 18, 3, 220);
      label('BASTION', 99, 65, 41, accent, 'center', 800);
      label('09', 99, 154, 96, white, 'center', 800);
      label(
        digits,
        372,
        111,
        digits.length > 3 ? 119 : 154,
        white,
        'center',
        800,
      );
      label('KM/H', 270, 209, 30, muted);
      label(status, 431, 209, 32, drive, 'center', 700);
      label('RESERVE', 680, 58, 27, muted);
      label(reserve + '%', 682, 146, 54, energy, 'center', 700);
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = i / 12 < reserve / 100 ? energy : '#334557';
        ctx.fillRect(574, 222 - i * 17, 33, 11);
      }
    } else if (spec.id === 'needle') {
      for (let i = 0; i < 19; i++) {
        const h = 6 + i * 1.82;
        ctx.fillStyle = i / 19 < power ? accent : '#31475c';
        ctx.fillRect(31 + 10 * i, 94 - h, 7, h);
        ctx.fillStyle = i / 19 < reserve / 100 ? energy : '#31475c';
        ctx.fillRect(730 - 10 * i, 94 - h, 7, h);
      }
      label('NEEDLE', 124, 139, 49, accent, 'center', 800);
      label('VN   /   10', 124, 188, 30, muted);
      label(
        digits,
        384,
        106,
        digits.length > 3 ? 126 : 164,
        white,
        'center',
        800,
      );
      label('KM/H   ·   ' + status, 384, 209, 31, drive, 'center', 700);
      label(reserve + '%', 643, 139, 57, energy, 'center', 800);
      label('RESERVE', 643, 193, 26, muted);
    } else {
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = i / 36 < power ? (i < 25 ? signal : accent) : '#334557';
        ctx.fillRect(25 + i * 20, 18, 15, 13);
      }
      label(spec.name.toUpperCase(), 29, 88, 43, accent, 'left', 800);
      label('VN   /   ' + screen.number, 32, 136, 31, muted, 'left');
      label(
        digits,
        375,
        132,
        digits.length > 3 ? 128 : 150,
        white,
        'center',
        800,
      );
      label('KM/H', 376, 221, 28, muted);
      label(status, 30, 208, 32, drive, 'left', 700);
      label('RESERVE', 735, 78, 28, muted, 'right');
      label(reserve + '%', 735, 145, 66, energy, 'right', 700);
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = reserve > i * 10 ? energy : '#374353';
        ctx.fillRect(537 + i * 20, 199, 15, 19);
      }
    }
    map.needsUpdate = true;
  };
}
