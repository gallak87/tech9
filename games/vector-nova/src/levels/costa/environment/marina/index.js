import * as T from 'three';
import { yard, red, amber, pearl, navy } from './yard.js';
import { harbourPaint } from './paint.js';
import { watermarks, wakePaint } from './wake.js';
import { liner, yacht, sailboat } from './fleet.js';
import { lido, berths, mole } from './wharf.js';

const cobalt = 0x1c63c4,
  jade = 0x3cbdae;

export function createMarina({ track, land }) {
  const group = new T.Group();
  group.name = 'Costa Aurea / yacht club and passenger lines';
  const paint = harbourPaint(),
    wash = wakePaint();

  // Bake the harbour in coastal districts. Each has one opaque draw and a
  // single translucent batch for contact with the sea. Piers stay at fixed
  // stations, clear of the swing radius of the ferries and both launch lanes.
  function basin(name, arrange) {
    const kit = yard(),
      marks = watermarks();
    function motor(x, z, direction, size, color = pearl) {
      kit.lot(x, 0, z, direction, size);
      yacht(kit, color);
      marks.at(x, z, direction, 75 * size, 14.6 * size);
    }
    function race(x, z, direction, color, scale = 1) {
      kit.lot(x, 0, z, direction, scale);
      sailboat(kit, color);
      marks.at(x, z, direction, 27.5 * scale, 8 * scale);
    }
    arrange(kit, marks, motor, race);
    group.add(kit.mesh(paint, name), marks.mesh(wash));
  }
  basin('Azure Gate / lido', (kit, marks, motor, race) => {
    berths(kit, marks, land, -113, [0.76, 0.6, 0.57, 0.92]);
    lido(kit, land, 286, cobalt);
    motor(-173, 465, 2.31, 0.91);
    motor(-412, -234, 0.81, 0.99, navy);
    race(-117, 228, 2.18, cobalt, 1.25);
    race(-171, 183, 2.27, red, 0.86);
    race(-235, 228, 1.83, amber);
    race(-370, 322, 1.94, pearl, 1.35);
  });
  basin('Porto / superyacht berths', (kit, marks, motor, race) => {
    berths(kit, marks, land, 622, [0.85, 0.6, 0.72, 0.54, 0.66, 0.81]);
    berths(kit, marks, land, 890, [0.68, 0.93, 0.75, 0.66, 0.88]);
    mole(kit, land, 982, 114);
    berths(kit, marks, land, 1143, [0.87, 0.72, 0.58, 0.73]);
    motor(-263, 829, 1.77, 1.18, navy);
    race(-367, 703, 2.51, red, 1.44);
    race(-504, 783, 2.71, cobalt);
    race(-431, 742, 2.49, pearl, 1.18);
    race(-247, 1120, 1.54, amber, 0.78);
  });
  basin('Orchid Bay / regatta', (kit, marks, motor, race) => {
    lido(kit, land, 1809, red);
    motor(-274, 1844, 1.26, 0.78);
    mole(kit, land, 2090, 247);
    berths(kit, marks, land, 2222, [0.78, 0.9, 0.59, 0.88, 0.68, 0.95], 26, 32);
    // Mainsails present their broad sides as the field sweeps out to sea.
    race(-259, 2176, 0.26, cobalt, 1.22);
    race(-326, 2221, 0.1, red, 1.27);
    race(-248, 2278, -0.27, jade, 1.54);
    race(-310, 2345, -0.23, red);
    race(-365, 2392, -0.3, amber, 0.95);
    motor(-191, 2486, 0.44, 0.92, navy);
    race(-637, 1977, 2.34, pearl, 1.03);
    race(-721, 2154, 1.55, red, 1.33);
    race(-863, 2290, 1.73, amber, 1.4);
    race(-660, 2432, 1.21, cobalt, 1.49);
    race(-578, 2518, 1.46, red);
  });
  basin('Regina / south mole', (kit, marks, motor, race) => {
    lido(kit, land, 2659, amber);
    berths(kit, marks, land, 2828, [0.84, 0.94, 0.61, 0.73, 0.93], 25, 14);
    mole(kit, land, 3101, 364);
    berths(kit, marks, land, 3400, [0.84, 0.62, 0.96, 0.8, 0.84], 28, 32);
    motor(-185, 2973, 1.27, 1.28);
    race(-537, 2760, 2.32, cobalt, 1.27);
    race(-484, 2828, 2.05, red, 1.46);
    race(-581, 2976, 1.74, amber);
    race(-407, 3028, 1.6, cobalt, 0.94);
  });
  basin('Capo Azzurro / point', (kit, marks, motor, race) => {
    lido(kit, land, 3735, jade);
    race(-465, 3446, 1.65, pearl, 1.45);
    race(-475, 3522, 1.44, red);
    race(-515, 3499, 1.56, cobalt, 0.89);
    race(-708, 4021, 2.61, red, 1.04);
    race(-659, 4089, 2.3, jade, 1.36);
    race(-462, 4283, -1.24, cobalt);
    motor(-560, 3743, 1.59, 1.24);
  });

  function underway(name, build, length, beam, reach) {
    const kit = yard(),
      marks = watermarks();
    build(kit);
    marks.at(0, 0, 0, length, beam, reach);
    const hull = kit.mesh(paint.clone(), name);
    const trail = marks.mesh(wash.clone());
    group.add(hull, trail);
    return (x, z, heading, time, opacity = 1) => {
      hull.position.set(x, 0, z);
      hull.rotation.y = -heading;
      hull.visible = trail.visible = opacity > 0;
      hull.material.uniforms.dissolve.value = opacity;
      trail.position.copy(hull.position);
      trail.rotation.copy(hull.rotation);
      trail.material.uniforms.seconds.value = time;
      trail.material.uniforms.opacity.value = opacity;
    };
  }
  const offshore = underway('Porto / open sea liner', liner, 208, 31.6, 1.36);
  const lanes = track.bridges.map((jump, i) => {
    const { x, z } = track.sample(jump.takeoff).position;
    const start = x + (i ? 245 : 115);
    const place = i
      ? underway('Regina / passenger ferry', liner, 208, 31.6, 1.58)
      : underway('Porto / passing yacht', yacht, 75, 14.65, 1.2);
    return (at, time) => {
      const alpha =
        T.MathUtils.smoothstep(start - at, 0, i ? 94 : 42) *
        T.MathUtils.smoothstep(at - x, -1900, -1610);
      place(at, z + jump.gap / 2, Math.PI, time, alpha);
    };
  });
  function update({ time, crossings, reducedMotion }) {
    const seconds = reducedMotion ? 0 : time;
    wash.uniforms.seconds.value = seconds;
    for (const [index, position] of lanes.entries())
      position(crossings[index], seconds);
    const phase = 0.028 * seconds - 0.22;
    offshore(
      -557 - 267 * Math.sin(phase),
      1454 - 267 * Math.cos(phase),
      Math.PI - phase,
      seconds,
    );
  }
  return { group, update };
}
