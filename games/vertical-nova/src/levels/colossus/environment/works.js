import * as T from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { createExcavator, seat, teeth, toothPhase } from './excavator.js';
import { fabricate, v, tau } from './works-fabrication.js';
import { GEAR_ENGAGE, processStation } from './works-cycle.js';

const { lerp, smoothstep } = T.MathUtils;

function makePinion(materials) {
  return fabricate(materials, 'Forged drive pinion', ({ ring, pin, plate }) => {
    ring('dark', 43, 77, 23);
    ring('steel', 75, 80, 31);
    ring('machined', 42, 48, 34);
    for (const sign of [-1, 1]) {
      ring('seal', 50, 51.6, 2, 12 * sign);
      ring('amber', 65, 71, 5, 12 * sign);
      for (let i = 0; i < 12; i++) {
        const a = (i * tau) / 12;
        plate(
          'steel',
          [
            [47, -4],
            [53, -3],
            [66, -3],
            [74, -6],
            [74, 6],
            [66, 3],
            [53, 3],
            [47, 4],
          ],
          6,
          [0, 0, sign * 13],
          a,
        );
        pin(
          'machined',
          2,
          3,
          [68 * Math.cos(a), 68 * Math.sin(a), sign * 16],
          'z',
          8,
        );
      }
    }
    teeth(plate, 'steel', 85, 24, 30, 0);
  });
}

// A very short fan of hot scale at the two heavy metal contacts.
// Project in the assembly frame. These chips never enter the racing bed.
function hotScale(parent, material, radius, x, y, z) {
  const count = 160,
    m = new T.Object3D();
  const debris = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    material,
    count,
  );
  debris.name = 'Colossus / Ejected scale';
  debris.position.set(x, y, z);
  debris.boundingSphere = new T.Sphere(v(), radius + 130);
  parent.add(debris);
  return (age, reduced) => {
    debris.visible = !reduced && age >= 0 && age < 1;
    if (!debris.visible) return;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4,
        scatter = 0.5 + 0.5 * Math.cos(i * 18.93);
      const t = Math.max(0, age - 0.1 * scatter);
      const r = radius + t * (34 + 46 * scatter);
      m.position.set(
        r * Math.cos(a),
        t * (18 + 74 * Math.sin(3.16 * i) - 78 * t),
        r * Math.sin(a),
      );
      const k = (1 - t) * (0.6 + 0.9 * scatter);
      m.rotation.set(0, -a, 0.2 * Math.sin(i) - t);
      m.scale.set(k * 4, k, k);
      m.updateMatrix();
      debris.setMatrixAt(i, m.matrix);
    }
    debris.instanceMatrix.needsUpdate = true;
  };
}

