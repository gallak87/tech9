import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { replaceShader } from '../../../renderer/shader-patch.js';
import {
  SAFFRON_SOLIDS,
  EDGE,
  SHOULDER_START,
  roadRuns,
  roadSweepOptions,
  toeProfile,
  receiverProfile,
  createBaffleGeometry,
  bafflePlacements,
  receivingBeacons,
  deckEndGeometry,
} from './solids.js';
import * as THREE from 'three';
import { supportMatrices, supportRecords } from './supports.js';
import { roadVisibility } from './visibility.js';
import { deckSkinGeometry, finishDeckJoints } from './skins.js';
import baffleKit from '../../../../assets/levels/saffron/baffles-meshes.json' with { type: 'json' };
import {
  sweepGeometry,
  boxProfile,
  seededRandom,
} from '../../../track/geometry.js';
import { framePoint } from '../../../track/frames.js';
import { disposeInstances } from '../environment/geometry.js';
import { createLandformSurvey } from '../environment/terrain.js';
import { finishRunningSurface } from './polish.js';
import { finishSaffronGlass } from './glass-finish.js';
import { createCutMask } from './cut-mask.js';
import { sampleSaffronDeposits, saffronSandSection } from './sand.js';

const SIDES = [-1, 1];
const SKIN_LIFT = 0.045;

