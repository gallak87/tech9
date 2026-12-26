import { createCalderaHeight } from '../environment/geometry.js';
import {
  addLandingBeacons,
  BEACON_HEIGHTS,
  BEACON_REACH,
  RECEIVER_INSET,
  WALL_SPACING,
} from './receiver.js';
import * as THREE from 'three';
import { beveledBoxGeometry } from '@worldkit/environment/industrial';
import { createCindercoilCeramicMaps } from './ceramic-maps.js';
import { createKilnMaterials } from '@worldkit/environment/volcanic';
import {
  CINDERCOIL_RULES,
  sampleSurge,
  ventStation,
  warningStation,
} from '../mechanics.js';
import {
  setCeramicCoordinates,
  setHeatCoordinates,
  fitEdgeMarkings,
} from './surface-finish.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { framePoint } from '../../../track/frames.js';
import {
  beamTransform,
  boxProfile,
  sweepGeometry,
} from '../../../track/geometry.js';
import { createRouteClearance } from '../../../environment/placement.js';
import { spillRoadIntervals, spillOpenings } from '../spill.js';

export function roadIntervals(track) {
  const result = [];
  let start = 0;
  for (const jump of track.jumps) {
    result.push({ start, end: jump.takeoff });
    start = jump.landingStart;
  }
  result.push({ start, end: track.length });
  return result;
}

const transform = (
  track,
  s,
  x,
  y,
  z = 0,
  scale = new THREE.Vector3(1, 1, 1),
) => {
  const frame = track.sample(s);
  return {
    position: framePoint(frame, x, y, z),
    quaternion: frame.quaternion,
    scale,
  };
};