function forging(track, materials, quarry) {
  const group = new T.Group();
  group.name = 'Colossus / Stamping pit';
  const lip = track.jumps[0].takeoff;
  const f = track.sample(lip - 4);
  group.quaternion.copy(f.quaternion);
  group.rotateY(-0.358);
  group.position
    .copy(f.position)
    .addScaledVector(f.right, 275)
    .addScaledVector(f.up, -23);
  const foot = (x, z) => {
    const p = v(x, 0, z).applyQuaternion(group.quaternion).add(group.position);
    return Math.min(-60, quarry.heightAt(p.x, p.z) - p.y - 70);
  };
  const die = 233;
  const frame = fabricate(
    materials,
    'Forging line',
    ({ box, pin, beam, plate }) => {
      // The hearth opens towards the incoming pilot. A trunnion carriage
      // runs the ring upright between the two cast rails, then tips it flat.
      const hearth = -400;
      const base = foot(184, hearth);
      box('cast', [198, 230 - base, 202], [190, (230 + base) / 2, hearth], 14);
      box('dark', [107, 214, 207], [102, 105, hearth], 14);
      pin('hot', 94, 14, [48, 96, hearth], 'x', 36);
      pin('dark', 78, 20, [43, 96, hearth], 'x', 36);
      pin('cast', 64, 22, [42, 96, hearth], 'x', 24);
      for (const side of [-1, 1]) {
        const z = hearth + side * 111;
        box('shell', [236, 238, 45], [85, 103, z], 10);
        box('steel', [82, 63, 48], [4, 17, z], 5);
        beam('steel', [-38, 42, z], [48, 185, z], 22);
        box('shell', [72, 55, 54], [21, 194, z], 5);
        box('dark', [97, 15, 49], [8, 225, z], 3);
        pin('dark', 35, 162, [173, 278, z], 'y', 24);
        pin('steel', 41, 25, [173, 346, z], 'y', 24);
        pin('shell', 38, 78, [173, 288, z], 'y', 24);
        // Deep upper return girder and paired angled bearing legs.
        if (side === 1) {
          box('dark', [32, 34, 633], [109, 216, -106], 5);
          box('shell', [39, 17, 633], [109, 237, -106], 3);
          beam('cast', [113, 2, -158], [113, 217, 6], 27);
          beam('steel', [113, 2, -158], [113, 217, -265], 17);
        }
        // The roller supports sit just below the horizontal working face.
        const x = side * 94;
        box('dark', [38, 37, 835], [x, -25, -101], 3);
        box('steel', [28, 4, 835], [x, -4, -101]);
        for (const z of [-440, -230, -27, 190]) {
          const low = foot(x, z);
          box('cast', [46, -low - 26, 80], [x, (low - 26) / 2, z], 4);
          box('shell', [47, 63, 83], [x, -68, z], 5);
          beam('steel', [x, -42, z + 70], [x, -145, z], 19);
          box('dark', [62, 42, 104], [x, low + 45, z], 3);
        }
        for (let i = 0; i < 22; i++) {
          box('cast', [20, 13, 21], [side * 88, -5, -306 + i * 26], 2);
          pin('dark', 5, 30, [side * 92, -5, -306 + i * 26], 'x', 10);
        }
      }
      for (let i = 0; i < 22; i++)
        pin('machined', 11, 168, [0, -10, -306 + i * 26], 'x', 14);
      // C-shaped main frame straddling the working line. The racing deck
      // remains clear under its long transverse tie.
      for (const z of [die - 80, die + 80]) {
        plate(
          'cast',
          [
            [50, -134],
            [50, -32],
            [114, 14],
            [114, 254],
            [-119, 254],
            [-119, 319],
            [137, 319],
            [181, 276],
            [181, -74],
            [134, -134],
          ],
          54,
          [0, 0, z],
        );
        plate(
          'shell',
          [
            [57, -94],
            [57, -50],
            [127, 9],
            [127, 262],
            [-110, 262],
            [-110, 303],
            [134, 303],
            [167, 268],
            [167, -60],
            [122, -113],
          ],
          58,
          [0, 0, z],
        );
        box('steel', [274, 31, 36], [-251, 272, z], 2);
        box('amber', [295, 8, 63], [8, 257, z], 1);
        beam('cast', [-386, 154, z], [-211, 274, z], 23);
        beam('dark', [-364, 177, z], [-218, 265, z], 9);
        const low = foot(-386, z);
        box('cast', [43, 277 - low, 40], [-386, (277 + low) / 2, z], 3);
        beam('steel', [-310, 265, z], [-386, 127, z], 17);
        box('shell', [53, 32, 46], [-386, 261, z], 3);
        for (const x of [-375, -96, 124]) {
          pin('dark', 19, 64, [x, 278, z], 'z', 12);
          pin('steel', 14, 71, [x, 278, z], 'z', 12);
          pin('cast', 9, 78, [x, 278, z], 'z', 6);
        }
        box('steel', [97, 13, 61], [12, 289, z], 2);
      }
      box('dark', [191, 39, 180], [0, 285, die], 8);
      pin('steel', 66, 28, [0, 256, die], 'y', 32);
      pin('cast', 56, 44, [0, 322, die], 'y', 32);
      pin('dark', 38, 18, [0, 348, die], 'y', 32);
      for (const x of [-58, 58]) {
        pin('cast', 21, 35, [x, 252, die], 'y');
        pin('steel', 16, 69, [x, 302, die], 'y');
        pin('dark', 18, 8, [x, 338, die], 'y');
      }
    },
  );
  const blank = fabricate(materials, 'White hot casting', ({ add }) => {
    const section = [
      [42, -12],
      [45, -15],
      [80, -15],
      [84, -11],
      [84, 11],
      [80, 15],
      [45, 15],
      [42, 12],
      [42, -12],
    ];
    add(
      'billet',
      new T.LatheGeometry(
        section.map(([r, h]) => new T.Vector2(r, h)),
        64,
      ).rotateX(Math.PI / 2),
    );
  });
  const grips = fabricate(
    materials,
    'Tilting carriage',
    ({ box, pin, beam }) => {
      for (const side of [-1, 1]) {
        const x = side * 99;
        pin('steel', 20, 33, [x, 0, 0], 'x');
        pin('amber', 13, 39, [x, 0, 0], 'x');
        pin('dark', 8, 44, [x, 0, 0], 'x', 8);
        beam('cast', [x, 0, 0], [x, -67, -33], 23, 29);
        beam('steel', [x, 0, 0], [x, -67, 37], 16);
        box('shell', [36, 27, 112], [x, -69, 0], 4);
        box('dark', [38, 11, 99], [x, -77, 0], 2);
      }
    },
  );
  // Opposed two-prong tongs bridge the hot cheeks and rest on the
  // trunnions. They travel with the blank, then retract before the blow.
  const jaws = [-1, 1].map((side) => {
    const jaw = fabricate(
      materials,
      'Pivoting die jaws',
      ({ box, plate, pin }) => {
        for (const face of [-1, 1]) {
          plate(
            'jaw',
            [
              [56, 27],
              [65, 34],
              [99, 17],
              [99, -17],
              [65, -34],
              [56, -27],
              [70, 0],
            ].map(([x, y]) => [x * side, y]),
            12,
            [0, 0, face * 21],
          );
          for (const sign of [-1, 1]) {
            box(
              'steel',
              [30, 13, 12],
              [side * 69, sign * 25, face * 23],
              2,
              -side * sign * 0.4,
            );
            box(
              'jaw',
              [13, 15, 17],
              [side * 62, sign * 28, face * 23.5],
              1,
              -side * sign * 0.4,
            );
          }
          pin('shell', 15, 14, [side * 86, 0, face * 25]);
          pin('steel', 10, 18, [side * 86, 0, face * 25], 'z', 8);
          pin('cast', 6, 22, [side * 86, 0, face * 25], 'z', 6);
        }
        box('cast', [19, 28, 50], [side * 94, 0, 0], 3);
      },
    );
    group.add(jaw);
    return { side, jaw };
  });
  group.add(grips);
  const stamped = makePinion(materials);
  stamped.rotation.x = -Math.PI / 2;
  stamped.position.set(0, 18, die);
  const hammer = fabricate(materials, 'Forming press', ({ pin }) => {
    pin('dark', 91, 18, [0, 9, 0], 'y', 32);
    pin('amber', 92, 7, [0, 19, 0], 'y', 32);
    pin('steel', 86, 12, [0, 26, 0], 'y', 32);
    for (const x of [-58, 58]) {
      pin('steel', 17, 35, [x, 46, 0], 'y');
      pin('dark', 19, 6, [x, 48, 0], 'y');
    }
    for (let i = 0; i < 24; i++) {
      const a = (i * tau) / 24;
      pin('cast', 8, 19, [84 * Math.cos(a), 10, 84 * Math.sin(a)], 'y', 8);
    }
  });
  // Model the extended stroke so the moving bounds stay inside the press.
  const stroke = 187;
  const ram = fabricate(materials, 'Piston rods', ({ pin }) => {
    pin('machined', 38, stroke, [0, stroke / 2, 0], 'y', 24);
    for (const x of [-58, 58])
      pin('machined', 13, stroke, [x, stroke / 2, 0], 'y');
  });
  group.add(frame, blank, stamped, hammer, ram);
  const shed = hotScale(group, materials.seal, 82, 0, 32, die);
  function update(s, reduced) {
    const closure =
      smoothstep(s, lip - 62, lip) * (1 - smoothstep(s, lip + 72, lip + 195));
    const hit = s >= lip;
    shed((s - lip) / 208, reduced);
    const at = reduced ? lip - 160 : s;
    const tilt = (smoothstep(at, lip - 146, lip - 69) * Math.PI) / 2;
    const yaw = lerp(Math.PI / 2, 0.82, smoothstep(at, lip - 870, lip - 470));
    const travel = smoothstep(at, lip - 880, lip - 149);
    blank.rotation.set(tilt, yaw, 0, 'YXZ');
    blank.position.set(
      -67 * (1 - smoothstep(at, lip - 810, lip - 600)),
      1 + 84 * Math.cos(tilt) + 16 * Math.sin(tilt),
      lerp(-399, die, travel),
    );
    const release = smoothstep(at, lip - 95, lip - 61);
    const slide = smoothstep(at, lip - 68, lip - 34);
    for (const { side, jaw } of jaws) {
      jaw.quaternion.copy(blank.quaternion);
      jaw.position.copy(blank.position);
      jaw.translateX(side * release * 41);
      jaw.position.y -= slide * 60;
    }
    grips.rotation.y = yaw;
    grips.position.copy(blank.position);
    grips.position.y -= slide * 60;
    grips.scale.y = blank.position.y / 84;
    blank.visible = reduced || !hit;
    stamped.visible = !reduced && hit && s < lip + 1450;
    hammer.position.set(0, reduced ? 197 : lerp(197, 33, closure), die);
    ram.position.set(0, hammer.position.y + 30, die);
    ram.scale.y = (250 - ram.position.y) / stroke;
  }
  return { group, update };
}

