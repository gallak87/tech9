import {
  createCragBindings,
  createBasilicaLods,
  createHaloDetails,
  createHangingGarden,
  createHangingGardenMaterial,
  finishHangingRock,
  createAbbeyUndercroft,
  createAisleShoe,
  finishLeadedGlass,
  createRoseTracery,
} from '@worldkit/environment/basilica';
import { replaceShader } from '../../../renderer/shader-patch.js';
import * as T from 'three';
import { assetURL } from '../../../assets/url.js';
import { finishZephyrLighting } from './lighting.js';
import { createZephyrInfrastructure } from './infrastructure.js';
import { createZephyrPracticals } from './practicals.js';
import { createZephyrWater } from './water.js';
import { createFallSpray, createImpactFoam } from './fall-spray.js';
import { createZephyrDetails } from './details.js';
import { finishZephyrMaterial, zephyrNoiseGLSL } from './materials.js';
import { loadLevelModel } from '../../../assets/level-model.js';
import {
  groundFrame,
  createRouteClearance,
} from '../../../environment/placement.js';
import { interiorAt, wetnessForFrame, sampleTowerEvent } from './atmosphere.js';

const FILES = [
  'cathedral-facade',
  'nave-bay',
  'chapel',
  'island-grand',
  'island-terrace',
  'island-shard',
  'falling-tower',
  'aqueduct-source',
  'waterfall',
  'waterfall-curtain',
  'cloudspire-needle',
  'broken-halo',
  'abbey-quarter',
];
export const zephyrModels = FILES.map((name) =>
  assetURL(`assets/levels/zephyr/${name}.glb.gz`),
);
function release(group) {
  const geometries = new Set(),
    materials = new Set(),
    textures = new Set();
  group.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) geometries.add(o.geometry);
    for (const m of [o.material].flat().filter(Boolean)) {
      materials.add(m);
      for (const [key, v] of Object.entries(m))
        if (v?.isTexture && key !== 'envMap') textures.add(v);
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
  group.clear();
}
const stonePoint = (track, s, lateral = 0, height = 0) => {
  const f = groundFrame(track, s);
  return f.position
    .addScaledVector(f.right, lateral)
    .addScaledVector(f.up, height);
};
export async function createZephyrEnvironment({
  track,
  view,
  shape = false,
  loadTexture = (url) => new T.TextureLoader().loadAsync(url),
  loadAsset = loadLevelModel,
}) {
  const group = new T.Group();
  group.name = 'Zephyr / suspended sacred archipelago';
  if (shape)
    return {
      group,
      dispose() {
        group.clear();
      },
    };
  const loaded = await Promise.allSettled([
    ...zephyrModels.map((url) => loadAsset(url)),
    loadTexture(assetURL('assets/levels/zephyr/zephyr-limestone-v1.png')),
  ]);
  if (loaded.some((r) => r.status === 'rejected')) {
    for (const r of loaded)
      if (r.status === 'fulfilled') {
        if (r.value.scene) release(r.value.scene);
        else r.value.dispose();
      }
    throw loaded.find((r) => r.status === 'rejected').reason;
  }
  const library = Object.fromEntries(
    FILES.map((name, i) => [name, loaded[i].value.scene]),
  );
  const stoneTexture = loaded.at(-1).value;
  stoneTexture.colorSpace = T.SRGBColorSpace;
  stoneTexture.wrapS = stoneTexture.wrapT = T.RepeatWrapping;
  stoneTexture.anisotropy = 8;
  const owners = new T.Group();
  Object.values(library).forEach((o) => owners.add(o));
  library['waterfall-curtain'].traverse((o) => {
    for (const m of [o.material].flat().filter(Boolean))
      m.userData.crossingCurtain = true;
  });
  const water = createZephyrWater(track, stoneTexture);
  const replacedMaterials = new Set();
  owners.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const m = o.material;
    if (/water|foam|silver/i.test(m.name)) {
      replacedMaterials.add(m);
      water.finishMesh(o, !!m.userData.crossingCurtain);
    } else if (/rose glass/.test(m.name)) finishLeadedGlass(m);
    else finishZephyrMaterial(m, { stoneTexture });
  });
  const ferrule = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.45,
    roughness: 0.37,
  });
  const leaf = createHangingGardenMaterial();
  const cliffs = new Set();
  for (const [name, radiusX, radiusZ, depth] of [
    ['grand', 143, 120, 215],
    ['shard', 57, 41, 139],
    ['terrace', 110, 78, 103],
  ]) {
    const island = library['island-' + name];
    let rock;
    island.traverse((o) => {
      if (!o.isMesh) return;
      if (/ancient grey strata/.test(o.material.name)) rock = o.geometry;
      if (/strata|underside/i.test(o.material.name)) cliffs.add(o.material);
    });
    const growth = new T.Mesh(
      createHangingGarden(rock, { radiusX, radiusZ, depth }),
      leaf,
    );
    growth.name = 'Zephyr / hanging garden';
    growth.userData.aoExclude = true;
    const bands = new T.Mesh(createCragBindings(radiusX, radiusZ), ferrule);
    bands.name = 'Zephyr / bolted bronze suspension caps';
    island.add(growth, bands);
  }
  cliffs.forEach(finishHangingRock);
  library['broken-halo'].add(createHaloDetails());
  const tracery = new T.Mesh(
    createRoseTracery(),
    new T.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.42,
      roughness: 0.32,
    }),
  );
  tracery.name = 'Zephyr / gilt rose filigree';
  tracery.receiveShadow = true;
  library['cathedral-facade'].add(tracery);
  // Close the joint between the belfry plinth and the first stone course.
  const bearing = new T.Mesh(
    new T.BoxGeometry(45, 4.4, 45),
    new T.MeshStandardMaterial({
      color: '#5e4534',
      metalness: 0.31,
      roughness: 0.52,
    }),
  );
  bearing.position.y = 11.9;
  bearing.name = 'Zephyr / bronze belfry footing';
  library['falling-tower'].add(bearing);
  replacedMaterials.forEach((m) => m.dispose());
  group.add(water.group);
  const placed = [];
  const dressed = new T.MeshStandardMaterial({
    name: 'Zephyr / dressed foundations',
    vertexColors: true,
    roughness: 0.68,
  });
  finishZephyrMaterial(dressed, { stoneTexture });
  const crypt = new T.Mesh(createAbbeyUndercroft(), dressed);
  crypt.name = 'Zephyr / wing footings';
  crypt.receiveShadow = true;
  const shoe = new T.Mesh(createAisleShoe(), dressed);
  shoe.name = 'Zephyr / fluted aisle abutment';
  shoe.receiveShadow = true;
  owners.add(crypt, shoe);
  const collar = new T.Mesh(new T.BoxGeometry(11, 1.3, 17.9), tracery.material);
  const shade = new T.Color('#a47244'),
    rgb = [];
  for (let i = 0; i < collar.geometry.attributes.position.count; i++)
    rgb.push(shade.r, shade.g, shade.b);
  collar.geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  collar.name = 'Zephyr / aisle bearing';
  owners.add(collar);
  const pierClearance = createRouteClearance(track, {
    sidePadding: 9,
    localVertical: [-6, 25],
  });
  // Share the authored surface reductions with Skywell. Keep all moving
  // water, glass, and the small relief work at their native resolution.
  const surfaces = [];
  owners.traverse((o) => {
    if (
      o.isMesh &&
      !o.material.transparent &&
      /limestone|stone|strata|recess|slate/.test(o.material.name)
    )
      surfaces.push(o.geometry);
  });
  const lods = await createBasilicaLods(surfaces);
  const scenery = [];

  function place(
    name,
    s,
    { lateral = 0, height = 0, scale = 1, yaw = 0, position = null } = {},
  ) {
    const object = library[name].clone(true);
    if (name === 'waterfall') object.add(createFallSpray(water.clock));
    const f = groundFrame(track, s);
    object.position.copy(
      position
        ? new T.Vector3(...position)
        : stonePoint(track, s, lateral, height),
    );
    object.rotation.y = Math.atan2(f.tangent.x, f.tangent.z) + yaw;
    if (Array.isArray(scale)) object.scale.set(...scale);
    else object.scale.setScalar(scale);
    object.name = `Zephyr / ${name} / ${Math.round(s)}`;
    if (name === 'abbey-quarter' && position) object.add(crypt.clone());
    if (name === 'nave-bay') {
      for (const x of [-49.58, 49.58])
        for (const z of [-36, 36]) {
          const p = object.localToWorld(new T.Vector3(x, 0, z));
          if (
            !pierClearance.clears(
              p.x,
              p.z,
              20,
              27,
              p.y + 26,
              object.rotation.y,
              p.y - 54,
            )
          ) {
            // The curved approach passes below this bay. Stay inside the
            // existing pier's vertical envelope and bind its foot instead.
            for (const y of [-13.8, -10.6, 11.9]) {
              const band = collar.clone();
              band.position.set(x, y, z);
              object.add(band);
            }
            continue;
          }
          const support = shoe.clone();
          support.position.set(x, 0, z);
          object.add(support);
        }
    }
    if (!name.startsWith('waterfall')) {
      const sphere = new T.Box3()
        .setFromObject(object)
        .getBoundingSphere(new T.Sphere());
      const parts = [];
      object.traverse((mesh) => {
        const near = mesh.geometry,
          far = lods.far.get(near);
        if (far && near !== far) parts.push({ mesh, near, far });
      });
      scenery.push({ object, sphere, parts, distant: false });
    }
    group.add(object);
    placed.push({ name, s, lateral, height, scale });
    return object;
  }
  // The physical apertures are authored around a generous road and camera tube.
  const rose = track.landmarks.roseWindow.s,
    chapel = track.landmarks.chapelLanding.s;
  place('cathedral-facade', rose);
  for (let s = rose + 44; s < track.jumps[1].takeoff - 36; s += 58)
    place('nave-bay', s);
  place('chapel', chapel + 94);
  place('cathedral-facade', track.landmarks.mooring.s - 65, {
    scale: 0.72,
    height: -3,
  });
  place('island-grand', track.landmarks.mooring.s - 65, {
    height: -49,
    scale: 0.85,
  });
  place('island-grand', rose + 85, { height: -74, scale: 1.5 });
  place('island-terrace', chapel + 105, { height: -62, scale: 1.1 });
  place('island-terrace', track.landmarks.halo.s, { height: -68, scale: 1.25 });
  const towerS = track.jumps[0].landingStart + 210;
  const towerPivot = new T.Group();
  const towerAnchor = new T.Vector3(550, 60, -400);
  towerPivot.position.copy(towerAnchor);
  towerPivot.rotation.y = Math.atan2(
    groundFrame(track, towerS).tangent.x,
    groundFrame(track, towerS).tangent.z,
  );
  group.add(towerPivot);
  const tower = library['falling-tower'].clone(true);
  tower.scale.setScalar(1.35);
  towerPivot.add(tower);
  const towerIsland = place('island-shard', towerS, {
    position: towerAnchor.toArray(),
    scale: 0.9,
  });
  // Unequal separated streams carry the falling wake, with a porous tail.
  const towerWater = new T.Group();
  const wakeSource = new T.MeshStandardMaterial({
    name: 'Zephyr water deep volume',
  });
  const wakeMesh = new T.Mesh(
    new T.BoxGeometry(68, 360, 2).translate(0, -180, 0),
    wakeSource,
  );
  water.finishMesh(wakeMesh, false, { wake: true });
  wakeSource.dispose();
  towerWater.add(wakeMesh);
  towerWater.position.set(38, 270, 5);
  towerWater.scale.set(0.5, 1.4, 0.7);
  towerPivot.add(towerWater);
  const trailingMeshes = [];
  let previousWaterTrail = null;
  towerWater.traverse((object) => {
    if (!object.isMesh || !object.visible) return;
    trailingMeshes.push({
      object,
      rest: object.geometry.attributes.position.array.slice(),
    });
  });

  // Aeration follows the event arc without stretching lit polygonal clumps.
  // Camera-facing droplets keep soft coverage at the encounter's large scale.
  const foamGeometry = new T.PlaneGeometry(2, 2);
  const foamMaterial = new T.MeshStandardMaterial({
    color: '#d8e5df',
    roughness: 0.83,
    metalness: 0,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  foamMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 foamLocal;\n' +
      replaceShader(
        replaceShader(
          replaceShader(
            shader.vertexShader,
            '#include <begin_vertex>',
            '#include <begin_vertex>\nfoamLocal=position;',
          ),
          '#include <defaultnormal_vertex>',
          'vec3 transformedNormal=vec3(0.,0.,1.);',
        ),
        '#include <project_vertex>',
        `vec4 mvPosition=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
        vec2 foamSize=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
        mvPosition.xy+=position.xy*foamSize*length(modelMatrix[0].xyz);
        gl_Position=projectionMatrix*mvPosition;`,
      );
    shader.fragmentShader =
      'varying vec3 foamLocal;\n' +
      zephyrNoiseGLSL +
      replaceShader(
        shader.fragmentShader,
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
      float breakup=zephyrNoise(foamLocal*3.)*.7+zephyrNoise(foamLocal*8.)*.3;
      float softEdge=1.-smoothstep(.12,1.,length(foamLocal.xy*vec2(.8,1.))+(breakup-.5)*.24);
      diffuseColor.a*=softEdge*(.25+breakup*.65);
    `,
      );
  };
  foamMaterial.customProgramCacheKey = () => 'zephyr-porous-foam-v2';
  const towerFoam = new T.InstancedMesh(foamGeometry, foamMaterial, 40);
  towerFoam.name = 'Zephyr / soft aeration along the falling arc';
  towerFoam.userData.aoExclude = true;
  towerFoam.frustumCulled = false;
  towerWater.add(towerFoam);
  const foamMatrix = new T.Matrix4(),
    foamPosition = new T.Vector3(),
    foamScale = new T.Vector3();
  const foamRotation = new T.Quaternion(),
    foamAxis = new T.Vector3(0, 0, 1);

  const towerMistGeometry = new T.BufferGeometry();
  towerMistGeometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(new Float32Array(512 * 3), 3),
  );
  const towerMistMaterial = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying float mistSize;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);mistSize=clamp(-position.y/360.,0.,1.);gl_PointSize=min(120.,(8.+mistSize*18.)*950./max(20.,-mv.z));gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying float mistSize;void main(){float d=length(gl_PointCoord-.5)*2.;float a=(1.-smoothstep(0.,1.,d))*(.025+mistSize*.045);gl_FragColor=vec4(.75,.85,.87,a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
  });
  const towerMist = new T.Points(towerMistGeometry, towerMistMaterial);
  towerMist.name = 'Zephyr / depth spray along falling water';
  towerMist.userData.aoExclude = true;
  towerMist.frustumCulled = false;
  towerWater.add(towerMist);

  place('cloudspire-needle', track.landmarks.cloudspire.s, {
    scale: [1.2, 0.92, 1.2],
    position: [
      track.landmarks.cloudspire.position[0],
      5,
      track.landmarks.cloudspire.position[2],
    ],
  });
  place('island-shard', track.landmarks.cloudspire.s, {
    position: [
      track.landmarks.cloudspire.position[0],
      -10,
      track.landmarks.cloudspire.position[2],
    ],
    scale: 1.5,
  });
  const haloFrame = groundFrame(track, track.landmarks.halo.s);
  const haloCenter = haloFrame.position
    .clone()
    .addScaledVector(haloFrame.tangent, 450)
    .addScaledVector(haloFrame.right, -80)
    .addScaledVector(haloFrame.up, 90);
  const halo = place('broken-halo', track.landmarks.halo.s, {
    position: haloCenter.toArray(),
    scale: 1.3,
  });
  halo.rotation.x = 0.85;
  // A finite family of terraces supports sources, churches and inward views.
  const clearance = createRouteClearance(track, {
    sidePadding: 18,
    localVertical: [-25, 42],
  });
  for (let i = 0; i < 30; i++) {
    const s = ((i + 0.37) * track.length) / 30;
    const side = i % 2 === 0 ? 1 : -1;
    const lateral = side * (165 + ((i * 71) % 140)),
      height = -22 - ((i * 43) % 85),
      scale = 0.4 + ((i * 17) % 60) / 100;
    const p = stonePoint(track, s, lateral, height);
    if (
      !clearance.clears(
        p.x,
        p.z,
        270 * scale,
        245 * scale,
        p.y + 31 * scale,
        0,
        p.y - 240 * scale,
      )
    )
      continue;
    place(`island-${['grand', 'terrace', 'shard'][i % 3]}`, s, {
      lateral,
      height,
      scale: [
        scale * (0.9 + (i % 4) * 0.05),
        scale * (0.65 + (i % 5) * 0.11),
        scale * (0.92 + (i % 3) * 0.06),
      ],
      yaw: i * 0.72,
    });
    if (i % 3 === 0) {
      place('chapel', s, {
        lateral,
        height: height + 17,
        scale: 0.64,
        yaw: i * 0.72,
      });
      place('waterfall', s, {
        lateral: lateral + 30,
        height: height - 15,
        scale: 0.55,
      });
    }
  }
  // Taller midground groups meet their own terraces and stay outside every
  // banked route span. Their staggered elevations make the ascent legible.
  for (const [s, side, scale, height, kind] of [
    // Low cloister leaves the collapsing belfry readable above its roof.
    [620, 1, 0.48, -26, 'abbey-quarter'],
    [2060, -1, 0.68, 15, 'falling-tower'],
    [2310, 1, 0.54, -10, 'chapel'],
    [2530, -1, 1.15, 20, 'abbey-quarter'],
    [2890, 1, 0.61, 36, 'chapel'],
    [3290, -1, 0.65, -4, 'falling-tower'],
    [3690, -1, 0.95, 12, 'abbey-quarter'],
    [4180, 1, 1.0, 28, 'abbey-quarter'],
    [4640, -1, 0.7, 15, 'chapel'],
  ]) {
    for (const offset of [165, 205, 260, 320]) {
      const lateral = side * offset,
        p = stonePoint(track, s, lateral, height);
      if (
        !clearance.clears(
          p.x,
          p.z,
          245 * scale,
          220 * scale,
          p.y + 270 * scale,
          0,
          p.y - 230 * scale,
        )
      )
        continue;
      const base =
        kind === 'falling-tower' || kind === 'abbey-quarter'
          ? 0
          : kind === 'chapel'
            ? -28
            : -34;
      place(kind, s, { lateral, height, scale, yaw: side * 0.34 });
      place('island-grand', s, {
        lateral,
        height: height + base * scale,
        scale: scale * 0.98,
        yaw: side * 0.34,
      });
      place('waterfall', s, {
        lateral: lateral + side * 55 * scale,
        height: height + base * scale - 3,
        scale: scale * 0.65,
      });
      break;
    }
  }
  // Four elevated outer shrines give each quarter of the cloud spiral a
  // different midground silhouette without entering its inner road envelope.
  const spire = track.landmarks.cloudspire.position;
  for (const [dx, dz, y, scale, kind] of [
    [360, 0, 172, 0.58, 'chapel'],
    [0, -360, 125, 0.48, 'cathedral-facade'],
    [-360, 0, 220, 0.62, 'chapel'],
    [0, 360, 150, 0.52, 'falling-tower'],
  ]) {
    const x = spire[0] + dx,
      z = spire[2] + dz;
    if (
      !clearance.clears(
        x,
        z,
        245 * scale,
        220 * scale,
        y + 270 * scale,
        0,
        y - 230 * scale,
      )
    )
      continue;
    const base =
      kind === 'falling-tower' || kind === 'abbey-quarter'
        ? 0
        : kind === 'chapel'
          ? -28
          : -34;
    const pos = [x, y, z];
    place(kind, track.landmarks.cloudspire.s, {
      position: pos,
      scale,
      yaw: Math.atan2(dx, dz),
    });
    place('island-grand', track.landmarks.cloudspire.s, {
      position: [x, y + base * scale, z],
      scale: scale * 0.95,
    });
    place('waterfall', track.landmarks.cloudspire.s, {
      position: [x + 42 * scale, y + base * scale, z],
      scale: scale * 0.8,
    });
  }
  // Skyline districts give the upper ring and return a constructed destination.
  // Each district is a single deep abbey composition on a broad rooted terrace.
  for (const [x, y, z, scale, yaw] of [
    [-1570, 42, 525, 1.03, -0.57],
    [-1380, 118, 755, 0.74, 0.23],
    [-988, 24, -1250, 1.14, 0.41],
    [30, 18, -1580, 0.88, -0.42],
    [-760, 120, 1150, 1.45, 0.65],
    [-580, 80, -650, 1.65, -0.18],
    [780, -100, -820, 2.0, 0.4],
    [820, 115, 610, 1.9, -0.9],
    [420, 180, 1120, 2.2, 0.3],
    [-1200, -160, 0, 1.8, 0.85],
  ]) {
    if (
      !clearance.clears(
        x,
        z,
        310 * scale,
        310 * scale,
        y + 175 * scale,
        yaw,
        y - 245 * scale,
      )
    )
      continue;
    place('abbey-quarter', 0, { position: [x, y, z], scale, yaw });
    place('island-grand', 0, {
      position: [x, y - 22 * scale, z],
      scale: [scale * 1.1, scale * 1.1, scale * 1.15],
      yaw,
    });
    place('waterfall', 0, {
      position: [x + 105 * scale, y - 26 * scale, z + 35 * scale],
      scale: [scale * 0.55, scale * 1.35, scale * 0.6],
      yaw,
    });
  }
  function basin(s, height, lateral = 0) {
    place('aqueduct-source', s, { height, lateral });
    place('island-terrace', s, { height: height - 148, lateral, scale: 0.9 });
  }
  const curtains = [];
  for (const curtain of track.curtains) {
    const curtainMesh = place('waterfall-curtain', curtain.s, {
      height: 62,
      scale: 1,
    });
    curtains.push(curtainMesh);
    curtainMesh.add(createFallSpray(water.clock, { crossing: true }));
    basin(curtain.s, 62);
    const sourceSide = curtain.id === 'falls-curtain' ? -210 : 135;
    basin(curtain.s - 55, 165, sourceSide);
    const impactSpray = createFallSpray(water.clock);
    impactSpray.position.copy(
      stonePoint(track, curtain.s - 55, sourceSide, 165),
    );
    const sourceFrame = groundFrame(track, curtain.s - 55);
    impactSpray.rotation.y = Math.atan2(
      sourceFrame.tangent.x,
      sourceFrame.tangent.z,
    );
    impactSpray.scale.set(1.1, 0.43, 1.3);
    group.add(impactSpray);
    const contactFoam = createImpactFoam(water.clock);
    contactFoam.position
      .copy(stonePoint(track, curtain.s - 55, sourceSide, 25.6))
      .addScaledVector(sourceFrame.tangent, 25);
    contactFoam.rotation.y = impactSpray.rotation.y;
    group.add(contactFoam);
    place('island-terrace', curtain.s, {
      lateral: -124,
      height: 62,
      scale: 0.72,
    });
  }
  // Light shafts and rose pools are narrow local volumes; they never obscure a landing.
  const shafts = new T.Group();
  group.add(shafts);
  const shaftMaterial = new T.MeshBasicMaterial({
    color: '#f7d8bc',
    transparent: true,
    opacity: 0.016,
    depthWrite: false,
    side: T.DoubleSide,
  });
  shaftMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 shaftUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nshaftUV=uv;',
      );
    shader.fragmentShader =
      'varying vec2 shaftUV;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.a*=pow(sin(shaftUV.x*3.14159),3.)*sin(shaftUV.y*3.14159);',
      );
  };
  const shaftGeometry = new T.CylinderGeometry(1.4, 9, 66, 24, 1, true);
  for (let s = rose + 28; s < track.jumps[1].takeoff - 25; s += 89) {
    const m = new T.Mesh(shaftGeometry, shaftMaterial);
    m.position.copy(stonePoint(track, s, 24, 30));
    m.rotation.z = -0.38;
    m.userData.aoExclude = true;
    shafts.add(m);
    const light = new T.PointLight(
      s % 2 > 1 ? '#e7b8e6' : '#ffe0ab',
      680,
      68,
      1.7,
    );
    light.position.copy(stonePoint(track, s, 23, 25));
    group.add(light);
  }
  group.add(createZephyrPracticals(track));
  const roseLight = new T.PointLight('#b6d8ff', 180, 100, 1.8);
  roseLight.position.copy(stonePoint(track, rose + 15, 0, 34));
  group.add(roseLight);
  // Cloud shelves form a low, finite second scale system below the actual route.
  const cloudGeometry = new T.BufferGeometry();
  const cloudPositions = [];
  for (let i = 0; i < 80; i++) {
    const a = i * 2.39996,
      r = 440 + (i % 13) * 80;
    cloudPositions.push(
      Math.cos(a) * r,
      -145 - (i % 7) * 26,
      320 + Math.sin(a) * r,
    );
  }
  cloudGeometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(cloudPositions, 3),
  );
  const cloudMaterial = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock: { value: 0 } },
    vertexShader: `varying float seed;void main(){seed=position.x*.031;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=min(650.,235000./max(50.,-mv.z));gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying float seed;uniform float clock;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    void main(){vec2 p=gl_PointCoord*2.-1.;vec2 q=p*3.+seed;float n=noise(q)*.55+noise(q*2.1)*.27+noise(q*4.3)*.12+noise(q*8.7)*.06;float r=length(p*vec2(.9,1.45));float a=smoothstep(.25,.75,n)*(1.-smoothstep(.15,.96,r))*.56;vec3 shade=mix(vec3(.34,.38,.50),vec3(.78,.69,.65),smoothstep(-.6,.8,-p.y+n*.4));gl_FragColor=vec4(shade,a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
  });
  const clouds = new T.Points(cloudGeometry, cloudMaterial);
  clouds.name = 'Zephyr / translucent lower cloud shelves';
  clouds.userData.aoExclude = true;
  group.add(clouds);
  const dropletGeometry = new T.BufferGeometry();
  const drops = new Float32Array(36 * 3);
  for (let i = 0; i < 36; i++) {
    drops[i * 3] = Math.sin(i * 8.2) * 3.1;
    drops[i * 3 + 1] = 0.7 + (i % 5) * 0.22;
    drops[i * 3 + 2] = -1 - (i % 9) * 0.5;
  }
  dropletGeometry.setAttribute('position', new T.BufferAttribute(drops, 3));
  const dropletMaterial = new T.PointsMaterial({
    color: '#d5f5ff',
    size: 0.13,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  dropletMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.a*=1.-smoothstep(.12,.5,length(gl_PointCoord-.5));',
    );
  };
  const shipSpray = new T.Points(dropletGeometry, dropletMaterial);
  shipSpray.name = 'Zephyr / water streaming from Kestrel';
  shipSpray.frustumCulled = false;
  group.add(shipSpray);
  const shipMaterials = new Map();
  const detail = createZephyrDetails({ track, stoneTexture });
  group.add(detail.group);
  group.add(createZephyrInfrastructure(track, stoneTexture));
  const sceneLights = [];
  view.scene.traverse((o) => {
    if (o.isLight && !group.getObjectById(o.id))
      sceneLights.push({ light: o, intensity: o.intensity });
  });
  const initialEnvironment = view.scene.environmentIntensity;
  let disposed = false,
    event = { fall: 0 },
    wetness = 0,
    interior = 0;
  group.userData.metrics = {
    ownedAssets: FILES.length,
    placements: placed.length,
    majorAssetWorkflow: 'scene-imagegen-to-Blender',
  };
  group.userData.clearanceReport = {
    tested:
      'ordinary island AABBs; hero apertures authored and separately tested',
    placements: placed,
  };
  group.userData.getWaterPresentation = () => ({
    wetness,
    interior,
    towerFall: event.fall,
    flowTime: water.clock.value,
  });
  finishZephyrLighting(group);
  return {
    group,
    setReflection: water.setReflection,
    update(frame) {
      if (disposed) return;
      const eye = frame.camera?.position;
      if (eye)
        for (const cluster of scenery) {
          const { object, sphere, parts } = cluster;
          const distance = sphere.distanceToPoint(eye);
          object.userData.aoExclude = distance > 145;
          const distant = distance > (cluster.distant ? 455 : 540);
          if (cluster.distant === distant) continue;
          cluster.distant = distant;
          for (const { mesh, near, far } of parts)
            mesh.geometry = distant ? far : near;
        }
      water.update(frame);
      detail.update({ ...frame, waterTime: water.clock.value });
      interior = frame.reviewing ? 0 : interiorAt(track, frame.state.distance);
      for (const entry of sceneLights)
        entry.light.intensity =
          entry.intensity *
          (1 - interior * (entry.light.isDirectionalLight ? 0.86 : 0.58));
      view.scene.environmentIntensity =
        initialEnvironment * (1 - interior * 0.62);
      wetness = wetnessForFrame(track, frame.state.distance, frame.time);
      const activeShipMaterials = new Set();
      frame.ship.group.traverse((object) => {
        for (const m of [object.material].flat().filter(Boolean)) {
          if (!m.isMeshStandardMaterial) continue;
          activeShipMaterials.add(m);
          if (!shipMaterials.has(m)) shipMaterials.set(m, m.roughness);
          m.roughness = Math.max(
            0.16,
            shipMaterials.get(m) * (1 - wetness * 0.55),
          );
        }
      });
      for (const [m, roughness] of shipMaterials)
        if (!activeShipMaterials.has(m)) {
          m.roughness = roughness;
          shipMaterials.delete(m);
        }
      const start = track.zephyrPresentation?.towerStart;
      event = sampleTowerEvent(start == null ? -1 : frame.time - start);
      towerPivot.rotation.z = event.tilt * 0.42;
      towerPivot.rotation.x = event.tilt * 0.8;
      towerPivot.position.y = towerAnchor.y - event.drop;
      towerIsland.rotation.z = -event.fall * 0.08;
      towerWater.rotation.z = -event.trail * 0.25;
      towerWater.rotation.x = -event.trail * 0.3;
      towerWater.scale.y = 1.4 + event.trail * 0.3;
      if (previousWaterTrail !== event.trail)
        for (const { object, rest } of trailingMeshes) {
          const positions = object.geometry.attributes.position;
          for (let i = 0; i < positions.count; i++) {
            const q = Math.max(0, Math.min(1, -rest[i * 3 + 1] / 360));
            // Keep the width transverse to the curved centreline, in scaled
            // world units; a horizontal shear visually collapses the long fall.
            const tangentX = 850 * (1 - q) * event.trail;
            const tangentY = 360 * towerWater.scale.y;
            const angle =
              Math.atan2(tangentX, tangentY) *
              T.MathUtils.smoothstep(q, 0.015, 0.12);
            const width =
              rest[i * 3] * (1 + 0.18 * Math.sin(q * 19) * event.trail);
            positions.setXYZ(
              i,
              width * Math.cos(angle) + (2 * q - q * q) * 850 * event.trail,
              rest[i * 3 + 1] +
                (width * Math.sin(angle) * 0.5) / towerWater.scale.y,
              rest[i * 3 + 2] - q * q * 180 * event.trail,
            );
          }
          positions.needsUpdate = true;
          object.geometry.computeVertexNormals();
          object.geometry.computeBoundingSphere();
        }
      previousWaterTrail = event.trail;
      towerFoam.count = frame.settings.quality === 'low' ? 24 : 40;
      towerFoam.visible = event.fall > 0.005;
      for (let i = 0; i < towerFoam.count; i++) {
        const q =
          0.035 + ((i * 0.61803398875 + water.clock.value * 0.085) % 1) * 0.91;
        const radius = (5 + ((i * 13) % 9)) * Math.sin(q * Math.PI);
        foamPosition.set(
          (2 * q - q * q) * 850 * event.trail + Math.sin(i * 8.71) * 23,
          -q * 360,
          q * q * (22 - 180 * event.trail) + Math.cos(i * 5.1) * 8,
        );
        foamScale.set(
          radius * (1.3 + (i % 3) * 0.3),
          radius * (0.45 + (i % 4) * 0.09),
          radius * 1.1,
        );
        foamRotation.setFromAxisAngle(foamAxis, i * 1.71);
        foamMatrix.compose(foamPosition, foamRotation, foamScale);
        towerFoam.setMatrixAt(i, foamMatrix);
      }
      towerFoam.instanceMatrix.needsUpdate = true;
      const mist = towerMistGeometry.attributes.position;
      const mistTime = frame.settings.reducedMotion ? 0 : frame.time;
      for (let i = 0; i < mist.count; i++) {
        const q = (i * 0.61803398875 + mistTime * 0.1) % 1;
        mist.setXYZ(
          i,
          (2 * q - q * q) * 850 * event.trail + Math.sin(i * 8.71) * 24,
          -q * 360 + Math.cos(i * 11.3) * 7,
          q * q * (22 - 180 * event.trail) + Math.sin(i * 7.31) * 18,
        );
      }
      mist.needsUpdate = true;
      towerMist.visible = event.fall > 0.01;
      towerMistGeometry.setDrawRange(
        0,
        frame.settings.quality === 'low' ? 256 : 512,
      );
      shipSpray.visible = wetness > 0.02 && !frame.reviewing;
      const droplets = shipSpray.geometry.attributes.position;
      for (let i = 0; i < droplets.count; i++) {
        const phase =
          ((frame.settings.reducedMotion ? 0 : frame.time) * 5 + i * 0.73) % 5;
        droplets.setY(i, 0.6 + (i % 5) * 0.22 - phase * 0.12);
        droplets.setZ(i, -1 - phase);
      }
      droplets.needsUpdate = true;
      shipSpray.position.copy(frame.ship.group.position);
      shipSpray.quaternion.copy(frame.ship.group.quaternion);
      dropletMaterial.opacity =
        wetness * (frame.settings.reducedMotion ? 0.2 : 0.55);
      shafts.visible = !frame.reviewing;
      clouds.position.x = frame.settings.reducedMotion
        ? 0
        : Math.sin(frame.time * 0.012) * 7;
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      for (const [m, roughness] of shipMaterials) m.roughness = roughness;
      shipMaterials.clear();
      for (const e of sceneLights) e.light.intensity = e.intensity;
      view.scene.environmentIntensity = initialEnvironment;
      group.remove(water.group);
      water.dispose();
      // Water owns its replacement materials; remove them from the generic owner.
      owners.traverse((o) => {
        if (o.isMesh && /gravity accelerated/.test(o.material.name))
          o.material = [];
      });
      group.traverse((o) => {
        if (o.isMesh && /gravity accelerated/.test(o.material?.name))
          o.material = [];
      });
      for (const { parts } of scenery)
        for (const { mesh, near } of parts) mesh.geometry = near;
      lods.dispose();
      group.add(owners);
      release(group);
    },
  };
}
