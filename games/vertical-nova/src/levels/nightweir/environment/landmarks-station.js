import * as T from 'three';
import { POWER } from '../stations.js';
import { trainOffset } from './landmarks-motion.js';

const iron = 0x24373e,
  teal = 0x21525b,
  concrete = 0x73878b;
const stone = 0xb2b8aa,
  red = 0xb64627,
  enamel = 0xe3e4cf;
const glass = 0x112630;
const light = (at, intensity = 3.1, color = 0xffba65) => ({
  at,
  intensity,
  color,
});

// The rail datum sits 44 m above the raceway. A pierced spandrel and
// recessed warm light mark the central arch when the viaduct is still
// silhouetted against the hillside, well before the braking point.
function bridge({ box, add, beam, collision }) {
  box(concrete, 0, 39, 0, 1024, 5, 24, 0.6);
  box(iron, 0, 42, 0, 1024, 1.4, 20);
  for (let k = -4; k <= 4; k++) {
    const x = 112 * k;
    const arch = new T.Shape();
    arch.moveTo(-56, 37);
    arch.lineTo(-56, 1);
    arch.lineTo(-46, 1);
    arch.bezierCurveTo(-46, 24, -33, 34, 0, 34);
    arch.bezierCurveTo(33, 34, 46, 24, 46, 1);
    arch.lineTo(56, 1);
    arch.lineTo(56, 37);
    arch.closePath();
    const g = new T.ExtrudeGeometry(arch, {
      depth: 17,
      bevelEnabled: false,
      curveSegments: 12,
    });
    add(concrete, g.translate(x, 0, -8.5));
    if (collision) continue;
    // Twin masonry faces follow the exact curve of the centre vault.
    for (const z of [-9.3, 9.3]) {
      const edge = arch.getPoints(12);
      for (let i = 3; i < edge.length - 3; i++) {
        const a = edge[i - 1],
          b = edge[i];
        beam(
          i % 4 ? stone : concrete,
          [x + a.x, a.y + 1.7, z],
          [x + b.x, b.y + 1.7, z],
          3.6,
          1.7,
        );
      }
    }
    if (k === 0) {
      for (let i = -5; i <= 5; i++) {
        const dx = i * 6;
        const y = 33.4 - (dx * dx) / 140;
        box(iron, dx, y, 0, 3.5, 1.25, 13);
        box(
          light(POWER.station - 750 + 24 * i, 4.8),
          dx,
          y - 0.72,
          0,
          2.8,
          0.3,
          12,
        );
      }
    }
  }
  for (let k = -5; k < 5; k++) {
    const x = k * 112 + 56;
    box(concrete, x, -186, 0, 21, 375, 22, 0.9);
    box(stone, x, 1, 0, 26, 5, 28, 0.4);
    if (collision) continue;
    box(teal, x, -19, -11.6, 9, 105, 2);
    box(iron, x, 18, -10, 9, 30, 5, 0.45);
    box(red, x, 19, -12.7, 2.7, 29, 1.1);
    box(light(POWER.station - 1100 + x * 0.6), x, 21, -13.4, 1.1, 16, 0.45);
    for (const side of [-1, 1]) {
      box(iron, x + side * 8, -113, -11.1, 1.8, 230, 1.5);
      box(iron, x, 50, side * 8.5, 0.7, 16, 0.7);
    }
    box(iron, x, 58, 0, 0.75, 0.75, 18);
  }
  if (collision) return;
  for (const side of [-1, 1]) {
    box(stone, 0, 43.1, side * 2.2, 1024, 0.85, 0.56);
    box(teal, 0, 40.9, side * 12, 1024, 2.1, 1);
    box(stone, 0, 37.7, side * 12, 1024, 0.85, 0.8);
    box(iron, 0, 56.8, side * 1.6, 1008, 0.18, 0.14);
  }
  for (let x = -500; x <= 500; x += 10) {
    box(iron, x, 40.4, -12.8, 3.1, 1.15, 0.85);
    box(
      light(POWER.station - 970 + x * 0.7, 3.4),
      x,
      40.4,
      -13.3,
      2.65,
      0.6,
      0.26,
    );
  }
}