function crane(track, materials, quarry) {
  const group = new T.Group();
  group.name = 'Colossus / The great lift';
  const lip = track.jumps[1].takeoff;
  const cross = track.sample(lip - 5);
  const opening = cross.position
    .addScaledVector(cross.tangent, 466)
    .add(v(0, 118, 0));
  const reach = opening.clone().sub(seat).setY(0),
    span = reach.length();
  const x = reach.normalize(),
    y = v(0, 1, 0),
    z = x.clone().cross(y);
  const roof = 1370;
  const bridge = fabricate(
    materials,
    'Overhead casting crane',
    ({ box, beam, pin }) => {
      const end = span + 328;
      for (const side of [-1, 1]) {
        const dz = side * 66;
        for (const y of [0, 72])
          box('steel', [end + 50, 15, 17], [(end - 50) / 2, y, dz], 2);
        for (let i = 0; i < 25; i++) {
          const a = (i / 25) * end;
          beam(
            'shell',
            [a, i % 2 ? 72 : 0, dz],
            [a + end / 25, i % 2 ? 0 : 72, dz],
            13,
          );
          box('cast', [13, 85, 14], [a, 36, dz]);
          if (i % 3 === 0) box('amber', [15, 16, 155], [a, 70, 0]);
        }
      }
      // A frame on the far rim, a second on a quarry bench. The inboard
      // runway continues to the bearing on the excavator's stationary yoke.
      for (const [a, b] of [
        [end - 44, 534],
        [span * 0.57, 148],
      ]) {
        for (const sign of [-1, 1]) {
          const base = seat
            .clone()
            .addScaledVector(x, a)
            .addScaledVector(z, sign * b);
          const floor = quarry.heightAt(base.x, base.z) - roof - 94;
          const u = sign * b;
          box('cast', [72, -floor, 69], [a, floor / 2, u], 4);
          box('shell', [77, -floor * 0.58, 73], [a, floor * 0.3, u], 4);
          box('dark', [103, 48, 116], [a, floor + 79, u], 5);
          box('amber', [84, 18, 78], [a, -155, u], 1);
          for (const t of [-1, 1]) {
            box(
              'dark',
              [8, -floor * 0.48, 8],
              [a + t * 27, floor * 0.32, u + sign * 35],
            );
            for (let i = 0; i < 6; i++)
              box(
                'steel',
                [12, 42, 10],
                [a + t * 27, floor * (0.14 + i * 0.066), u + sign * 39],
              );
          }
          beam('steel', [a, -222, u], [a, 0, sign * 54], 29);
        }
        box('steel', [94, 48, 2 * b + 90], [a, 4, 0], 4);
        for (const sign of [-1, 1])
          pin('amber', 26, 107, [a, 0, sign * b], 'x');
      }
    },
  );
  bridge.position.copy(seat).setY(roof);
  bridge.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  const trolley = fabricate(materials, 'Load traveller', ({ box, pin }) => {
    box('cast', [159, 43, 112], [0, 0, 0], 4);
    box('shell', [162, 17, 129], [0, -13, 0], 3);
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) pin('amber', 17, 37, [i * 56, 22, j * 62]);
    }
  });
  trolley.quaternion.copy(bridge.quaternion);
  const grip = fabricate(materials, 'Locking jaws', ({ box, beam, pin }) => {
    box('dark', [75, 31, 163], [0, 126, 0], 4);
    box('shell', [79, 13, 158], [0, 131, 0], 2);
    box('amber', [76, 6, 161], [0, 113, 0], 1);
    for (const i of [-1, 1]) {
      pin('steel', 22, 65, [0, 122, i * 54], 'x');
      pin('amber', 13, 82, [0, 122, i * 54], 'x');
      for (const j of [-1, 1]) {
        beam('steel', [i * 23, 118, j * 54], [i * 23, 42, j * 34], 11);
        box('amber', [8, 26, 16], [i * 20, 50, j * 35], 1.5);
      }
    }
  });
  const ropes = fabricate(materials, 'Hoist cables', ({ box }) => {
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        for (const y of [-1, 1])
          box('dark', [2, 1, 2], [x * 20, 0.5, z * 45 + y * 5]);
  });
  const gear = makePinion(materials);
  gear.rotation.order = 'YXZ';
  gear.rotation.y = Math.PI / 2;
  group.add(bridge, trolley, ropes, grip, gear);
  const sparks = hotScale(
    group,
    materials.seal,
    4,
    seat.x + 19,
    seat.y - 6,
    seat.z - 85,
  );
  function update(s, angle, reduced) {
    const remaining = GEAR_ENGAGE - s;
    const travel =
      0.94 * smoothstep(s, lip + 337, GEAR_ENGAGE - 103) +
      0.06 * smoothstep(s, GEAR_ENGAGE - 103, GEAR_ENGAGE);
    const offset = lerp(256, 0, smoothstep(s, lip - 650, lip + 221));
    if (reduced) {
      gear.position.copy(s < GEAR_ENGAGE ? opening : seat);
    } else {
      gear.position.copy(opening).addScaledVector(x, offset).lerp(seat, travel);
      gear.position.y = lerp(
        opening.y,
        seat.y,
        smoothstep(s, lip + 310, GEAR_ENGAGE - 146),
      );
    }
    sparks(-remaining / 172, reduced);
    gear.rotation.z = toothPhase - 4 * angle;
    grip.position.copy(gear.position);
    if (remaining < 0)
      grip.position.y += reduced
        ? 186
        : 186 * smoothstep(s, GEAR_ENGAGE, GEAR_ENGAGE + 295);
    trolley.position.copy(gear.position).setY(roof);
    ropes.position.copy(grip.position);
    ropes.position.y += 129;
    ropes.scale.y = roof - ropes.position.y;
  }
  return { group, update };
}

