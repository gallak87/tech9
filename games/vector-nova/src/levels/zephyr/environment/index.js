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
import { breakRose } from './rose.js';
import { replaceShader } from '../../../renderer/shader-patch.js';
import * as T from 'three';
import { assetURL } from '../../../assets/url.js';
import { finishZephyrLighting } from './lighting.js';
import { createZephyrInfrastructure } from './infrastructure.js';
import { createZephyrPracticals } from './practicals.js';
import { createZephyrWater } from './water.js';
import { createFallSpray } from './fall-spray.js';
import { createSpillway } from './spillway.js';
import { createAbbeyLanterns, createChapelPinnacles } from './details.js';
import { createArrivalMasonry } from './solids.js';
import { belfryFoot, crossingFrame } from './crossing-frame.js';
import { distantDistricts } from './distances.js';
import { buildRoofDistricts } from './districts.js';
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
  // Two side discharges, distinct from the traversable airborne sheets.
  // A local placement view leaves the shared water owner and Skywell intact.
  const waterCourts = [105, 4400];
  const water = createZephyrWater(
    {
      ...track,
      curtains: track.curtains.map((c, i) => ({
        ...c,
        s: waterCourts[i] + 55,
      })),
    },
    stoneTexture,
  );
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
  const lanterns = createAbbeyLanterns(stoneTexture);
  library['abbey-quarter'].add(lanterns);
  library.chapel.add(createChapelPinnacles(lanterns.material));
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
  breakRose(library['cathedral-facade']);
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
    if (o.isMesh && !o.material.transparent) surfaces.push(o.geometry);
  });
  const lods = await createBasilicaLods(surfaces);
  // The shared reduction is too coarse for the thin open lanterns at
  // this viewing distance. Reduce their authored spans directly, with
  // sub-metre error, so every roof remains seated on its colonnade.
  const clerestory = new Set();
  library['abbey-quarter'].traverse((o) => {
    if (o.isMesh && /limestone|pale/.test(o.name)) clerestory.add(o.geometry);
  });
  library.waterfall.traverseVisible((o) => {
    if (o.isMesh) surfaces.push(o.geometry);
  });
  const skyline = await distantDistricts(surfaces, lods, clerestory);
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
      object.userData.zephyrBay = s;
      for (const x of [-42.92, 42.92])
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
    {
      const sphere = new T.Box3()
        .setFromObject(object)
        .getBoundingSphere(new T.Sphere());
      const parts = [];
      object.traverseVisible((mesh) => {
        if (!mesh.isMesh) return;
        const near = mesh.geometry;
        const far = skyline.get(near)?.userData.clerestory
          ? skyline.get(near)
          : (lods.far.get(near) ?? near);
        const detail =
          /hanging garden|wing footings|ferrules|aisle|suspension caps|__moss|__rock_light|island-.*__bronze|__rose_|^Zephyr . thinning/.test(
            mesh.name,
          );
        const medium =
          /aqueduct-source__(shadow|pale|copper|bronze|water)|island-.*__(pale|copper)|falling-tower__bronze|abbey-quarter__(shadow|bronze)|nave-bay__(shadow|bronze|copper)/.test(
            mesh.name,
          );
        const limit = detail ? 485 : medium ? 930 : Infinity;
        const sky = /falling-tower|cathedral-facade|abbey-quarter|chapel/.test(
          name,
        )
          ? far
          : (skyline.get(near) ?? far);

        parts.push({ mesh, near, far, sky, limit, shadow: mesh.castShadow });
      });
      scenery.push({
        object,
        sphere,
        parts,
        scale: Math.max(0.62, Math.min(2, object.scale.x)),
      });
    }
    group.add(object);
    placed.push({ name, s, lateral, height, scale });
    return object;
  }
  const rose = track.landmarks.roseWindow.s;
  const spillway = createSpillway(track);
  group.add(spillway.group);
  group.add(createArrivalMasonry(track, stoneTexture));
  const districts = buildRoofDistricts({
    track,
    group,
    stoneTexture,
    place,
    water,
  });
  for (const [i, s] of waterCourts.entries()) {
    const x = i === 0 ? -210 : 135;
    const frame = groundFrame(track, s);
    const point = (y, z) =>
      stonePoint(track, s, x, y).addScaledVector(frame.tangent, z);
    const source = place('aqueduct-source', s, { height: 165, lateral: x });
    const spray = createFallSpray(water.clock);
    spray.scale.set(0.64, 0.41, 1);
    source.add(spray);
    // The carved lip seats into the piers above a contained pool. Low
    // transepts flank the river rising all the way from the rocky ledge.
    place('island-terrace', s, {
      position: point(-27, 1).toArray(),
      scale: [1.05, 1, 1.25],
    });
    place('chapel', s, { position: point(-7, -54).toArray(), scale: 0.68 });
    districts.foam(point(25, 25), source.rotation.y, 38);
  }
  const towerS = track.jumps[0].takeoff;
  const towerPivot = new T.Group();
  const towerAnchor = belfryFoot(track);
  const axis = crossingFrame(track, 0);
  towerPivot.position.copy(towerAnchor);
  towerPivot.rotation.order = 'YXZ';
  towerPivot.rotation.y = axis.yaw;
  group.add(towerPivot);
  const tower = library['falling-tower'].clone(true);
  tower.scale.setScalar(1.08);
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
  // The upstream bell arch discharges in front of the scaffold, exposing
  // its paired replacement sluices only after the tower falls clear.
  wakeMesh.material.emissive.set('#8ac9df');
  towerWater.position.set(3, 208, -21);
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

  // A plinth fractures above the lower font. After the collapse the water
  // drains through the exposed pair of scuppers in its two outer corners.
  // The twin spill mouths are on the upstream wall of the tower plinth.
  // Once its crown breaks free, both streams pour toward the pilot, into the
  // lower font, clearing the physical rose aperture by at least 32 metres.
  place('aqueduct-source', towerS, {
    position: axis.point(-132, 108, 81).toArray(),
    yaw: Math.PI,
    scale: [1.16, 1.17, 1.5],
  });
  const forks = [-1, 1].map((side) =>
    place('waterfall', towerS, {
      position: axis.point(-132 + side * 31, 108, 81).toArray(),
      yaw: Math.PI,
      scale: [side < 0 ? 0.74 : 0.61, 0.8, 1],
    }),
  );
  const lowerBowl = axis.point(-145, -96, 86);
  districts.court(lowerBowl, 91, 0, axis.yaw, [[Math.PI, 0.41, 398]], 36);
  const catchIsland = place('island-terrace', towerS, {
    position: lowerBowl.clone().addScaledVector(axis.up, -58).toArray(),
    scale: [1.03, 1.32, 1.72],
  });
  catchIsland.name = 'Zephyr / fractured belfry terrace';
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
  for (const s of [2470, 2630, 2790, 2960, 3090, 3260, 7850, 7950, 8050]) {
    const m = new T.Mesh(shaftGeometry, shaftMaterial);
    m.position.copy(stonePoint(track, s, 24, 30));
    m.rotation.z = -0.38;
    m.userData.aoExclude = true;
    shafts.add(m);
    if (![2470, 2960, 3260, 7950].includes(s)) continue;
    const light = new T.PointLight(
      s % 2 > 1 ? '#e7b8e6' : '#ffe0ab',
      2800,
      124,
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
  for (let i = 0; i < 177; i++) {
    const a = i * 2.39996,
      r = 240 + (i % 23) * 112;
    cloudPositions.push(
      -1770 + Math.cos(a) * r,
      -443 - (i % 7) * 36,
      Math.sin(a) * r * 0.72,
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
  group.add(await createZephyrInfrastructure(track, stoneTexture));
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
    setReflection(texture) {
      water.setReflection(texture);
      districts.setReflection(texture);
    },
    update(frame) {
      if (disposed) return;
      const eye = frame.camera?.position;
      if (eye)
        for (const cluster of scenery) {
          const { object, sphere, parts, scale } = cluster;
          const distance = sphere.distanceToPoint(eye);
          object.userData.aoExclude = distance > 145;
          const center = sphere.center.distanceTo(eye);
          const tier = Math.max(distance / scale, center / scale - 62);
          const bay = object.userData.zephyrBay;
          const nearBay =
            bay && Math.abs(bay - (frame.state.distance % track.length)) < 78;
          for (const part of parts) {
            const { mesh, near, far, sky, limit, shadow } = part;
            mesh.visible = distance < limit * Math.min(1.3, scale);
            mesh.castShadow = shadow && distance < 75 && (!bay || nearBay);
            mesh.geometry =
              tier > 660 ? sky : tier > 92 || (bay && !nearBay) ? far : near;
          }
        }
      if (eye) districts.update(eye);
      water.update(frame);
      spillway.update(frame);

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
      towerPivot.rotation.z = event.tilt * 0.93;
      towerPivot.rotation.x = event.tilt * -0.16;
      towerPivot.position.y = towerAnchor.y - event.drop;
      towerIsland.rotation.z = -event.fall * 0.08;
      // The water remains attached to the moving bell chamber, then drops
      // under gravity in world space rather than swinging like a rigid fin.
      towerWater.quaternion
        .copy(towerPivot.quaternion)
        .invert()
        .multiply(new T.Quaternion().setFromAxisAngle(axis.up, axis.yaw));
      forks.forEach((fork) => {
        fork.visible = event.split > 0;
        fork.scale.y = 0.81 * event.split;
      });
      towerWater.scale.x = 0.7 - event.split * 0.52;

      towerWater.scale.y = 1.07 + event.trail * 0.16;
      if (previousWaterTrail !== event.trail)
        for (const { object, rest } of trailingMeshes) {
          const positions = object.geometry.attributes.position;
          for (let i = 0; i < positions.count; i++) {
            const q = Math.max(0, Math.min(1, -rest[i * 3 + 1] / 360));
            // Keep the width transverse to the curved centreline, in scaled
            // world units; a horizontal shear visually collapses the long fall.
            const tangentX = 252 * (1 - q) * event.trail;
            const tangentY = 360 * towerWater.scale.y;
            const angle =
              Math.atan2(tangentX, tangentY) *
              T.MathUtils.smoothstep(q, 0.015, 0.12);
            const width =
              rest[i * 3] *
              (0.61 + 0.54 * T.MathUtils.smoothstep(q, 0, 0.19)) *
              (1 + 0.18 * Math.sin(q * 19) * event.trail);
            positions.setXYZ(
              i,
              width * Math.cos(angle) + (2 * q - q * q) * 252 * event.trail,
              rest[i * 3 + 1] +
                (width * Math.sin(angle) * 0.5) / towerWater.scale.y,
              rest[i * 3 + 2] - q * q * 115 * event.trail,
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
          (2 * q - q * q) * 252 * event.trail + Math.sin(i * 8.71) * 23,
          -q * 360,
          q * q * (22 - 115 * event.trail) + Math.cos(i * 5.1) * 8,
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
          (2 * q - q * q) * 252 * event.trail + Math.sin(i * 8.71) * 24,
          -q * 360 + Math.cos(i * 11.3) * 7,
          q * q * (22 - 115 * event.trail) + Math.sin(i * 7.31) * 18,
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
      group.remove(spillway.group);
      spillway.dispose();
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
      skyline.forEach((g) => g.dispose());
      lods.dispose();
      group.add(owners);
      release(group);
    },
  };
}