function terminal({ add, box, beam, collision }, sign) {
  const x = sign * 322;
  const tower = sign * 88;
  box(teal, x, 36, 17, 382, 14, 21, 0.9);
  box(iron, x, 62, 3, 390, 2.2, 34, 0.45);
  box(concrete, tower, -43, 17, 41, 170, 52, 1);
  box(concrete, tower, 48, 27, 39, 13, 35, 1);
  box(iron, tower, 56, 17, 45, 4, 56, 0.75);
  box(teal, tower, 68, 17, 37, 21, 48, 0.85);
  box(stone, tower, 79, 17, 39, 1.6, 50, 0.3);
  box(iron, tower, 81, 17, 34, 3, 46, 0.7);
  box(teal, tower, 84, 17, 30, 3.6, 42, 0.4);
  box(iron, tower, 86, 17, 32, 1.6, 44, 0.3);
  for (const side of [-1, 1]) {
    for (const dx of [13, 16])
      box(stone, tower + dx * side, 68, -7, 1.1, 21, 1.1);
    box(red, tower + side * 14.5, 68, -7, 1.24, 17, 0.9);
  }
  if (collision) return;
  const start = POWER.train + (sign > 0 ? 1300 : -340);
  for (let i = 0; i < 19; i++) {
    const a = x + (i - 9) * 20;
    const lamps = light(start + i * 16, 0.95);
    box(iron, a, 51, 13, 1.5, 20, 1.5);
    beam(teal, [a, 52, 13], [a, 61, -12], 1.6, 1.6);
    box(lamps, a, 60.8, -9, 17, 0.5, 2);
    box(glass, a, 51, 23, 19.6, 15, 0.8);
    box(lamps, a, 50, 22.45, 15, 5, 0.5);
    box(red, a, 40, 6, 5, 5, 1.7);
  }
  box(red, x, 62, -14.1, 390, 3.4, 1.05);
  for (const dir of [-1, 1]) {
    box(stone, tower + dir * 16, 16, -10, 2.2, 49, 4, 0.24);
    box(red, tower + dir * 19, 27, -11, 1.6, 27, 2.4);
    box(iron, tower + dir * 14, 90, 7, 0.7, 23, 0.7);
    box(light(start, 5, 0xff5327), tower + dir * 14, 101, 7, 1.1, 1.6, 1.1);
  }
  for (let y = 8; y < 42; y += 7) {
    box(iron, tower, y, -10, 28, 5, 3);
    for (let i = -2; i <= 2; i++)
      box(
        light(start + y * 7 + i * 20, 0.65 + ((i + y) % 3) * 0.35),
        tower + i * 5,
        y,
        -11.7,
        4,
        3.5,
        0.7,
      );
  }
  // Large lit station dials give a visual scale to the rolling stock.
  add(
    iron,
    new T.CylinderGeometry(9.7, 9.7, 3, 36)
      .rotateX(Math.PI / 2)
      .translate(tower, 68, -7.5),
  );
  add(
    light(start, 0.8, 0xffcb79),
    new T.CircleGeometry(8.3, 36).rotateY(Math.PI).translate(tower, 68, -9.1),
  );
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    box(
      iron,
      tower + 7 * Math.cos(a),
      68 + 7 * Math.sin(a),
      -9.25,
      0.65,
      0.65,
      0.2,
    );
  }
  beam(iron, [tower - 2.8, 70.4, -9.45], [tower, 68, -9.45], 0.85);
  beam(iron, [tower, 68, -9.45], [tower + 5.7, 70.8, -9.45], 0.55);
}

