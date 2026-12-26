import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createIndustrialKit,
  createConvoyMachinery,
  bindConvoyMachinery,
} from '@worldkit/environment/industrial';
import { beamTransform } from '../../track/geometry.js';
import { sampleCarrierMotion } from './motion.js';

const ONE = new T.Vector3(1, 1, 1);
const UP = new T.Vector3(0, 1, 0);

const ROLES = [
  'loading and roller handling',
  'port hydraulic outrigger',
  'exposed radiator balcony',
  'starboard service workshop',
  'suspended freight galleries',
  'port drive machinery',
  'passing-deck cooling banks',
  'upper return workshop',
  'overhead crane works',
  'saltwind heat exchange',
  'procession service terminus',
];

/** Carrier-specific work districts. Worldkit supplies the manufactured parts;
 * Nomad owns the seated load beds, arrangement, motion and racing exclusions.
 * The finish is borrowed. All packed buffers and the kit are owned here.
 */
export function createNomadDistricts({ track, finish = null, shape = false }) {
  const group = new T.Group();
  group.name = 'Nomad / carrier working districts';
  const report = {
    source: '@worldkit/environment/industrial',
    carriers: [],
    assemblies: 0,
    batches: 0,
    instances: 0,
    triangles: 0,
  };
  group.userData.nomadDistricts = report;
  if (shape)
    return {
      group,
      report,
      update() {},
      dispose() {
        group.clear();
      },
    };

  const kit = createIndustrialKit();
  const machinery = createConvoyMachinery(kit.materials);
  const prototypes = { ...kit.prototypes, ...machinery.prototypes };
  kit.materials.shell.color.set('#aca696');
  kit.materials.shell.roughness = 0.48;
  kit.materials.shell.clearcoat = 0.22;
  kit.materials.dark.color.set('#28363d');
  kit.materials.dark.roughness = 0.7;
  // The kit's world-space finish is useful for buildings. Moving carrier
  // machinery instead retains its own assembly-local substrate and tool axes.
  for (const parts of Object.values(prototypes))
    for (const part of parts)
      if (!part.geometry.attributes.industrialCoord)
        part.geometry.setAttribute(
          'industrialCoord',
          part.geometry.attributes.position.clone(),
        );
  bindConvoyMachinery(kit.materials, finish);
  const roots = new Map(),
    packed = [],
    owned = new Set(),
    boxCache = new Map();
  const placements = [];
  let disposed = false;

  const ownGeometry = (geometry) => {
    if (geometry.index) {
      const flat = geometry.toNonIndexed();
      geometry.dispose();
      geometry = flat;
    }
    if (!geometry.attributes.industrialCoord)
      geometry.setAttribute(
        'industrialCoord',
        geometry.attributes.position.clone(),
      );
    owned.add(geometry);
    return geometry;
  };
  function boxGeometry(size) {
    const key = size.join('/');
    if (!boxCache.has(key))
      boxCache.set(
        key,
        ownGeometry(
          new RoundedBoxGeometry(
            ...size,
            1,
            Math.min(0.45, Math.min(...size) * 0.12),
          ),
        ),
      );
    return boxCache.get(key);
  }
  const unitBox = boxGeometry([1, 1, 1]);
  // Square rolled stock for the recessed support webs. The visible
  // top deck and longitudinal bearings retain their formed lip profiles.
  const webStock = ownGeometry(new T.BoxGeometry(1, 1, 1));
  function rootFor(carrier) {
    const root = new T.Group();
    root.name = `Nomad / ${carrier.name} working district`;
    root.userData.carrierId = carrier.id;
    root.position.copy(carrier.origin);
    root.quaternion.copy(carrier.quaternion);
    root.scale.copy(carrier.scale);
    group.add(root);
    roots.set(carrier.id, root);
    return { root, byMaterial: new Map(), carrier, records: [] };
  }
  function put(district, geometry, material, matrix, name) {
    if (!district.byMaterial.has(material))
      district.byMaterial.set(material, []);
    district.byMaterial.get(material).push({ geometry, matrix, name });
  }
  function plate(
    district,
    center,
    size,
    material = kit.materials.dark,
    name = 'fitted load-bed plate',
  ) {
    put(
      district,
      boxGeometry(size),
      material,
      new T.Matrix4().makeTranslation(...center),
      name,
    );
  }
  function beam(
    district,
    from,
    to,
    width = 1.8,
    depth = width,
    material = kit.materials.steel,
    geometry = unitBox,
  ) {
    const pose = beamTransform(
      new T.Vector3(...from),
      new T.Vector3(...to),
      width,
      depth,
    );
    put(
      district,
      geometry,
      material,
      new T.Matrix4().compose(pose.position, pose.quaternion, pose.scale),
      'connected load-bed brace',
    );
  }
  function feed(district, points, radius = 0.75) {
    const path = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
      false,
      'centripetal',
    );
    const geometry = ownGeometry(
      new T.TubeGeometry(
        path,
        Math.max(12, points.length * 4),
        radius,
        8,
        false,
      ),
    );
    put(
      district,
      geometry,
      kit.materials.dark,
      new T.Matrix4(),
      'seated pressure feed',
    );
  }
  function assembly(
    district,
    name,
    {
      x = 0,
      z = 0,
      scale = ONE,
      yaw = 0,
      plane = 130,
      ceiling = false,
      title = name,
    } = {},
  ) {
    const parts = prototypes[name];
    if (!parts) throw new Error('Unknown Nomad district assembly: ' + name);
    const q = new T.Quaternion().setFromAxisAngle(UP, yaw);
    const stretch = Array.isArray(scale) ? new T.Vector3(...scale) : scale;
    const orientation = new T.Matrix4().compose(new T.Vector3(), q, stretch);
    const bounds = new T.Box3();
    for (const part of parts) {
      if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
      bounds.union(part.geometry.boundingBox.clone().applyMatrix4(orientation));
    }
    const y = plane - (ceiling ? bounds.max.y : bounds.min.y);
    const matrix = new T.Matrix4().compose(new T.Vector3(x, y, z), q, stretch);
    for (const part of parts)
      put(district, part.geometry, part.material, matrix, title);
    const record = {
      name,
      title,
      carrierId: district.carrier.id,
      sourcePlane: plane,
      attachment: ceiling
        ? 'underside of retained roof'
        : 'retained roof or seated outrigger load bed',
      min: bounds.min
        .clone()
        .add(new T.Vector3(x, y, z))
        .toArray(),
      max: bounds.max
        .clone()
        .add(new T.Vector3(x, y, z))
        .toArray(),
    };
    district.records.push(record);
    placements.push(record);
    report.assemblies++;
    return record;
  }
  // The side boxes are service beds seated through the actual upper wall
  // sockets at X±90/Y95/Z±95. Their upper load beds sit well beyond the broad
  // receivers; the fixed hull shoes retain their real attachment positions.
  function outrigger(district, side, z = 80, outboardOffset = 0) {
    plate(district, [side * (147 + outboardOffset), 128.4, z], [34, 3.2, 128]);
    for (const anchorZ of [-95, 88]) {
      const targetZ = T.MathUtils.clamp(anchorZ, z - 54, z + 54);
      beam(
        district,
        [side * 90, 95, anchorZ],
        [side * (160 + outboardOffset), 126.8, targetZ],
        3.4,
        3.4,
      );
      beam(
        district,
        [side * 90, 95, anchorZ],
        [side * (134 + outboardOffset), 126.8, targetZ],
        2.5,
        2.5,
      );
      plate(
        district,
        [side * 90, 95, anchorZ],
        [3, 9, 9],
        kit.materials.cast,
        'wall-socket bearing shoe',
      );
    }
    return 130;
  }
  // Two triangulated webs transfer the load into the vertical outer wall.
  // Source panels have their broad face at x=±90 from y=79 to 104.
  // Keep each shoe on a solid panel, including on the portal carriers.
  function cradle(district, x, z, width, depth, stations) {
    const side = Math.sign(x);
    const reach = width * 0.42;
    for (const offset of [-reach, reach]) {
      plate(
        district,
        [x + offset, 122.4, z],
        [5.4, 10, depth],
        kit.materials.cast,
        'deep longitudinal bearer',
      );
      plate(
        district,
        [x + offset, 121, z],
        [5.65, 1.65, depth - 0.6],
        kit.materials.steel,
        'wear flange',
      );
    }
    for (const station of stations) {
      plate(
        district,
        [side * 90, 95, station],
        [4.5, 12, 7],
        kit.materials.cast,
        'shoulder load shoe',
      );
      const foot = [side * 91, 95, station];
      const topZ = T.MathUtils.clamp(
        station,
        z - depth * 0.43,
        z + depth * 0.43,
      );
      for (const offset of [-reach, reach]) {
        beam(
          district,
          foot,
          [x + offset, 123.5, topZ],
          5.6,
          4.2,
          kit.materials.steel,
          webStock,
        );
      }
    }
  }
  function machine(district, name, x, z, stations, title, scale = 1) {
    // Cancel the carrier's longitudinal stretch so the cast wheels and
    // pressure vessels remain circular on every hull length.
    const fit = (scale * district.carrier.scale.x) / district.carrier.scale.z;
    const placed = assembly(district, name, {
      x,
      z,
      scale: [scale, scale, fit],
      plane: 130,
      title,
    });
    const width = placed.max[0] - placed.min[0] + 4;
    const depth = Math.max(
      placed.max[2] - placed.min[2] + 6,
      stations[1] - stations[0] + 8,
    );
    plate(
      district,
      [x, 128.4, z],
      [width, 3.2, depth],
      kit.materials.dark,
      'seated machinery deck',
    );
    cradle(district, x, z, width, depth, stations);
  }

  function roofCooling(
    district,
    side,
    z = 80,
    title = 'outboard cooling bank',
    outboardOffset = 0,
  ) {
    outrigger(district, side, z, outboardOffset);
    assembly(district, 'coolingBank', {
      x: side * (148 + outboardOffset),
      z,
      plane: 130,
      scale: [0.2, 0.34, 0.62],
      title,
    });
    feed(
      district,
      [
        [side * 90, 95, 88],
        [side * (166 + outboardOffset), 101, 88],
        [side * (166 + outboardOffset), 142, z + 15],
        [side * (154 + outboardOffset), 145, z + 15],
      ],
      1.1,
    );
  }
  function roofHydraulic(
    district,
    side,
    z = 70,
    title = 'outboard hydraulic workshop',
  ) {
    outrigger(district, side, z);
    assembly(district, 'hydraulicBank', {
      x: side * 148,
      z: z - 24,
      plane: 130,
      scale: [0.38, 0.65, 0.55],
      title,
    });
    assembly(district, 'driveGearbox', {
      x: side * 148,
      z: z + 35,
      plane: 130,
      scale: [0.36, 0.42, 0.48],
      title: 'coupled drive and service reducer',
    });
    feed(
      district,
      [
        [side * 90, 95, 88],
        [side * 163, 101, 88],
        [side * 163, 139, z - 24],
        [side * 153, 139, z - 24],
      ],
      0.95,
    );
  }
  function suspendedGallery(district, z = 80, length = 0.7) {
    // It hangs from fitted roof saddles, well above the cargo driving volume.
    assembly(district, 'serviceDeck', {
      z,
      scale: [4.2, 0.38, length],
      plane: 113,
      ceiling: true,
      title: 'suspended cargo service gallery',
    });
    for (const x of [-34, 34])
      for (const dz of [-42, 42]) {
        beam(district, [x, 113, z + dz], [x, 127, z + dz], 1.2, 1.2);
        plate(
          district,
          [x, 126.6, z + dz],
          [7, 1.6, 7],
          kit.materials.steel,
          'roof hanger saddle',
        );
      }
  }
  function ceilingHydraulics(district, side, z = 90) {
    assembly(district, 'hydraulicBank', {
      x: side * 39,
      z,
      scale: [0.35, 0.25, 0.52],
      plane: 126.5,
      ceiling: true,
      title: 'roof-fed cargo handling power pack',
    });
    feed(
      district,
      [
        [side * 41, 126, z - 24],
        [side * 49, 126, z - 24],
        [side * 49, 118, z + 15],
        [side * 43, 118, z + 15],
      ],
      0.7,
    );
  }
  function rooftopHandling(
    district,
    name,
    z = -75,
    scale = [0.6, 0.3, 0.7],
    title = name,
  ) {
    const placed = assembly(district, name, { z, scale, plane: 130, title });
    const width = Math.min(134, placed.max[0] - placed.min[0] + 4);
    plate(
      district,
      [0, 129.3, z],
      [width, 1.4, placed.max[2] - placed.min[2] + 4],
      kit.materials.steel,
      'roof machinery foundation',
    );
  }

  try {
    for (const carrier of track.carriers) {
      const d = rootFor(carrier);
      if (carrier.index === 0) {
        rooftopHandling(
          d,
          'gantry',
          -70,
          [0.64, 0.24, 0.9],
          'loading-gantry crown',
        );
        assembly(d, 'transferBed', {
          z: 80,
          scale: [0.58, 0.19, 0.52],
          plane: 126.5,
          ceiling: true,
          title: 'overhead roller handling bed',
        });
        ceilingHydraulics(d, 1, 80);
      } else if (carrier.index === 1) {
        roofHydraulic(d, -1, 65, 'port-side ascent hydraulic station');
        assembly(d, 'louverPanel', {
          x: -139,
          z: 55,
          scale: [1.05, 0.45, 0.24],
          yaw: Math.PI / 2,
          plane: 130,
          title: 'ascent drive heat exchanger',
        });
      } else if (carrier.index === 2) {
        machine(
          d,
          'axialIntake',
          -148,
          -124,
          [-145, -110],
          'balcony paired intake',
        );
        machine(
          d,
          'exchangerStack',
          156,
          -58,
          [-84, -32],
          'balcony hot-air return',
          0.86,
        );
        roofCooling(d, -1, 80, 'balcony heat-exchanger bank');
        roofHydraulic(d, 1, 75, 'balcony circulation station');
      } else if (carrier.index === 3) {
        machine(
          d,
          'accumulatorBank',
          154,
          -108,
          [-130, -86],
          'dive hydraulic pressure bank',
          1.24,
        );
        machine(
          d,
          'exchangerStack',
          -147,
          -45,
          [-65, -29],
          'dive service radiator',
          0.93,
        );
        roofHydraulic(d, 1, 75, 'upper dive service workshop');
      } else if (carrier.index === 4) {
        rooftopHandling(
          d,
          'factoryBay',
          -65,
          [0.55, 0.23, 0.8],
          'freight-cathedral lifting frame',
        );
        suspendedGallery(d, 80, 0.72);
        ceilingHydraulics(d, -1, 80);
        ceilingHydraulics(d, 1, 80);
      } else if (carrier.index === 5) {
        roofHydraulic(d, -1, 70, 'overtaking hull drive station');
        assembly(d, 'driveWheel', {
          x: -148,
          z: 70,
          scale: [0.44, 0.64, 0.68],
          plane: 130,
          title: 'exposed overtake transmission wheel',
        });
      } else if (carrier.index === 6) {
        machine(
          d,
          'exchangerStack',
          -147,
          -8,
          [-16, 1],
          'overtaking heat tower',
          1.36,
        );
        machine(
          d,
          'axialIntake',
          171,
          -43,
          [-62, -30],
          'overtaking starboard intake',
          1.1,
        );
        // The order desk sits beyond the outboard radiator. Keep the
        // opposite shoulder open to the parallel convoy on the higher shelf.
        machine(
          d,
          'serviceCab',
          169,
          163,
          [128, 150],
          'passing-deck watch cab',
          0.86,
        );
        for (const x of [-147, 171]) cradle(d, x, 80, 34, 127, [28, 77, 113]);
        roofCooling(d, -1, 80, 'passing-deck port circulation bank');
        // Leave the powered diagonal arrival and its chase envelope open;
        // braces and feeds extend from the same real hull sockets.
        roofCooling(d, 1, 80, 'passing-deck starboard circulation bank', 24);
      } else if (carrier.index === 7) {
        roofHydraulic(d, 1, 70, 'return-hold upper workshop');
        assembly(d, 'louverPanel', {
          x: 140,
          z: 75,
          scale: [0.95, 0.4, 0.24],
          yaw: Math.PI / 2,
          plane: 130,
          title: 'return-hold exchanger',
        });
      } else if (carrier.index === 8) {
        rooftopHandling(
          d,
          'gantry',
          -70,
          [0.67, 0.34, 0.95],
          'crane-alley lifting crown',
        );
        ceilingHydraulics(d, -1, 80);
      } else if (carrier.index === 9) {
        rooftopHandling(
          d,
          'coolingBank',
          -70,
          [0.62, 0.37, 0.55],
          'saltwind central heat exchanger',
        );
        rooftopHandling(
          d,
          'hydraulicBank',
          90,
          [0.85, 0.55, 0.8],
          'saltwind circulation reservoir',
        );
      } else {
        // The final carrier receives on its roof now. Its service machinery
        // belongs beside that broad road, with both beds tied to real hull
        // sockets, rather than occupying the running skin or hiding below it.
        machine(
          d,
          'serviceCab',
          149,
          -125,
          [-145, -111],
          'terminus dispatch bridge',
          1.25,
        );
        machine(
          d,
          'accumulatorBank',
          -148,
          78,
          [65, 95],
          'terminus service cylinders',
        );
        cradle(d, -147, -60, 34, 127, [-114, -75, -45]);
        outrigger(d, -1, -60);
        assembly(d, 'serviceTower', {
          x: -146,
          z: -60,
          scale: [0.56, 0.65, 0.85],
          plane: 130,
          title: 'terminus outboard service mast',
        });
        cradle(d, 147, 80, 34, 127, [28, 77, 124]);
        roofHydraulic(d, 1, 80, 'terminus receiving-deck service station');
      }

      let batches = 0,
        instanceCount = 0,
        triangleCount = 0;
      for (const [material, entries] of d.byMaterial) {
        const unique = [...new Set(entries.map((entry) => entry.geometry))];
        const normalized = new Map();
        const allAttributes = new Map();
        for (const geometry of unique)
          for (const [name, attribute] of Object.entries(geometry.attributes))
            allAttributes.set(name, attribute.itemSize);
        for (const geometry of unique) {
          let prepared = geometry;
          if ([...allAttributes].some(([name]) => !geometry.attributes[name])) {
            prepared = geometry.clone();
            owned.add(prepared);
            for (const [name, itemSize] of allAttributes)
              if (!prepared.attributes[name])
                prepared.setAttribute(
                  name,
                  new T.Float32BufferAttribute(
                    new Float32Array(
                      prepared.attributes.position.count * itemSize,
                    ),
                    itemSize,
                  ),
                );
          }
          normalized.set(geometry, prepared);
        }
        const vertexCount = unique.reduce(
          (sum, geometry) => sum + geometry.attributes.position.count,
          0,
        );
        const batch = new T.BatchedMesh(
          entries.length,
          vertexCount,
          0,
          material,
        );
        packed.push(batch);
        d.root.add(batch);
        batch.name = `Nomad / ${carrier.id} / ${material.name}`;
        batch.castShadow = true;
        batch.receiveShadow = true;
        batch.perObjectFrustumCulled = true;
        batch.sortObjects = false;
        const ids = new Map();
        for (const geometry of unique)
          ids.set(geometry, batch.addGeometry(normalized.get(geometry)));
        for (const entry of entries) {
          const instance = batch.addInstance(ids.get(entry.geometry));
          batch.setMatrixAt(instance, entry.matrix);
          triangleCount += entry.geometry.attributes.position.count / 3;
        }
        batch.computeBoundingSphere();
        batches++;
        instanceCount += entries.length;
      }
      report.carriers.push({
        id: carrier.id,
        role: ROLES[carrier.index],
        batches,
        instances: instanceCount,
        triangles: triangleCount,
        assemblies: d.records,
      });
      report.batches += batches;
      report.instances += instanceCount;
      report.triangles += triangleCount;
    }
  } catch (error) {
    for (const batch of packed) batch.dispose();
    for (const geometry of owned) geometry.dispose();
    machinery.dispose();
    kit.dispose();
    group.clear();
    throw error;
  }
  return {
    group,
    report,
    placements,
    update() {
      if (disposed) return;
      for (const carrier of track.carriers)
        roots
          .get(carrier.id)
          .position.copy(carrier.origin)
          .add(
            sampleCarrierMotion(carrier, track.presentationTime).translation,
          );
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      group.clear();
      for (const batch of packed) batch.dispose();
      for (const geometry of owned) geometry.dispose();
      machinery.dispose();
      kit.dispose();
    },
  };
}