export function createWorksProcess({ track, kit, quarry }) {
  const group = new T.Group();
  group.name = 'Colossus / The forge cycle';
  const hot = new T.MeshStandardMaterial({
    color: '#ff751b',
    emissive: '#ff4d08',
    emissiveIntensity: 2.9,
  });
  const seal = new T.MeshStandardMaterial({
    color: '#ffe6a0',
    emissive: '#ffab37',
    emissiveIntensity: 3.9,
  });
  const rock = new T.MeshStandardMaterial({
    color: '#c4ad92',
    vertexColors: true,
    roughness: 0.9,
  });
  // The cheek retains the heat. Scale cools the two shoulders and the
  // exposed walls, especially inside the bore. Warp both scales of grain
  // in three dimensions so they flow across the chamfers as the jaws tip.
  const billet = appendShaderPatch(
    new T.MeshStandardMaterial({
      color: '#99492a',
      metalness: 0.46,
      roughness: 0.54,
    }),
    '/rolled-billet',
    (shader) => {
      shader.vertexShader = replaceShader(
        shader.vertexShader,
        '#include <common>',
        '#include <common>\nvarying vec3 billetPosition;',
      );
      shader.vertexShader = replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\nbilletPosition=position;',
      );
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <common>',
        '#include <common>\nvarying vec3 billetPosition;',
      );
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <emissivemap_fragment>',
        `
      vec3 bp=billetPosition;
      float br=length(bp.xy);
      vec3 p=bp*.132;
      p+=.72*sin(p.yzx*1.37+p.zxy*.68);
      float clouds=dot(sin(p),cos(p.yzx));
      vec3 q=p*4.7+sin(p.zxy*6.);
      float chips=dot(sin(q),cos(q.zxy));
      float scale=smoothstep(.55,1.6,clouds*.56+chips*.94);
      float depth=abs(bp.z);
      float face=smoothstep(11.,15.,depth)*smoothstep(42.,54.,br)*(1.-smoothstep(73.,85.,br));
      float wall=mix(.12,.35,smoothstep(43.,81.,br))+.18*(1.-smoothstep(1.,12.,depth));
      float heat=clamp(mix(wall,.84,face)+.135*clouds+.07*chips-.38*scale,.02,1.);
      totalEmissiveRadiance+=vec3(.18,.006,.001)+vec3(3.05,.61,.035)*vec3(heat,heat*heat,heat*heat);
    `,
      );
    },
  );
  // A little heat stays in the forged tips. Bake the falloff from the
  // contact pads into the vertex stage, without a moving light.
  const jaw = appendShaderPatch(
    new T.MeshStandardMaterial({
      color: '#574339',
      metalness: 0.55,
      roughness: 0.57,
    }),
    '/hot-grip',
    (shader) => {
      shader.vertexShader = replaceShader(
        shader.vertexShader,
        '#include <common>',
        '#include <common>\nvarying float contactHeat;',
      );
      shader.vertexShader = replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `#include <begin_vertex>
      contactHeat=(1.-smoothstep(54.,81.,abs(position.x)))*(1.-.8*smoothstep(15.,32.,abs(position.z)));
    `,
      );
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <common>',
        '#include <common>\nvarying float contactHeat;',
      );
      shader.fragmentShader = replaceShader(
        shader.fragmentShader,
        '#include <emissivemap_fragment>',
        `
      totalEmissiveRadiance+=vec3(1.43,.27,.018)*contactHeat;
    `,
      );
    },
  );
  const materials = { ...kit.materials, hot, seal, rock, billet, jaw };
  const intake = forging(track, materials, quarry);
  const lift = crane(track, materials, quarry);
  const cutter = createExcavator(track, kit, materials, quarry);
  group.add(intake.group, lift.group, cutter.group);
  let disposed = false;
  function update(frame = {}) {
    const s = processStation(track, frame);
    const reduced = frame.settings?.reducedMotion ?? false;
    // The teeth accelerate as the clutch engages. The wheel is indexed to
    // unwrapped progress, so practice jumps, restarts and replay agree.
    const run = Math.max(0, s - GEAR_ENGAGE);
    const angle = reduced
      ? s >= track.length
        ? Math.PI / 2
        : 0
      : 0.00154 * (run < 380 ? (run * run) / 760 : run - 190);
    intake.update(Math.max(0, s) % track.length, reduced);
    lift.update(s, angle, reduced);
    cutter.update(angle, reduced ? 0 : (frame.time ?? 0));
  }
  update();
  return {
    group,
    update,
    setReflection(texture) {
      for (const material of [hot, seal, rock, billet, jaw]) {
        material.envMap = texture;
        material.envMapIntensity = 0.38;
        material.needsUpdate = true;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.traverse((o) => {
        if (o.isMesh) o.geometry.dispose();
        if (o.isInstancedMesh) o.dispose();
      });
      hot.dispose();
      seal.dispose();
      rock.dispose();
      billet.dispose();
      jaw.dispose();
      group.clear();
    },
  };
}
