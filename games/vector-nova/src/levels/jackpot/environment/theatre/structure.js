import { boxProfile, sweepGeometry } from '../../../../track/geometry.js';
import { cabinet, brass, black, bronze, honey, red, ice } from './cabinet.js';

// The crown and lower longitudinal beams turn with the road frame.
// The bronze ties go through the closed backs of consecutive dials.
export function cage(track, start, end, vault) {
  const c = cabinet();
  function beam(finish, x, y, w, h) {
    const g = sweepGeometry(track, boxProfile(x, y, w, h), {
      start,
      end,
      step: 6,
    });
    g.deleteAttribute('roadCoord');
    c.fit(finish, g);
  }
  for (const sign of [-1, 1]) {
    beam(black, sign * 23, 26, 2.62, 2.44);
    beam(brass, sign * 22.55, 24.78, 1.62, 0.37);
    beam(vault ? ice : honey, sign * 22.33, 24.54, 0.44, 0.16);
    beam(bronze, sign * 19, -21, 2.46, 2.3);
    beam(red, sign * 20, -21, 1.05, 0.47);
  }
  return c.assemble(
    vault ? 'Vault / winding ties' : 'Royal Flush / winding ties',
  );
}

// The galleries stand outside the crash rails. A cantilever from the
// girder carries the full width of each bay without closing the wheel side.
export function footing() {
  const c = cabinet();
  c.panel(black, 0, -3.5, -3, 18.52, 2.3, 12);
  c.panel(red, 0, -3.25, 2.83, 18.48, 1.35, 0.61);
  c.panel(brass, 0, -3.86, 3.06, 18.51, 0.29, 0.47);
  for (const x of [-6.5, 6.5]) {
    c.panel(bronze, x, -4.69, -3.5, 1.7, 0.67, 12.5);
  }
  return c.assemble('Grand Marquee / box seat balcony');
}

export function crossbeam() {
  const c = cabinet();
  for (const sign of [-1, 1]) {
    c.panel(black, sign * 23, -4, 0, 21, 2.58, 5.69);
    c.panel(brass, sign * 23, -4.76, 0, 21.11, 0.74, 5.87);
    c.panel(honey, sign * 23, -5.2, 0, 21.21, 0.22, 5.66);
    c.line(bronze, sign * 29, -4, sign * 17, -6.57, 0, 1.58, 1.21);
  }
  c.panel(black, 0, -5.43, 0, 35, 3.72, 3.95);
  return c.assemble('Pavilion / cross beam');
}
