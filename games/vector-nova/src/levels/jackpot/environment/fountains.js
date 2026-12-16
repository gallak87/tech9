import * as T from 'three';
import { makeBasin, waterMaterial } from './fountains/basin.js';
import { makeJets, sprayMaterial } from './fountains/spray.js';

// Five fans along the promenade. The middle bank stands proud of the two
// answering pairs, with smaller crossing fans out in front of the show.
function parade() {
  const jets = [];
  for (let bank = -2; bank <= 2; bank++) {
    const x = 60 * bank;
    for (let i = -4; i <= 4; i++) {
      const high = 64 - 9 * Math.abs(bank) - 5 * Math.abs(i);
      jets.push({
        x: x + 1.8 * i,
        z: -10,
        dx: 5.3 * i,
        dz: 24,
        h: high,
        phase: bank * 1.9 + i * 0.21,
        width: 1.1,
      });
    }
  }
  for (let i = -12; i <= 12; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    jets.push({
      x: 11 * i,
      z: -21,
      dx: dir * 17,
      dz: 9,
      h: 12 + 5 * Math.cos(i * 0.5),
      phase: i * 0.63,
      width: 0.64,
    });
  }
  return {
    name: 'Parade',
    x: 145,
    z: 440,
    radius: 30,
    span: 136,
    hole: 0,
    jets,
  };
}

// The high sprays stay along the sides of the landing strip. Only low
// lacing fountains (below the catch deck) cross the flight corridor.
function runway(track, jump) {
  const lip = track.sample(jump.takeoff).position;
  const landing = track.sample(jump.landingStart).position;
  const dir = Math.sign(landing.x - lip.x);
  const start = lip.x - dir * 88;
  const end = landing.x + dir * 310;
  const center = (start + end) / 2,
    radius = 87;
  const span = Math.abs(end - start) / 2 - radius;
  const jets = [];
  const finale = jump.id === 'chute';
  for (const sign of [-1, 1]) {
    if (finale) {
      dropFans(jets, span, sign, dir);
    } else {
      const pairs = Math.ceil((2 * span) / 17);
      for (let i = 0; i <= pairs; i++) {
        const t = i / pairs;
        const crest = 0.5 + 0.5 * Math.sin(i * 0.85);
        const height = 72 + 37 * crest - 30 * t;
        jets.push({
          x: dir * ((2 * t - 1) * span - 12),
          z: sign * 70,
          dx: dir * 28,
          dz: -sign * 24,
          h: height,
          phase: i * 0.37,
          width: 1.35,
        });
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = lip.x - center + dir * (22 + (i * (jump.gap - 44)) / 7);
      // Land each low stream at the far bank of its paired arch.
      jets.push({
        x,
        z: sign * 31,
        dx: dir * 4,
        dz: -sign * 62,
        h: 32 - 9 * Math.abs(1 - i / 3.5),
        phase: i * 0.66,
        width: 1.05,
        tint: finale ? (i % 2 === 0 ? 1 : -1) : 0,
      });
    }
  }
  return {
    name: jump.label,
    x: center,
    z: lip.z,
    span,
    radius,
    hole: 0,
    jets,
    finale,
  };
}

// The second drop has a higher flight path. Five successive pairs of fans
// open outwards, framed by shorter arches between the banks. Even the
// innermost of the tall jets starts 46 m from the centre line.
function dropFans(jets, span, sign, dir) {
  const heights = [141, 197, 161, 138, 99];
  const pitch = span * 0.415;
  for (let bank = 0; bank < heights.length; bank++) {
    const x = dir * (bank - 2) * pitch;
    const tint = bank % 2 === 0 ? 1 : -1;
    for (let i = -3; i <= 3; i++) {
      jets.push({
        x: x + dir * i * 2,
        z: sign * (53 - 2.3 * i),
        dx: dir * 18 * i,
        dz: sign * 20,
        h: heights[bank] * (1 - 0.113 * Math.abs(i)),
        phase: bank * 1.24 + i * 0.18,
        width: 1.96 - Math.abs(i) * 0.14,
        tint,
      });
    }
    if (bank === heights.length - 1) continue;
    for (let i = 0; i < 3; i++) {
      jets.push({
        x: x + dir * i * 5,
        z: sign * 72,
        dx: dir * (pitch - 10 * i),
        dz: -sign * 21,
        h: 76 - 12 * i,
        phase: bank * 0.7 + i * 0.34,
        width: 1.27,
        tint: -tint,
      });
    }
  }
}

// A helical crown around the Horseshoe sculpture, seen both right-way up
// and from the tilted wall. Keep the heart dry for the sculpture footing.
function horseshoe() {
  const jets = [];
  function corona(count, start, end, twist, height, width) {
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count;
      const x = start * Math.cos(a),
        z = start * Math.sin(a);
      jets.push({
        x,
        z,
        dx: end * Math.cos(a + twist) - x,
        dz: end * Math.sin(a + twist) - z,
        h: height * (0.76 + 0.24 * Math.cos(a * 6)),
        phase: a * 3,
        width,
      });
    }
  }
  corona(36, 81, 48, 0.42, 91, 1.35);
  corona(48, 121, 108, -0.27, 41, 0.94);
  return {
    name: 'Horseshoe',
    x: 1100,
    z: -500,
    radius: 134,
    span: 0,
    hole: 24,
    jets,
  };
}

// Shared mipmapped grain for the fine spray and moving water normals.
function makeGrain() {
  const n = 256;
  const data = new Uint8Array(n * n * 4);
  let seed = 4387;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const texture = new T.DataTexture(data, n, n);
  texture.name = 'Jackpot / water grain';
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createFountains({ track, settings }) {
  const group = new T.Group();
  group.name = 'Jackpot / dancing waters';
  const grain = makeGrain();
  const uniforms = { grain: { value: grain }, time: { value: 0 } };
  const water = waterMaterial(uniforms),
    spray = sprayMaterial(uniforms);
  for (const pool of [
    parade(),
    horseshoe(),
    ...track.jumps.map((j) => runway(track, j)),
  ]) {
    const basin = makeBasin(pool, water);
    basin.name = 'Jackpot / ' + pool.name + ' reflecting pool';
    basin.position.set(pool.x, track.groundY, pool.z);
    const jets = makeJets(pool, spray);
    jets.name = 'Jackpot / ' + pool.name + ' fountain jets';
    basin.add(jets);
    group.add(basin);
  }
  return {
    group,
    update(frame) {
      uniforms.time.value = (frame.settings ?? settings)?.reducedMotion
        ? 0
        : (frame.showTime ?? frame.time ?? 0);
    },
    dispose() {
      grain.dispose();
    },
  };
}
