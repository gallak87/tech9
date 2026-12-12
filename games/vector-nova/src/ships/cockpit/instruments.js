import * as T from 'three';

// One unlit, non-mipmapped instrument face. Redraw only when a displayed
// value changes. The surrounding lenses, switches and housing are 3D.
export function createInstruments(screen, spec, lifetime) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const map = lifetime.own(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  map.flipY = false;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  screen.material = lifetime.own(
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  );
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
      ctx.fillStyle = '#080d14';
      ctx.fillRect(0, 0, 768, 256);
      for (const side of [-1, 1]) {
        const value = side < 0 ? power : reserve / 100;
        for (let i = 0; i < 21; i++) {
          const a = (side < 0 ? 1.11 - i * 0.011 : -0.11 + i * 0.011) * Math.PI;
          ctx.beginPath();
          ctx.arc(384, 128, 307, a, a + 0.008 * Math.PI);
          ctx.strokeStyle =
            i / 21 < value ? (side < 0 ? signal : energy) : '#24323f';
          ctx.lineWidth = i % 5 ? 9 : 16;
          ctx.stroke();
        }
      }
      label('KESTREL', 178, 85, 38, '#ffb372', 'center', 700);
      label('0 7', 178, 134, 38, muted);
      label(
        digits,
        388,
        112,
        digits.length > 3 ? 124 : 155,
        white,
        'center',
        700,
      );
      label('KM/H  ·  ' + status, 384, 215, 30, drive);
      label('RESERVE', 594, 84, 27, muted);
      label(reserve + '%', 594, 138, 57, energy, 'center', 700);
    }
    map.needsUpdate = true;
  };
}
