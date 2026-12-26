import * as T from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import {
  ROCKS,
  ROCKFALLS,
  ROCK_PERIOD,
  gravelCover,
  sampleRock,
  secondLap,
} from '../rockfall.js';
import {
  sampleEjector,
  EJECTOR_RULES,
  CROSSFEED_RULES,
  crossfeedTravel,
} from '../mechanics.js';
import { oreFeeds, deckPoint } from './ore-feeds.js';

// Fresh ochre fracture edges, dark bedding planes and a light quartz seam.
// Keep the strata in local space: they tumble with each piece.
function limestone(detail = 3) {
  const g = new T.IcosahedronGeometry(1, detail);
  const a = g.attributes.position,
    colors = [];
  const p = new T.Vector3(),
    c = new T.Color(),
    ash = new T.Color('#f2dbb6');
  for (let i = 0; i < a.count; i++) {
    p.fromBufferAttribute(a, i);
    // Intersect the rounded envelope with oblique fracture planes.
    const edge = Math.max(
      0.88,
      1.17 * p.y + 0.37 * p.x - 0.35 * p.z,
      -1.12 * p.y + 0.14 * p.x - 0.23 * p.z,
      1.14 * p.x + 0.24 * p.z,
      -1.03 * p.x + 0.35 * p.y + 0.36 * p.z,
      1.14 * p.z + 0.38 * p.y - 0.14 * p.x,
      -1.12 * p.z - 0.39 * p.y - 0.23 * p.x,
      0.73 * p.z - 0.75 * p.y - 0.43 * p.x,
    );
    p.multiplyScalar(
      (1 + 0.021 * Math.sin(19 * p.x + 8 * p.y) * Math.cos(21 * p.z)) / edge,
    );
    const h = p.y + 0.29 * p.z - 0.24 * p.x;
    const layer = 0.44 + 0.29 * Math.sin(h * 14) + 0.21 * Math.cos(h * 7.8);
    c.set('#a4876b').lerp(ash, layer);
    if (h < -0.51) c.multiplyScalar(0.67);
    colors.push(c.r, c.g, c.b);
    a.setXYZ(i, p.x, p.y, p.z);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function oreMaterial() {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    flatShading: true,
  });
  return appendShaderPatch(m, '/broken-limestone-v1', (shader) => {
    shader.vertexShader = replaceShader(
      shader.vertexShader,
      '#include <common>',
      '#include <common>\nvarying vec3 block;',
    );
    shader.vertexShader = replaceShader(
      shader.vertexShader,
      '#include <begin_vertex>',
      '#include <begin_vertex>\nblock=position;',
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <common>',
      '#include <common>\nvarying vec3 block;',
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <map_fragment>',
      `
      #ifdef USE_MAP
        vec3 n=normalize(cross(dFdx(block),dFdy(block)));
        vec3 w=n*n;
        w*=w;
        w/=max(.001,w.x+w.y+w.z);
        vec3 p=block*.76;
        float grit=texture2D(map,p.xy+.17).r*w.z+texture2D(map,p.yz+.42).g*w.x+texture2D(map,p.zx+.24).r*w.y;
        float h=p.y+p.x*.27-p.z*.19;
        float vein=texture2D(map,vec2(p.x-p.z*.4,h)*.23+.36).r;
        vec3 shade=mix(vec3(.35,.39,.44),vec3(1.04,.96,.88),smoothstep(.07,.29,vein));
        float calcite=1.-smoothstep(.006,.029,abs(h-.16-.15*grit+.1*vein));
        float joint=1.-smoothstep(.015,.031,abs(h+.22-.15*vein));
        diffuseColor.rgb=mix(diffuseColor.rgb*shade,vec3(1.,.86,.66),calcite*.76)
          *clamp(.1+3.55*grit,.18,1.72)*(1.-.68*joint);
      #endif
    `,
    );
  });
}

const flat = new T.Vector3(0, 0, 1);
function spot(dust = false) {
  const m = new T.MeshBasicMaterial({
    color: 'white',
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  m.customProgramCacheKey = () => (dust ? 'stone-dust' : 'stone-shadow');
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <color_fragment>',
      '#include <color_fragment>\n' +
        (dust
          ? `
       vec2 p=vUv*2.-1.;
       float rim=.09*sin(p.x*8.+p.y*6.)+.12*cos(p.x*6.-p.y*9.);
       diffuseColor.a*=.28*(1.-smoothstep(.04,.95,length(p)+rim));
       `
          : `
       float r=length(2.*vUv-1.);
       diffuseColor.a*=.56*diffuseColor.r*(1.-smoothstep(.15,1.,r));
       diffuseColor.rgb=vec3(.03,.02,.016);
       `),
    );
  };
  m.defines = { USE_UV: '' };
  return m;
}