export function createCindercoilRoad({
  track,
  shape = false,
  collisionOnly = false,
  view,
}) {
  const group = new THREE.Group();
  group.name = shape
    ? 'Cindercoil / neutral route'
    : 'Cindercoil / interlocking ceramic raceway';
  const geometries = new Set();
  const textured = !shape && !collisionOnly;
  const zones = track.surgeZones ?? [];
  const heat = zones.map(() => new THREE.Vector2());
  const slots = [];
  for (const zone of zones) {
    if (zone.kind === 'spill') continue;
    slots.push({ station: warningStation(zone), clearance: 9 });
    for (let i = 0; i < CINDERCOIL_RULES.breaths; i++)
      slots.push({
        station: ventStation(zone, i),
        side: zone.side,
        clearance: 15,
      });
  }
  const {
    materials,
    ivory,
    charcoal,
    oxide,
    palePlate,
    darkPlate,
    redPlate,
    blackglass,
    keel,
    edge,
    basalt,
    amber,
    ceramics,
    panels,
  } = createKilnMaterials({ shape, textured, heat });
  const half = track.width / 2;
  if (textured) fitEdgeMarkings(panels, half, track.jumps[0].takeoff);
  const update = ({ time = 0 }) => {
    if (!textured) return;
    zones.forEach((zone, i) => {
      const { boundary, coverage } = sampleSurge(time, zone);
      heat[i].set(boundary ?? 0, coverage);
    });
  };
  update({});
  const ceramicMaps = createCindercoilCeramicMaps(
    textured ? view?.renderer : null,
    ceramics,
  );
  const add = (name, geometry, surface, drivingSurface = false) => {
    if (textured && ceramics.includes(surface))
      setCeramicCoordinates(geometry, panels.includes(surface));
    if (textured && drivingSurface && heat.length)
      setHeatCoordinates(geometry, zones, half);
    geometries.add(geometry);
    const mesh = new THREE.Mesh(geometry, surface);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = !drivingSurface;
    mesh.userData.drivingSurface = drivingSurface;
    mesh.userData.roadSurface = drivingSurface;
    group.add(mesh);
    return mesh;
  };
  const merged = (name, parts, surface, drivingSurface = false) => {
    if (!parts.length) return null;
    const geometry = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    return add(name, geometry, surface, drivingSurface);
  };
  const instanced = (
    name,
    geometry,
    surface,
    placements,
    castShadow = true,
  ) => {
    if (!placements.length) {
      geometry.dispose();
      return null;
    }
    if (textured && ceramics.includes(surface)) setCeramicCoordinates(geometry);
    geometries.add(geometry);
    const mesh = new THREE.InstancedMesh(geometry, surface, placements.length);
    const matrix = new THREE.Matrix4();
    placements.forEach(
      ({ position, quaternion, scale = new THREE.Vector3(1, 1, 1) }, index) => {
        matrix.compose(position, quaternion, scale);
        mesh.setMatrixAt(index, matrix);
      },
    );
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = castShadow;
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  };
  const keelProfile = [
    [half, 0],
    [half + 2.1, -1.1],
    [half + 1.4, -3.8],
    [half - 5.4, -7.8],
    [-half + 5.4, -7.8],
    [-half - 1.4, -3.8],
    [-half - 2.1, -1.1],
    [-half, 0],
  ];
  const intervals = roadIntervals(track);
  const capWidth = 3.65;
  const deckParts = [],
    sideParts = [],
    railParts = [],
    edgeParts = [];
  const palePlates = [],
    darkPlates = [],
    redPlates = [],
    glassPlates = [];
  const lampRecesses = [],
    lamps = [];
  const wallBlocks = [],
    wallCaps = [],
    wallBrackets = [];
  const oxideCaps = [],
    shoulders = [],
    warningTabs = [];
  const isCoil = (s) =>
    s >= track.landmarks.coil.start && s <= track.landmarks.coil.end;
  const vent = track.sections.find(({ id }) => id === 'vent');
  const crown = track.sections.find(({ id }) => id === 'crown');
  const inCrown = (s) => s >= crown.start && s <= crown.end;
  // The two flat runs at the vent need no extra bends between brackets.
  // Keep the denser cut planes everywhere the surface turns or rolls.
  const flat = (from, to) => from >= vent.start && to <= vent.end;
  const wallCuts = ({ start, end }) => {
    const cuts = [
      start,
      ...[vent.start, vent.end].filter((s) => s > start && s < end),
      end,
    ];
    return cuts.slice(1).map((to, i) => ({
      start: cuts[i],
      end: to,
      step: flat(cuts[i], to) ? WALL_SPACING : 4,
    }));
  };
  for (const { start, end } of intervals) {
    if (shape)
      deckParts.push(
        sweepGeometry(
          track,
          [
            [-half, 0],
            [half, 0],
          ],
          { start, end, step: 4 },
        ),
      );
    // Sample at the pier stations (65 + 90n) through the twisting descent.
    // A chord between two seats can lift the keel off a bearing at a crest.
    sideParts.push(
      sweepGeometry(track, keelProfile, {
        start,
        end,
        step: start === 0 ? 5 : 6,
      }),
    );
    for (const side of [-1, 1]) {
      const runs = spillRoadIntervals(track, side, start, end);
      for (const segment of runs.flatMap(wallCuts)) {
        // Sink the curb into the beveled keel and overlap its cap. Omit
        // the buried faces, including under the long straight receiver.
        const skin = (profile) => {
          const points = profile.map(([x, y]) => [side * (half + x), y]);
          return sweepGeometry(
            track,
            side < 0 ? points.reverse() : points,
            segment,
          );
        };
        railParts.push(
          skin([
            [0.025, -0.36],
            [0.025, 1.1],
            [1.25, 1.1],
            [1.25, -1.1],
          ]),
        );
        edgeParts.push(
          skin([
            [0, 1.03],
            [0, 1.17],
            [1.32, 1.17],
            [1.32, 1.03],
          ]),
        );
        shoulders.push(
          sweepGeometry(
            track,
            boxProfile(side * (half + 1.8), -2.3, 2.4, 1.2),
            {
              start: segment.start,
              end: segment.end,
              step: Math.max(8, segment.step),
            },
          ),
        );
      }
    }
    // Seven six-metre columns and two narrow oxide shoulders. Every
    // cassette shares the same three-metre cut planes through the roll.
    // Filter joint relief in the material to avoid coplanar overlays.
    if (!shape) {
      const edges = [-half, -21, -15, -9, -3, 3, 9, 15, 21, half];
      for (let column = 0; column < edges.length - 1; column += 1) {
        const stagger = column % 2 ? 6 : 0;
        for (let rowStart = start - stagger; rowStart < end; rowStart += 12) {
          const from = Math.max(start, rowStart),
            to = Math.min(end, rowStart + 12);
          if (to <= from) continue;
          const row = Math.floor((rowStart - start + stagger) / 12);
          const middle = (from + to) / 2;
          const edgeColumn = Math.min(column, edges.length - 2 - column);
          let parts = palePlates;
          if (edgeColumn === 0) parts = redPlates;
          else if (inCrown(middle))
            parts = edgeColumn === 1 ? palePlates : glassPlates;
          else if (edgeColumn === 1) {
            // Small groups of repaired tiles on the outboard cheeks. Keep
            // the centre field pale for traffic and the three lava events.
            const cycle = (row + column * 7) % 17;
            if (isCoil(middle)) parts = cycle < 4 ? darkPlates : redPlates;
            else if (cycle < 3) parts = darkPlates;
          } else if (isCoil(middle) && column === 4) parts = darkPlates;
          const geometry = sweepGeometry(
            track,
            [
              [edges[column], 0],
              [edges[column + 1], 0],
            ],
            { start: from, end: to, step: flat(from, to) ? 12 : 3 },
          );
          const uv = geometry.attributes.uv;
          const segments = uv.count / 2 - 1;
          for (let index = 0; index < uv.count; index += 1) {
            const distance =
              from + ((to - from) * Math.floor(index / 2)) / segments;
            const u = index % 2;
            uv.setXY(index, row % 2 ? 1 - u : u, (distance - rowStart) / 12);
          }
          parts.push(geometry);
        }
      }
    }
    const inset = start === 0 ? (end - 22) % WALL_SPACING : RECEIVER_INSET;
    for (let s = start + inset; s < end - 7; s += WALL_SPACING) {
      const reach =
        start === track.jumps[0].landingStart &&
        s < start + inset + WALL_SPACING * BEACON_HEIGHTS.length
          ? BEACON_REACH
          : 0;
      for (const side of [-1, 1]) {
        if (
          slots.some(
            (slot) =>
              (!slot.side || slot.side === side) &&
              Math.abs(s - slot.station) < slot.clearance,
          ) ||
          spillOpenings(track, side).some(
            (gap) => s > gap.start - 7 && s < gap.end + 7,
          )
        )
          continue;
        wallBlocks.push(transform(track, s, side * (half + 2.2), 1.9));
        if (textured) {
          lampRecesses.push(transform(track, s, side * (half + 1.85), 2.03));
          lamps.push(transform(track, s, side * (half + 0.72), 2.52));
        }
        const cap = transform(track, s, side * (half + 2.3 + reach / 2), 3.12);
        cap.scale.x += reach / capWidth;
        wallCaps.push(cap);
        wallBrackets.push(transform(track, s, side * (half + 2.6), 0.7));
        if (Math.floor(s / WALL_SPACING) % 4 === 0)
          oxideCaps.push(transform(track, s, side * (half + 2.34), 3.31));
      }
    }
  }
  merged('Continuous ceramic deck / gap omitted', deckParts, ivory, true);
  if (!shape) {
    merged('Broad pale interlocking heat plates', palePlates, palePlate, true);
    merged('Charcoal glazed cassette fields', darkPlates, darkPlate, true);
    merged(
      'Oxide replacement cassettes / furnace reinforcement',
      redPlates,
      redPlate,
      true,
    );
    merged('Cool polished Blackglass cassettes', glassPlates, blackglass, true);
  }
  merged('Deep beveled ceramic box keel', sideParts, keel);
  // Seal the visible box keel at each jump lip; the same faces are collected
  // for physics so a low arrival cannot enter a hollow receiving ramp.
  const faces = THREE.ShapeUtils.triangulateShape(
    keelProfile.map(([x, y]) => new THREE.Vector2(x, y)),
    [],
  );
  const endPositions = [];
  for (const jump of track.jumps)
    for (const [distance, direction] of [
      [jump.takeoff, 1],
      [jump.landingStart, -1],
    ]) {
      const frame = track.sample(distance);
      for (const face of faces) {
        const points = face.map((index) =>
          framePoint(frame, ...keelProfile[index]),
        );
        const normal = points[1]
          .clone()
          .sub(points[0])
          .cross(points[2].clone().sub(points[0]));
        if (normal.dot(frame.tangent) * direction < 0)
          [points[1], points[2]] = [points[2], points[1]];
        for (const point of points) endPositions.push(...point.toArray());
      }
    }
  const endGeometry = new THREE.BufferGeometry();
  endGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(endPositions, 3),
  );
  endGeometry.computeVertexNormals();
  add('Ceramic takeoff and receiving ramp end faces', endGeometry, keel);
  merged('Low continuous inner ceramic curb', railParts, ivory);
  merged('Warm pale continuous edge cap', edgeParts, edge);
  merged('External cantilever shoulder ledges', shoulders, oxide);
  instanced(
    'Slotted kiln-shelf upper wall masses',
    beveledBoxGeometry(2.8, 1.0, 11.4, 0.13),
    ivory,
    wallBlocks,
  );
  instanced(
    'Overhanging kiln-shelf wall caps',
    beveledBoxGeometry(capWidth, 0.48, 13.2, 0.095),
    edge,
    wallCaps,
  );
  instanced(
    'Offset wall cantilever brackets',
    new THREE.BoxGeometry(1.6, 5.0, 1.15),
    oxide,
    wallBrackets,
  );
  instanced(
    'Oxide red wall replacement ends',
    new THREE.BoxGeometry(3.68, 0.2, 2.3),
    oxide,
    oxideCaps,
  );
  if (textured) {
    // Seat the floating lip light in the actual reveal between casts.
    instanced(
      'Recessed lamp backing and ceramic sill',
      new THREE.BoxGeometry(2.48, 2.28, 10.65),
      charcoal,
      lampRecesses,
      false,
    );
    instanced(
      'Warm kiln guide slots',
      new THREE.BoxGeometry(0.38, 0.24, 8.96),
      amber,
      lamps,
      false,
    );
  }
  // Upright outside piers and broad under-deck brackets visibly meet basalt.
  // The shared clearance query rejects any pier that approaches another road,
  // including the raised coil and the lower return beneath its approach.
  const heightAt = createCalderaHeight(track);
  const clearance = createRouteClearance(track, {
    spacing: 5,
    sidePadding: 6,
    localVertical: [-5, 23],
    longitudinalHalfLength: 7,
    supportPadding: 0,
  });
  const piers = [],
    footings = [],
    rockBases = [],
    shoes = [],
    braces = [],
    arms = [],
    collars = [],
    towerArms = [];
  const supportBounds = [];
  const supportSegments = [];
  const corridorFrames = [];
  for (let s = 0; s < track.length; s += 4)
    corridorFrames.push(track.sample(s));
  const beamClears = (from, to) => {
    const steps = Math.ceil(from.distanceTo(to) / 3);
    for (let index = 0; index <= steps; index += 1) {
      const point = from.clone().lerp(to, index / steps);
      for (const frame of corridorFrames) {
        const delta = point.clone().sub(frame.position);
        if (
          Math.abs(delta.dot(frame.tangent)) < 8.5 &&
          Math.abs(delta.dot(frame.right)) < half + 4 &&
          delta.dot(frame.up) > -8.5 &&
          delta.dot(frame.up) < 26
        )
          return false;
      }
    }
    return true;
  };
  const sockets = [];
  const seatArm = (s, frame, offset) => {
    // The centreline tangent misses the pitch of an offset seat on a roll.
    // Follow the local keel chord and bed the socket 20 cm into its underside.
    const seat = (sample) => framePoint(sample, offset, -7.6);
    const normal = seat(track.sample(s + 3))
      .sub(seat(track.sample(s - 3)))
      .cross(frame.right)
      .normalize();
    sockets.push({
      position: seat(frame).addScaledVector(normal, -2.7),
      quaternion: new THREE.Quaternion()
        .setFromUnitVectors(frame.up, normal)
        .multiply(frame.quaternion),
    });
  };
  for (let s = 65; s < track.length; s += 90) {
    if (
      track.jumps.some(
        ({ takeoff, landingStart }) =>
          s > takeoff - 15 && s < landingStart + 12,
      )
    )
      continue;
    const frame = track.sample(s);
    if (isCoil(s)) {
      const center = new THREE.Vector3(...track.landmarks.coil.center);
      const destination = framePoint(frame, 0, -12);
      const radial = destination.clone().sub(center);
      radial.y = 0;
      radial.normalize();
      const anchor = center.addScaledVector(
        radial,
        track.landmarks.coil.towerRadius * 0.51,
      );
      anchor.y = destination.y - 11;
      if (beamClears(anchor, destination)) {
        towerArms.push(beamTransform(anchor, destination, 3.3, 5.2));
        seatArm(s, frame, 0);
        supportSegments.push({
          from: anchor.toArray(),
          to: destination.toArray(),
          kind: 'coil',
        });
      }
      continue;
    }
    if (frame.up.y <= 0) continue;
    // On steep banks keep piers downhill, away from the tilted road.
    const side =
      Math.abs(frame.right.y) > 0.18
        ? -Math.sign(frame.right.y)
        : Math.floor(s / 90) % 2
          ? -1
          : 1;
    const outer = framePoint(frame, side * (half + 12), -17);
    const top = outer.y;
    const bottom = heightAt(outer.x, outer.z) + 3;
    if (
      top < bottom + 12 ||
      !clearance.clears(outer.x, outer.z, 7.5, 9.5, top, 0, bottom)
    )
      continue;
    const position = new THREE.Vector3(outer.x, (top + bottom) / 2, outer.z);
    piers.push({
      position,
      quaternion: new THREE.Quaternion(),
      scale: new THREE.Vector3(7.5, top - bottom, 9.5),
    });
    footings.push({
      position: new THREE.Vector3(outer.x, bottom + 0.5, outer.z),
      quaternion: new THREE.Quaternion(),
    });
    rockBases.push({
      position: new THREE.Vector3(outer.x, bottom - 19, outer.z),
      quaternion: new THREE.Quaternion(),
    });
    // Broader, splayed shoes tie the tall exposed spans into bedrock.
    // Leave the vent's swept launch and recovery corridor unobstructed.
    if (
      (s < 5100 || s > crown.start + 570) &&
      top - bottom > 51 &&
      clearance.clears(outer.x, outer.z, 34, 34, bottom + 40, 0, bottom - 19)
    ) {
      const foot = new THREE.Vector3(outer.x, bottom + 4, outer.z);
      shoes.push({ position: foot, quaternion: new THREE.Quaternion() });
      for (const dx of [-1, 1]) {
        for (const dz of [-1, 1]) {
          const a = foot.clone().add(new THREE.Vector3(dx * 9, 3, dz * 9));
          const b = foot.clone().add(new THREE.Vector3(dx * 2, 32, dz * 3));
          braces.push(beamTransform(a, b, 3.7, 4.3));
        }
      }
    }
    const inner = framePoint(frame, side * 6, -10.5);
    arms.push(beamTransform(outer, inner, 3.5, 5.8));
    seatArm(s, frame, side * 6);
    supportSegments.push({
      from: outer.toArray(),
      to: inner.toArray(),
      kind: 'pier',
    });
    collars.push({
      position: new THREE.Vector3(outer.x, top - 0.8, outer.z),
      quaternion: new THREE.Quaternion(),
    });
    supportBounds.push({
      x: outer.x,
      z: outer.z,
      minY: bottom - 42,
      maxY: top,
      halfX: 9,
      halfZ: 11,
    });
  }
  instanced(
    'Basalt-founded offset ceramic piers',
    beveledBoxGeometry(1, 1, 1, 0.022),
    ivory,
    piers,
  );
  instanced(
    'Wide under-deck bracket arms',
    beveledBoxGeometry(1, 1, 1, 0.018),
    oxide,
    arms,
  );
  instanced(
    'Coil tower radial cantilevers / clearance filtered',
    new THREE.BoxGeometry(1, 1, 1),
    oxide,
    towerArms,
  );
  if (sockets.length)
    instanced(
      'Ceramic keel bearing sockets',
      beveledBoxGeometry(7.2, 5.4, 7.2, 0.28),
      charcoal,
      sockets,
    );
  instanced(
    'Pier spread foundation blocks',
    beveledBoxGeometry(13, 4.5, 15, 0.32),
    keel,
    footings,
  );
  instanced(
    'Columnar basalt stable support plinths',
    naturalPlinthGeometry(),
    basalt,
    rockBases,
  );
  instanced(
    'Splayed pier braces',
    new THREE.BoxGeometry(1, 1, 1),
    oxide,
    braces,
  );
  instanced(
    'Flared kiln pier shoes',
    new THREE.CylinderGeometry(14, 17, 12, 8),
    keel,
    shoes,
  );
  instanced(
    'Ceramic pier bearing capitals',
    beveledBoxGeometry(10.5, 3.2, 12.5, 0.28),
    oxide,
    collars,
  );

  // The paired chevrons are exclusive to the open lip.
  const markerParts = [],
    markerBacks = [];
  const markerAt = (s, side) => {
    const frame = track.sample(s);
    const local = [
      [-1.6, 1.35],
      [0, 2.6],
      [1.6, 1.35],
      [1.6, 0.5],
      [0, 1.7],
      [-1.6, 0.5],
    ];
    const positions = [];
    for (const index of [0, 1, 5, 1, 4, 5, 1, 2, 4, 2, 3, 4]) {
      const [x, y] = local[index];
      const p = framePoint(frame, side * (half + 2.3) + x, y + 2.7, -0.35);
      positions.push(p.x, p.y, p.z);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.computeVertexNormals();
    markerParts.push(geometry);
    markerBacks.push(transform(track, s, side * (half + 2.3), 4.25));
  };
  for (const jump of track.jumps) {
    for (let index = 0; index < 3; index += 1) {
      const s = jump.takeoff - 22 - index * 24;
      markerAt(s, 1);
      markerAt(s, -1);
      warningTabs.push(transform(track, s, 0, -5.1));
    }
  }
  merged('Large amber direction and launch chevrons', markerParts, amber);
  instanced(
    'Ceramic braking and landing marker backboards',
    new THREE.BoxGeometry(4.6, 3, 0.6),
    charcoal,
    markerBacks,
  );
  if (!shape) addLandingBeacons({ track, instanced, materials });
  instanced(
    'Vent approach underside ceramic reinforcement ribs',
    new THREE.BoxGeometry(track.width - 1, 1.8, 3),
    oxide,
    warningTabs,
  );
  group.userData.roadIntervals = intervals;
  group.userData.surfaceConstruction =
    'Single tessellation / staggered 6 x 12 m ceramic cassettes / no coplanar overlay';
  group.userData.supportBounds = supportBounds;
  group.userData.supportSegments = supportSegments;
  group.userData.supportCounts = {
    piers: piers.length,
    coilArms: towerArms.length,
  };
  group.userData.identity =
    'Heat-shield cassettes / deep ceramic keel / open kiln-shelf walls';
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const mesh of group.children) if (mesh.isInstancedMesh) mesh.dispose();
    for (const geometry of geometries) geometry.dispose();
    for (const surface of materials) surface.dispose();
    ceramicMaps.dispose();
  };
  group.traverse((object) => {
    object.updateMatrix();
    object.matrixAutoUpdate = false;
  });
  return {
    group,
    ready: ceramicMaps.ready,
    update,
    setReflection(texture) {
      if (disposed || !textured) return;
      for (const surface of ceramics) {
        surface.envMap = texture;
        surface.envMapIntensity = surface === blackglass ? 0.72 : 0.55;
        surface.needsUpdate = true;
      }
    },
    dispose,
  };
}

function naturalPlinthGeometry() {
  const geometry = new THREE.CylinderGeometry(12, 16, 46, 9, 5);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    const factor = 1 + 0.045 * Math.sin(y * 0.32 + Math.atan2(z, x) * 3);
    positions.setXYZ(i, x * factor, y, z * factor);
  }
  geometry.computeVertexNormals();
  return geometry;
}