// Raceway geometry follows the same sampled frames in production and review.
// Only the two structural breaks between vertebrae remove supporting glass.
export function createSaffronRoad(
  { track, collisionWorld = null },
  { shape = false } = {},
) {
  const group = new THREE.Group();
  const survey = createLandformSurvey(track);
  group.name = shape ? 'Saffron route review' : 'Saffron fused-glass raceway';
  const geometries = new Set(),
    materials = new Set();
  const ownGeometry = (geometry) => {
    geometries.add(geometry);
    return geometry;
  };
  const material = (parameters) => {
    const m = new THREE.MeshStandardMaterial(parameters);
    materials.add(m);
    return m;
  };
  const lens = (color) => {
    const m = new THREE.MeshPhysicalMaterial({
      color: shape ? 0xb5b3a4 : color,
      roughness: shape ? 0.75 : 0.29,
      metalness: shape ? 0.04 : 0.02,
      // Alpha and the existing environment probe retain optical depth without
      // rendering the whole scene again for a barely visible refraction lobe.
      transmission: 0,
      ior: 1.46,
      transparent: !shape,
      opacity: shape ? 1 : 0.58,
      depthWrite: shape,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      specularIntensity: 0.28,
      specularColor: 0xd8b762,
      envMapIntensity: 1.3,
      clearcoat: shape ? 0 : 0.26,
      clearcoatRoughness: 0.22,
    });
    materials.add(m);
    return m;
  };
  const solidGlass = (color) => {
    const m = new THREE.MeshPhysicalMaterial({
      color: shape ? 0xb5b3a4 : color,
      roughness: shape ? 0.75 : 0.225,
      metalness: shape ? 0.04 : 0.02,
      clearcoat: shape ? 0 : 0.46,
      clearcoatRoughness: 0.18,
      ior: 1.46,
      specularIntensity: 0.67,
      envMapIntensity: 1.3,
    });
    materials.add(m);
    return m;
  };
  const smoke = solidGlass(0x5c4632);
  const amber = lens(0xd6ad4e);
  const glass = lens(0xe8bd61);
  const honey = solidGlass(0x92632d);
  if (!shape)
    for (const mat of [smoke, amber, glass, honey]) finishSaffronGlass(mat);
  const support = material({
    color: shape ? 0xc1bbad : 0x83613e,
    roughness: 0.53,
    metalness: 0.3,
  });
  const bone = material({
    color: shape ? 0xe3e0d4 : 0xe6d5a5,
    roughness: 0.72,
    metalness: 0.02,
  });
  const seam = material({ color: 0x533c2e, roughness: 0.55, metalness: 0.1 });
  const lamp = material({
    color: 0xffe6a2,
    emissive: 0xfbc75b,
    emissiveIntensity: shape ? 0.1 : 1.28,
    roughness: 0.4,
  });
  const sand = material({
    color: shape ? 0xa5a18d : 0xeab46b,
    roughness: 0.97,
    metalness: 0,
  });
  if (!shape) {
    // Grain density and relief use route metres, including the tapered ends.
    // The contact boundary sits at vSand.z = 0. Outside it, only scattered
    // granules lie on the glass, never a second opaque blanket.
    sand.onBeforeCompile = (shader) => {
      shader.vertexShader = replaceShader(
        `attribute vec3 sandBed; varying vec3 vSand;\n${shader.vertexShader}`,
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSand=sandBed;',
      );
      shader.fragmentShader = replaceShader(
        replaceShader(
          `varying vec3 vSand;
          float sandHash(vec2 p){
            vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
            q+=dot(q,q.yzx+33.33);
            return fract((q.x+q.y)*q.z);
          }
          float sandNoise(vec2 p){
            vec2 i=floor(p),f=fract(p);
            f=f*f*(3.-2.*f);
            return mix(mix(sandHash(i),sandHash(i+vec2(1,0)),f.x),
                       mix(sandHash(i+vec2(0,1)),sandHash(i+1.),f.x),f.y);
          }
          ${shader.fragmentShader}`,
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 bed=vSand.xy;
          float footprint=max(length(dFdx(bed)),length(dFdy(bed)));
          float patchiness=sandNoise(bed*vec2(.19,.075));
          float wind=sandNoise(bed*vec2(.57,.37)+patchiness*1.8);
          float gritRaw=sandNoise(bed*7.), grainRaw=sandNoise(bed*28.);
          float gritFade=1.-smoothstep(.13,.42,footprint);
          float grainFade=1.-smoothstep(.035,.12,footprint);
          float grit=mix(.5,gritRaw,gritFade), grain=mix(.5,grainRaw,grainFade);
          // Broken crests have a broad windward face and a steep dark lee.
          float phase=bed.x*3.9+bed.y*.64+patchiness*8.+wind*3.2;
          float ripple=sin(phase+.58*sin(phase));
          float crisp=(1.-smoothstep(.5,2.,fwidth(phase)))*
                       smoothstep(.10,.66,patchiness);
          float crest=smoothstep(.1,.94,ripple)*crisp;
          float runnel=ripple*crisp;
          float margin=vSand.z + (wind-.5)*.68 + (grit-.5)*.38;
          float scatter=.57*grit+.43*grain-.5;
          float lip=smoothstep(.0,1.55,margin);
          // Filter the slope without taking derivatives of the screen footprint.
          vec4 relief=vec4(ripple*.025+smoothstep(.1,.94,ripple)*.012,
                           wind*.075,gritRaw*.015,grainRaw*.004);
          vec4 weight=vec4(crisp,1.,gritFade,grainFade);
          vec2 slope=vec2(dot(dFdx(relief),weight),dot(dFdy(relief),weight));
          if (margin+scatter*2.05 < 0.) discard;
          vec3 toe=mix(vec3(.42,.31,.26),vec3(1.,.97,.91),lip);
          toe+=vec3(.17,.15,.11)*(1.-smoothstep(.0,.64,abs(margin-1.35)));
          diffuseColor.rgb *= toe *
            (.61+patchiness*.35+wind*.29+runnel*.14+crest*.12+
             (grit-.5)*.52+(grain-.5)*.57);
          `,
        ),
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
          vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
          vec3 rx=cross(dy,normal),ry=cross(normal,dx);
          float det=dot(dx,rx)*faceDirection;
          normal=normalize(abs(det)*normal-sign(det)*(slope.x*rx+slope.y*ry));
        `,
      );
    };
    // Ground bounce keeps drift tips visible in the shadows of the ribs.
    sand.emissive.setRGB(0.082, 0.034, 0.009);
    sand.customProgramCacheKey = () => 'saffron-deposit-grain-v5';
  }
  const add = (name, geometry, mat) => {
    const mesh = new THREE.Mesh(ownGeometry(geometry), mat);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const runs = roadRuns(track);
  const reinforced = solidGlass(honey.color);
  if (!shape) finishSaffronGlass(reinforced);
  finishDeckJoints(smoke);
  finishDeckJoints(reinforced);
  if (!shape) {
    finishRunningSurface(smoke);
    finishRunningSurface(reinforced);
  }
  // Beyond the gallery, rounding depth across a clipped triangle can reverse
  // the 45 mm separation. Bias the base only, without moving the road mesh.
  smoke.polygonOffset = true;
  smoke.polygonOffsetUnits = 2;
  const deckSurfaces = [];
  const profile = (points, start, end, mat, name) =>
    add(
      name,
      sweepGeometry(
        track,
        points.length === 2 &&
          points[0][1] === points[1][1] &&
          points[0][0] > points[1][0]
          ? [...points].reverse()
          : points,
        roadSweepOptions(start, end, points === SAFFRON_SOLIDS.top),
      ),
      mat,
    );
  for (const [start, end] of runs) {
    const top = profile(
      SAFFRON_SOLIDS.top,
      start,
      end,
      smoke,
      'Smoked gold travel ribbon',
    );
    top.renderOrder = 2;
    top.userData.drivingSurface = true;
    top.userData.roadSurface = true;
    deckSurfaces.push({ start, end, geometry: top.geometry });
    top.userData.interval = [start, end];
    profile(
      SAFFRON_SOLIDS.underside,
      start,
      end,
      glass,
      'Thick fused amber underside',
    );
    for (const side of SIDES) {
      const shoulder = add(
        'Translucent lens shoulder',
        deckSkinGeometry(
          deckSurfaces,
          track,
          start,
          end,
          side < 0 ? [-EDGE, -SHOULDER_START] : [SHOULDER_START, EDGE],
          SKIN_LIFT,
        ),
        glass,
      );
      shoulder.renderOrder = 3;
      profile(
        toeProfile(side),
        start,
        end,
        honey,
        'Continuous grounded baffle toe',
      );
      const receiver = track.jumps.find((j) => j.landingStart === start);
      if (receiver)
        profile(
          receiverProfile(side),
          start,
          receiver.landingEnd,
          amber,
          'Continuous amber receiving rail',
        );
      profile(
        boxProfile(side * 11.8, -2.7, 0.48, 0.8),
        start,
        end,
        honey,
        'Restrained glass structural web',
      );
    }
  }
  const ends = add(
    'Solid fused-glass ramp end faces',
    deckEndGeometry(track),
    glass,
  );
  ends.material.side = THREE.DoubleSide;
  for (const section of track.sections.filter((s) =>
    ['sandfall', 'return'].includes(s.id),
  )) {
    // At a distance both layers can quantize to the same depth. The upper
    // skin must win a tie with the smoked slab (renderOrder 2).
    const panel = add(
      'Honey-opaque reinforced turn panels',
      deckSkinGeometry(
        deckSurfaces,
        track,
        section.start,
        section.end,
        [-SHOULDER_START, SHOULDER_START],
        SKIN_LIFT,
      ),
      reinforced,
    );
    panel.renderOrder = 3;
  }
  const box = ownGeometry(new THREE.BoxGeometry(1, 1, 1));
  const instanced = (name, geometry, mat, entries) => {
    const mesh = new THREE.InstancedMesh(geometry, mat, entries.length);
    mesh.name = name;
    mesh.receiveShadow = true;
    const transform = new THREE.Object3D();
    entries.forEach((entry, i) => {
      if (entry.matrix) transform.matrix.copy(entry.matrix);
      else {
        const frame = track.sample(entry.s);
        transform.position.copy(framePoint(frame, entry.x ?? 0, entry.y ?? 0));
        transform.quaternion.copy(frame.quaternion);
        if (entry.rotation) transform.rotateY(entry.rotation);
        transform.scale.fromArray(entry.scale ?? [1, 1, 1]);
        transform.updateMatrix();
      }
      mesh.setMatrixAt(i, transform.matrix);
    });
    group.add(mesh);
    return mesh;
  };
  // Two separated aero vanes are swept along each short baffle, with tapered
  // ends and open shadow slots. Continuous toes keep the boundaries grounded.
  const vaneGeometry = () => ownGeometry(createBaffleGeometry());
  const { vanes, clamps, saddles, stations } = bafflePlacements(track);
  const lensSills = [],
    laminae = [],
    bubbles = [],
    arrowFittings = [],
    warning = receivingBeacons(track),
    footBeams = [],
    records = supportRecords(track, survey),
    collarRecords = [],
    feet = [];
  const random = seededRandom(7007);
  for (const s of stations) {
    for (const side of SIDES) {
      if (Math.round(s / 16) % 3 === 0)
        arrowFittings.push({
          s,
          x: side * (EDGE - 0.95),
          y: 0.12,
          scale: [0.38, 0.18, 3.8],
        });
    }
    // Broad, gently offset lens sections, with narrow dark joins and sparse
    // inclusions sunk visibly under the transparent shoulder material.
    lensSills.push({ s, x: 0, y: -2.9, scale: [2 * EDGE - 1, 0.32, 0.42] });
    if (!shape) {
      for (let i = 0; i < 4; i++) {
        const radius = 0.18 + random() * 0.22;
        bubbles.push({
          s: s + random() * 6,
          x: (i % 2 ? -1 : 1) * (SHOULDER_START + random() * 2.8),
          y: -0.35 - random() * 1.8,
          scale: [radius, radius * 0.5, radius * 1.4],
        });
      }
      for (const side of [-1, 0, 1]) {
        laminae.push({
          s: s + random() * 4,
          x: side * (SHOULDER_START + 0.6 + random() * 1.7),
          y: -0.7 - random() * 1.0,
          scale: [0.65 + random() * 1.1, 0.07, 2 + random() * 5],
          rotation: (random() - 0.5) * 0.25,
        });
      }
    }
  }
  for (const record of records) {
    const { leg, shoe, collar } = supportMatrices(record);
    footBeams.push({ matrix: leg });
    feet.push({ matrix: shoe });
    collarRecords.push({ matrix: collar });
  }
  // The cockpit nose hides the near edge as the ship leaves the skull.
  // Carry the paired amber inlays well beyond the farthest touchdown.
  for (const j of track.jumps) {
    for (const side of SIDES)
      for (let s = j.landingStart + 7; s < j.landingEnd - 7; s += 15)
        warning.push({
          s,
          x: side * (EDGE - 2),
          y: 0.08,
          scale: [1.65, 0.09, 12.8],
        });
    for (let x = -24; x <= 24; x += 3)
      warning.push({ s: j.takeoff - 3, x, y: 0.09, scale: [1.6, 0.12, 1.5] });
  }
  // The crest between flights hides the right-hand exit in cockpit.
  // Light the upper vane on the outside, all the way through the switch.
  for (const { s, side, y, matrix } of vanes) {
    if (s < 4780 || s > 5240 || side < 0 || y < 1.5) continue;
    for (const z of [-3.8, 0, 3.8])
      warning.push({
        matrix: matrix
          .clone()
          .multiply(new THREE.Matrix4().makeTranslation(-0.37, 0.28, z))
          .scale(new THREE.Vector3(0.12, 0.44, 1.9)),
      });
  }
  const formedVanes = shape ? [] : vanes;
  instanced(
    'Split tapered baffle vanes',
    vaneGeometry(),
    bone,
    shape ? vanes : [],
  );
  const baffleMaterials = {
    ceramic: material({ color: 0xd8c9ac, roughness: 0.43, metalness: 0.12 }),
    graphite: material({ color: 0x3c3932, roughness: 0.48, metalness: 0.6 }),
    bronze: material({ color: 0x9b7139, roughness: 0.38, metalness: 0.65 }),
  };
  for (const [name, source] of Object.entries(baffleKit.groups)) {
    const geometry = ownGeometry(new THREE.BufferGeometry());
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(source.positions, 3),
    );
    geometry.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(source.normals, 3),
    );
    geometry.setIndex(source.indices);
    instanced(
      `Formed baffle ${name}`,
      geometry,
      baffleMaterials[name],
      formedVanes,
    );
  }
  instanced('Baffle bronze bearing anchors', box, support, clamps);
  instanced('Seated baffle bearing saddles', box, seam, saddles);
  instanced('Deep lens compression sills', box, support, lensSills);
  instanced('Subsurface mineral laminae', box, amber, laminae);
  if (!shape)
    instanced(
      'Subsurface ancient gas inclusions',
      ownGeometry(new THREE.SphereGeometry(1, 4, 3)),
      material({
        color: 0x967236,
        roughness: 0.16,
        metalness: 0.05,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
      bubbles,
    );
  instanced('Pale physical direction fittings', box, bone, arrowFittings);
  instanced('Jump lip and receiving beacons', box, lamp, warning);
  const collarGeometry = ownGeometry(
    new THREE.TorusGeometry(0.5, 0.13, 4, 8).rotateX(Math.PI / 2),
  );
  const collars = instanced(
    'Support compression collars',
    collarGeometry,
    seam,
    collarRecords,
  );
  const webProfile = new THREE.Shape();
  const webOutline = [
    [-0.47, -0.47],
    [0.47, -0.47],
    [0.47, -0.3],
    [0.13, -0.3],
    [0.13, 0.3],
    [0.47, 0.3],
    [0.47, 0.47],
    [-0.47, 0.47],
    [-0.47, 0.3],
    [-0.13, 0.3],
    [-0.13, -0.3],
    [-0.47, -0.3],
  ];
  webOutline.forEach(([x, z], i) =>
    i ? webProfile.lineTo(x, z) : webProfile.moveTo(x, z),
  );
  webProfile.closePath();
  const supportGeometry = ownGeometry(
    new THREE.ExtrudeGeometry(webProfile, {
      depth: 0.96,
      steps: 1,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 1,
      curveSegments: 1,
    })
      .rotateX(-Math.PI / 2)
      .translate(0, -0.48, 0),
  );
  const legMesh = instanced(
    'Forked gold ceramic support legs',
    supportGeometry,
    support,
    footBeams,
  );
  const shoeGeometry = ownGeometry(new THREE.CylinderGeometry(0.38, 0.7, 1, 6));
  const footMesh = instanced(
    'Broad fossil shelf shoes',
    shoeGeometry,
    support,
    feet,
  );
  const plannedSupportContacts = [];
  for (const [i, support] of collisionWorld?.supports ?? []) {
    legMesh.setMatrixAt(i, support.leg);
    footMesh.setMatrixAt(i, support.shoe);
    collars.setMatrixAt(i, support.collar);
    if (support.contact) plannedSupportContacts.push(support.contact);
  }
  legMesh.computeBoundingSphere();
  footMesh.computeBoundingSphere();
  collars.computeBoundingSphere();
  legMesh.castShadow = footMesh.castShadow = true;
  const cuts = createCutMask(track, sand);
  const sands = [];
  for (const zone of sampleSaffronDeposits(track, 0)) {
    const rows = Math.ceil(zone.length / 2.4),
      cols = 24,
      positions = new Float32Array((rows + 1) * (cols + 1) * 3),
      indices = [];
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const a = i * (cols + 1) + j,
          b = a + cols + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage),
    );
    if (!shape) {
      geometry.setAttribute(
        'sandBed',
        new THREE.BufferAttribute(
          new Float32Array(positions.length),
          3,
        ).setUsage(THREE.DynamicDrawUsage),
      );
    }
    geometry.setAttribute(
      'cutCoord',
      new THREE.BufferAttribute(new Float32Array(positions.length), 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    geometry.setIndex(indices);
    const mesh = add(`Migrating sand / ${zone.id}`, geometry, sand);
    mesh.renderOrder = 4;
    // Ease into both tips to avoid a sharp triangular end at racing height.
    const fractions = Array.from({ length: rows + 1 }, (_, i) => {
      const t = i / rows;
      return t - (0.92 * Math.sin(t * 2 * Math.PI)) / (2 * Math.PI);
    });
    sands.push({ mesh, rows, cols, fractions });
  }
  const updateVisibility = roadVisibility(group);
  let lastTime = null,
    disposed = false;
  function update({ time = 0, camera } = {}) {
    if (disposed) return;
    if (camera) updateVisibility(camera);
    if (time === lastTime) return;
    lastTime = time;
    cuts.update(time);
    const zones = sampleSaffronDeposits(track, time);
    sands.forEach(({ mesh, rows, cols, fractions }, index) => {
      const attribute = mesh.geometry.getAttribute('position');
      const uv = mesh.geometry.getAttribute('cutCoord');
      const bed = mesh.geometry.getAttribute('sandBed');
      for (let i = 0; i <= rows; i++) {
        const fraction = fractions[i];
        const zone = zones[index];
        const section = saffronSandSection(zone, fraction);
        const frame = track.sample(section.distance);
        const row = cuts.offset(index, section.distance);
        const distance = section.distance - zone.start;
        const crest = 0.31 * Math.sin(distance * 0.088 + index) + 0.2;
        const apron = shape ? 0 : Math.min(1.36, section.halfWidth);
        for (let j = 0; j <= cols; j++) {
          const offset = ((j / cols) * 2 - 1) * (section.halfWidth + apron);
          const x = section.lateral + offset;
          const margin = section.halfWidth - Math.abs(offset);
          const v = offset / Math.max(0.01, section.halfWidth);
          const lee = (v - crest) * (v < crest ? 2.1 : 3.6);
          const falloff = Math.max(0, 1 - v * v);
          const depth =
            section.depth * falloff * (0.55 + 0.45 / (1 + lee * lee));
          const k = i * (cols + 1) + j;
          bed?.setXYZ(
            k,
            x,
            distance,
            Math.min(margin, distance, zone.length - distance),
          );
          uv.setXYZ(k, 0.5 + x / track.width, row, depth);
          const { position, right, up } = frame;
          const y = 0.092 + depth;
          attribute.setXYZ(
            k,
            position.x + right.x * x + up.x * y,
            position.y + right.y * x + up.y * y,
            position.z + right.z * x + up.z * y,
          );
        }
      }
      attribute.needsUpdate = true;
      uv.needsUpdate = true;
      if (bed) bed.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
    });
  }
  update();
  group.userData.openSpans = track.jumps.map((j) => ({
    id: j.id,
    start: j.takeoff,
    end: j.landingStart,
  }));
  group.userData.surfaceCoverage = track.surfaceCoverage;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cuts.dispose();
    disposeInstances(group);
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    geometries.clear();
    materials.clear();
  };
  let supportsAnchored = false;
  function anchorToFossils(fossils) {
    if (shape || disposed || supportsAnchored) return;
    supportsAnchored = true;
    fossils.updateMatrixWorld(true);
    const targets = [];
    fossils.traverse((o) => {
      if (o.isMesh && /^(skull|vertebra)/.test(o.userData.fossilModule))
        targets.push(o);
    });
    const ray = new THREE.Raycaster(),
      contacts = [...plannedSupportContacts];
    records.forEach(({ s, from, to }, i) => {
      if (collisionWorld?.supports?.has(i)) return;
      if (
        !(
          s > track.landmarks.skullStart - 30 &&
          s < track.landmarks.skullEnd + 30
        ) &&
        !track.jumps.some((j) => s > j.takeoff - 80 && s < j.landingEnd + 60)
      )
        return;
      const frame = track.sample(s),
        candidates = [to];
      for (const offset of [-8, 8, -16, 16])
        candidates.push(to.clone().addScaledVector(frame.right, offset));
      let hit, direction;
      for (const candidate of candidates) {
        direction = candidate.clone().sub(from).normalize();
        ray.set(from, direction);
        ray.near = 1.5;
        ray.far = from.distanceTo(candidate) + 30;
        hit = ray
          .intersectObjects(targets, false)
          .find((h) => h.point.y < from.y - 1.5);
        if (hit) break;
      }
      if (!hit) return;
      const world = hit.object.matrixWorld.clone();
      if (hit.instanceId !== undefined) {
        const instance = new THREE.Matrix4();
        hit.object.getMatrixAt(hit.instanceId, instance);
        world.multiply(instance);
      }
      const normal = hit.face.normal
        .clone()
        .applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(world));
      if (normal.dot(direction) > 0) normal.negate();
      const { leg, shoe, collar } = supportMatrices(records[i], {
        point: hit.point,
        normal,
      });
      legMesh.setMatrixAt(i, leg);
      footMesh.setMatrixAt(i, shoe);
      collars.setMatrixAt(i, collar);
      contacts.push({
        s,
        index: i,
        point: hit.point.toArray(),
        normal: normal.toArray(),
        source: hit.object.name,
      });
    });
    legMesh.instanceMatrix.needsUpdate =
      footMesh.instanceMatrix.needsUpdate =
      collars.instanceMatrix.needsUpdate =
        true;
    legMesh.computeBoundingSphere();
    footMesh.computeBoundingSphere();
    collars.computeBoundingSphere();
    group.userData.fossilSupportContacts = contacts;
  }
  if (!shape) fadeSunShadowEdges(group, { boundPointLights: true });
  group.userData.dispose = dispose;
  return {
    group,
    anchorToFossils,
    // Borrow the game's existing local radiance probe, including the fossil
    // skyline and daylight. Its owner controls the texture lifetime.
    setReflection(texture) {
      if (disposed || shape) return;
      for (const mat of [smoke, reinforced, glass, amber, honey]) {
        mat.envMap = texture;
        mat.envMapIntensity = 0.82;
        mat.needsUpdate = true;
      }
    },
    update,
    reset: () => {
      lastTime = null;
      update({ time: 0 });
    },
    dispose,
  };
}