function stonesOnSheet(track, stone, ore, random) {
  const gravel = new T.InstancedMesh(stone, ore, 960);
  gravel.name = 'Colossus / loose gravel across the outside line';
  const m = new T.Object3D();
  for (let i = 0; i < gravel.count;) {
    const s =
      ROCKFALLS[0].start + random() * (ROCKFALLS[0].end - ROCKFALLS[0].start);
    const x = -35 + random() * 33;
    if (!gravelCover(s, x)) continue;
    const f = track.sample(s);
    m.position.copy(deckPoint(f, x, 0.14));
    m.quaternion.copy(f.quaternion);
    m.rotateY(random() * 6.28);
    m.scale.set(1, 0.42, 0.78).multiplyScalar(0.17 + random() ** 3 * 0.85);
    m.updateMatrix();
    gravel.setMatrixAt(i++, m.matrix);
  }
  gravel.receiveShadow = true;
  return gravel;
}

export function createColossusRockfall({ track, kit, shape = false, quarry }) {
  let seed = 138041,
    disposed = false;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const group = new T.Group();
  group.name = 'Colossus / second shift';
  const stone = limestone(),
    chip = limestone(0);
  const ore = oreMaterial();
  const sources = oreFeeds(track, kit, ore, stone, random);
  const shadow = spot(),
    dust = spot(true);
  const lamp = new T.MeshStandardMaterial({
    color: '#f29d44',
    emissive: '#ff8611',
    emissiveIntensity: 4,
  });
  const moving = new T.Group();
  group.add(sources.group, moving);
  const instances = (name, geometry, material, count) => {
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.name = 'Colossus / ' + name;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    moving.add(mesh);
    return mesh;
  };
  const boulders = instances('rolling quarry loads', stone, ore, ROCKS.length);
  boulders.castShadow = boulders.receiveShadow = true;
  const incoming = instances('hopper loads', stone, ore, ROCKS.length);
  incoming.castShadow = incoming.receiveShadow = true;
  const shards = instances('loose spalls', chip, ore, 600);
  const quarryShadows = instances(
    'rock contact shadows',
    new T.PlaneGeometry(),
    shadow,
    ROCKS.length,
  );
  const puffs = instances('powder on impact', new T.PlaneGeometry(), dust, 110);
  quarryShadows.setColorAt(0, new T.Color(1, 1, 1));
  puffs.setColorAt(0, new T.Color(1, 1, 1));
  const lamps = instances(
    'live bucket warning lamps',
    new T.BoxGeometry(),
    lamp,
    12,
  );
  const gravel = stonesOnSheet(track, chip, ore, random);
  moving.add(gravel);
  const transform = new T.Object3D();
  function stamp(mesh, position, size, q) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    transform.position.copy(position);
    transform.quaternion.copy(q);
    if (typeof size === 'number') transform.scale.setScalar(size);
    else transform.scale.copy(size);
    transform.updateMatrix();
    mesh.setMatrixAt(mesh.count++, transform.matrix);
  }
  const opacity = new T.Color(),
    chalk = new T.Color('#dfc399');
  const look = new T.Quaternion();
  function powder(point, height, size, age) {
    if (age <= 0 || age >= 1 || puffs.count >= puffs.instanceMatrix.count)
      return;
    const scale = size * Math.sin(age * Math.PI) ** 0.45;
    puffs.setColorAt(puffs.count, chalk);
    stamp(puffs, point, new T.Vector3(scale, scale * height, 1), look);
  }
  const spin = new T.Quaternion();
  const samples = Array.from({ length: 36 }, () => ({
    x: (random() - 0.5) * 2,
    z: (random() - 0.5) * 2,
    y: 0.15 + 0.85 * random(),
    axis: new T.Vector3(random(), random(), random()).normalize(),
  }));
  const shapes = [
    new T.Vector3(1.04, 0.94, 1),
    new T.Vector3(0.93, 1.08, 0.91),
    new T.Vector3(0.92, 0.94, 1.04),
  ];
  const sizes = ROCKS.map((rock, i) =>
    shapes[i % shapes.length].clone().multiplyScalar(rock.radius),
  );
  // Keep each piece's mineral tint as it transfers from hopper to bed.
  const strata = [0xffe2bf, 0xffffff, 0xd6ced1, 0xf4e5d4].map(
    (tint) => new T.Color(tint),
  );
  const axes = ROCKS.map(() => new T.Vector3(random(), 0.1, 1).normalize());
  const feet = ROCKFALLS.map((area) => track.sample(area.distance));
  const ram = track.ejectors[1],
    edge = track.sample(ram.distance);
  function spray(at, dt, radius, normal, phase, strength) {
    if (dt < 0 || dt >= 0.65) return;
    const count = strength === 1 ? 10 : 22;
    for (let i = 0; i < count; i++) {
      const p = samples[(i + phase) % samples.length];
      const a = radius * strength * (0.65 + dt * 3);
      const h = radius * strength * 2.8 * p.y * dt + 7 * dt - 13 * dt * dt;
      const pos = at
        .clone()
        .add(new T.Vector3(p.x, 0, p.z).multiplyScalar(a))
        .addScaledVector(normal, h);
      if (i < 3) powder(pos, 0.68, 6 * strength + radius * 1.6, dt / 0.65);
      stamp(
        shards,
        pos,
        (0.18 + p.y * 0.42) * strength * (1 - dt / 0.65),
        spin.setFromAxisAngle(p.axis, dt * 11),
      );
    }
  }
  // Start each block inside its hopper. Carry the size, axis and spin
  // through the lip into the live trajectory without a cut at release.
  function feedRock(rock, index, time) {
    const until = T.MathUtils.euclideanModulo(rock.offset - time, ROCK_PERIOD);
    const breaker = rock.area.id === 'breaker';
    const lead = breaker ? 1.14 : 1.65;
    if (!until || until > lead) return;
    const [x, y, z] = rock.origin;
    const [hopper, top] = rock.area.feed;
    const t = until / lead;
    const at = deckPoint(
      feet[ROCKFALLS.indexOf(rock.area)],
      T.MathUtils.lerp(x, breaker ? 43 : hopper + 8, t),
      T.MathUtils.lerp(y, breaker ? 82 : top - 6, t),
      z,
    );
    incoming.setColorAt(incoming.count, strata[index % strata.length]);
    stamp(
      incoming,
      at,
      sizes[index],
      spin.setFromAxisAngle(
        axes[index],
        index + (until * rock.across) / rock.radius,
      ),
    );
  }

  function looseFeed(time, detail) {
    for (let i = 0; i < feet.length; i++) {
      const f = feet[i];
      const height = [25, 31, 34][i],
        x = [-4, 32, 24][i];
      for (const z of [-19, 19]) {
        stamp(
          lamps,
          deckPoint(f, x, height + 3, z),
          new T.Vector3(4, 1.7, 1.7),
          f.quaternion,
        );
        stamp(
          lamps,
          deckPoint(f, 39, 7, z),
          new T.Vector3(1.3, 3, 2.2),
          f.quaternion,
        );
      }
      if (!detail) continue;
      for (let j = 0; j < samples.length; j++) {
        const p = samples[j];
        const dt = T.MathUtils.euclideanModulo(time + j * 0.73, 1.36);
        const h = height - 10 * dt - 13 * dt * dt;
        if (h < 0.4) continue;
        const pos = deckPoint(
          f,
          x - (i === 0 ? 12 : 23) * dt + p.x * 2,
          h,
          p.z * 14 + dt * 6,
        );
        stamp(
          shards,
          pos,
          0.24 + p.y * 0.46,
          spin.setFromAxisAngle(p.axis, time * 6),
        );
      }
    }
  }

  // Return-side chips are swept out through the open bay by the actual
  // ejector face. Their pocket lies outside both hull and road bounds.
  function discharge(time) {
    const state = sampleEjector(time, ram);
    const since = state.phase - EJECTOR_RULES.warning - EJECTOR_RULES.stroke;
    const reloading = T.MathUtils.smoothstep(since, 0.8, 2.2);
    for (const p of samples) {
      const x = -41 - Math.abs(p.x) * 7;
      let at = x,
        y = p.y * 3;
      if (since < 0) at = Math.min(x, state.lateral - ram.width / 2 - 1);
      else if (since < 1) {
        at = -55 - (48 + 12 * p.y) * since;
        y += 5 * since - 13 * since * since;
      } else {
        y -= (1 - reloading) * 8;
      }
      stamp(
        shards,
        deckPoint(edge, at, y, p.z * 11),
        1.3 + p.y,
        spin.setFromAxisAngle(p.axis, at * 0.32),
      );
    }
  }

  // The grinder carries fragments away from the falling boulders.
  const width = CROSSFEED_RULES.outer - CROSSFEED_RULES.inner;
  const residue = [2, 3].flatMap((index) => {
    const belt = track.belts[index];
    return Array.from({ length: 84 }, () => ({
      f: track.sample(
        belt.start + 10 + random() * (belt.end - belt.start - 20),
      ),
      offset: random() * width,
      side: belt.side,
      scale: 0.2 + random() ** 2 * 0.82,
    }));
  });
  function drift(time) {
    for (const [i, { f, offset, scale, side }] of residue.entries()) {
      const travel = T.MathUtils.euclideanModulo(
        crossfeedTravel(time) + offset,
        width,
      );
      const size =
        scale *
        T.MathUtils.smoothstep(travel, 0, 3) *
        (1 - T.MathUtils.smoothstep(travel, width - 4, width));
      if (size < 0.01) continue;
      const pos = deckPoint(
        f,
        side * (CROSSFEED_RULES.inner + travel),
        0.86 + size * 0.4,
      );
      if (i % 8 === 0) powder(pos, 0.48, 6 + size * 4, travel / width);
      stamp(
        shards,
        pos,
        new T.Vector3(size, 0.66 * size, 0.8 * size),
        spin.setFromAxisAngle(samples[i % 36].axis, travel * 0.31),
      );
    }
  }
  const batches = [boulders, incoming, shards, quarryShadows, lamps, puffs];
  function update({
    state = {},
    time = state.time ?? 0,
    settings = {},
    motion,
    camera,
  } = {}) {
    if (!ore.map && quarry?.material?.map) {
      ore.map = quarry.material.map;
      ore.needsUpdate = true;
    }
    if (camera?.quaternion) look.copy(camera.quaternion);
    const active = secondLap(track, state.distance);
    sources.update(active, time);
    moving.visible = active;
    if (!active) return;
    const broken = (motion?.motion ?? motion)?.rockfall?.broken ?? [];
    const detail = !shape && !settings.reducedMotion;
    for (const mesh of batches) mesh.count = 0;
    for (const [i, rock] of ROCKS.entries()) {
      feedRock(rock, i, time);
      const p = sampleRock(track, rock, time);
      if (!p) continue;
      if (detail && rock.area.id === 'breaker' && p.age < 0.65) {
        spray(
          deckPoint(feet[2], 24, 32, rock.origin[2]),
          p.age,
          rock.radius,
          feet[2].up,
          i,
          1,
        );
      }
      const hit = broken.find((hit) => hit.key === p.key);
      if (hit) {
        const at = sampleRock(track, rock, hit.time);
        if (detail && at)
          spray(at.position, time - hit.time, rock.radius, at.normal, i, 2.2);
        continue;
      }
      boulders.setColorAt(boulders.count, strata[i % strata.length]);
      stamp(
        boulders,
        p.position,
        sizes[i],
        spin.setFromAxisAngle(axes[i], i - (p.age * rock.across) / rock.radius),
      );
      const surface = p.position
        .clone()
        .addScaledVector(p.normal, 0.17 - p.height);
      const r = rock.radius * 2.65;
      const shade = 1 - T.MathUtils.smoothstep(p.height - rock.radius, 0, 6);
      if (Math.abs(p.lateral) < 35 && shade > 0) {
        quarryShadows.setColorAt(
          quarryShadows.count,
          opacity.setRGB(shade, shade, shade),
        );
        stamp(
          quarryShadows,
          surface,
          new T.Vector3(r, r, 1),
          spin.setFromUnitVectors(flat, p.normal),
        );
      }
      if (detail && p.dt >= 0 && p.dt < 0.65) {
        const f = track.sample(rock.area.distance + rock.z);
        spray(deckPoint(f, rock.x, 0.4), p.dt, rock.radius, f.up, i, 1);
      }
    }
    looseFeed(time, detail);
    if (detail) {
      drift(time);
      discharge(time);
    }
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
  update();
  return {
    group,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      const geometry = new Set();
      group.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        if (o.geometry) geometry.add(o.geometry);
      });
      geometry.forEach((g) => g.dispose());
      for (const m of [ore, shadow, lamp, dust]) m.dispose();
      group.clear();
    },
  };
}