function commuter({ box, add }) {
  for (let car = -4; car <= 4; car++) {
    const x = car * 36;
    const at = POWER.train + (4 - car) * 36;
    box(iron, x, 45, 0, 35.5, 2.1, 5.8, 0.5);
    box(enamel, x, 50.6, 0, 34.8, 10.3, 7.4, 1.1);
    box(teal, x, 46.55, 0, 35, 1.25, 7.55, 0.2);
    box(iron, x, 55.75, 0, 20, 0.77, 4.5, 0.2);
    if (car < 4) box(iron, x + 18, 50, 0, 1.4, 8, 6.5);
    for (const side of [-1, 1]) {
      box(red, x, 47.45, side * 3.77, 34.3, 0.55, 0.2);
      box(glass, x, 51, side * 3.69, 34, 6.6, 0.18);
      for (let k = -4; k <= 4; k++) {
        const px = x + 3.57 * k;
        const window = light(at, 1.65 + 0.55 * Math.cos(k * 3 + car), 0xffad51);
        if (Math.abs(k) === 3) box(teal, px, 49, side * 3.81, 3.19, 5.5, 0.27);
        box(
          window,
          px,
          49.4,
          side * 3.98,
          Math.abs(k) === 3 ? 2.2 : 2.76,
          2.3,
          0.16,
        );
        box(
          light(at, 1.2 + 0.44 * Math.sin(k * 2 + car), 0xffca79),
          px,
          52.8,
          side * 3.84,
          2.65,
          2.2,
          0.18,
        );
      }
      for (const d of [-1, 1]) {
        add(
          iron,
          new T.CylinderGeometry(1.15, 1.15, 0.8, 10)
            .rotateX(Math.PI / 2)
            .translate(x + d * 12.3, 44.73, side * 2.4),
        );
      }
    }
  }
  for (const sign of [-1, 1]) {
    const x = sign * 161.4;
    box(enamel, x, 49.9, 0, 6, 8, 7, 1.15);
    box(glass, x + 1.92 * sign, 51.3, 0, 2.65, 4.85, 6.45, 0.7);
    box(teal, x + 2.1 * sign, 47.32, 0, 3, 1.3, 6.4, 0.43);
    for (const side of [-1, 1])
      box(
        light(POWER.train, 7, sign > 0 ? 0xffe1a8 : 0xff5128),
        x + sign * 3.6,
        47.45,
        side * 1.84,
        0.35,
        0.68,
        1.38,
      );
  }
}

// The service gallery follows the outside radius. Its upper row of
// lamps is visible above the crest even from the low cockpit view.
function gallery(track, origin, { box, beam, collision }) {
  let previous;
  for (let i = 0; i <= 32; i++) {
    const s = POWER.station + 24 + i * 32;
    const { position, tangent } = track.sample(s);
    const side = new T.Vector3(tangent.z, 0, -tangent.x).normalize();
    const p = position.sub(origin).addScaledVector(side, 44);
    const dy = Math.max(
      24,
      Math.min(106, 22 - p.y - 0.105 * (s - POWER.station)),
    );
    const top = p.clone();
    top.y += dy;
    if (i % 2 === 0) {
      box(concrete, p.x, p.y + (dy - 190) / 2, p.z, 6, 190 + dy, 6, 0.5);
      box(teal, p.x, top.y - 5, p.z, 8, 12, 8, 0.7);
      if (!collision) {
        box(iron, p.x, top.y - 11, p.z, 8.6, 1.35, 8.6);
        box(red, p.x, top.y - 9, p.z, 8.3, 1.2, 8.3);
        box(iron, p.x, top.y - 28, p.z, 6.8, 1.4, 6.8);
        box(teal, p.x, top.y - 52, p.z, 7.5, 4, 7.5, 0.5);
      }
    }
    if (previous) {
      beam(iron, previous.toArray(), top.toArray(), 4.6, 4.6);
      if (!collision) {
        const middle = previous.clone().lerp(top, 0.5);
        const braceStart = i % 2 ? previous : top;
        const braceEnd = i % 2 ? top : previous;
        beam(
          teal,
          braceStart
            .clone()
            .setY(braceStart.y - 13)
            .toArray(),
          braceStart.clone().lerp(braceEnd, 0.45).toArray(),
          1.25,
        );
        beam(
          iron,
          previous
            .clone()
            .setY(previous.y - 3)
            .toArray(),
          top
            .clone()
            .setY(top.y - 3)
            .toArray(),
          2.4,
        );
        const glow = light(POWER.station - 610 + i * 24, 3.5, 0xffa550);
        box(iron, middle.x, middle.y + 2.4, middle.z, 4.2, 3.8, 4.2);
        box(glow, middle.x, middle.y + 5, middle.z, 4.4, 2.7, 4.4);
        const a = previous.clone().lerp(top, 0.12),
          b = previous.clone().lerp(top, 0.88);
        a.y += 2.45;
        b.y += 2.45;
        beam(glow, a.toArray(), b.toArray(), 0.95, 1.25);
      }
    }
    previous = top;
  }
}

export function buildStation(track, batch) {
  const origin = track.sample(POWER.station).position;
  batch('Central Station / viaduct', origin, bridge);
  for (const sign of [-1, 1])
    batch('Central Station / platform ' + sign, origin, (b) =>
      terminal(b, sign),
    );
  batch('Central Station / riverside gallery', origin, (b) =>
    gallery(track, origin, b),
  );
  const travel = new T.Vector3();
  batch('Central Station / reservoir local', origin, commuter, (s, reduced) =>
    travel.set(trainOffset(s, reduced), 0, 0),
  );
}
