import { helionVisibility } from '../track/visibility.js';
import { SHIELD_Y } from './shield.js';
import { fadeSunShadowEdges } from '../../../renderer/sun-shadow-edge.js';
import { createHelionArchitecture } from './architecture.js';
import * as T from 'three';
import { assetURL } from '../../../assets/url.js';
import { loadLevelModel } from '../../../assets/level-model.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createRouteClearance,
  groundFrame,
} from '../../../environment/placement.js';
import { sampleHelionProminences, sampleHelionThermal } from '../thermal.js';
import { finishThermalMaterial } from './materials.js';
import { createThermalSurfaces } from './thermal-surfaces.js';
import { createPlasmaVolume } from './plasma-volume.js';

export const helionModel = assetURL(
  'assets/levels/helion/thermal-observatory.glb.gz',
);

function release(...groups) {
  const geometries = new Set();
  const materials = new Set();
  for (const group of groups)
    group.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      for (const material of Array.isArray(object.material)
        ? object.material
        : object.material
          ? [object.material]
          : [])
        materials.add(material);
    });
  for (const item of geometries) item.dispose();
  for (const item of materials) item.dispose();
}

function flareMaterial(core = false, cloud = false) {
  return new T.ShaderMaterial({
    name: `Helion / modeled ${core ? 'hot core' : cloud ? 'turbulent red pocket' : 'plasma sheet'}`,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { strength: { value: 0.6 }, time: { value: 0 } },
    vertexShader: `attribute vec4 color;varying float plasmaEdge;varying vec3 plasmaView;varying vec3 local;varying vec3 norm;uniform float time;uniform float strength;
    void main(){local=position;plasmaEdge=color.r;norm=normalMatrix*normal;vec3 p=position;p.y*=.14+.86*strength;p.x+=sin(position.y*.009+time*.17)*18.*strength;p.z+=sin(position.y*.031+position.x*.017+time*.11)*6.;${cloud ? 'p+=normal*8.*sin(position.x*.063+sin(position.y*.071+time*.14)*3.)*strength;' : ''}plasmaView=-(modelViewMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying float plasmaEdge;varying vec3 plasmaView;varying vec3 local; varying vec3 norm; uniform float strength; uniform float time;
    float plasmaHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
    float plasmaNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(plasmaHash(i),plasmaHash(i+vec3(1,0,0)),f.x),mix(plasmaHash(i+vec3(0,1,0)),plasmaHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(plasmaHash(i+vec3(0,0,1)),plasmaHash(i+vec3(1,0,1)),f.x),mix(plasmaHash(i+vec3(0,1,1)),plasmaHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float plasmaField(vec3 p){return plasmaNoise(p)*.57+plasmaNoise(p*2.13+5.7)*.28+plasmaNoise(p*4.3-8.1)*.15;}
    void main(){vec3 p=local*.035; p.y-=time*.045;float warp=plasmaField(p*.57);float field=plasmaField(p+warp*3.);
    float threads=pow(.5+.5*sin(local.x*.052+local.y*.061+warp*16.+field*8.),4.);
    vec3 c=mix(vec3(.32,.006,.002),vec3(2.55,.37,.012),.16+threads*.52+field*.25);c*=.42+strength*.85;
    ${core ? 'c=vec3(1.4,.12,.003)*(.4+field*.6);float alpha=(.12+field*.28)*smoothstep(.3,.57,field);' : cloud ? 'c=vec3(1.55,.045,.004)*(.25+field*.85)+vec3(.3,.06,.002)*pow(threads,8.);c*=.42+strength*.85;float alpha=(.08+field*.36)*smoothstep(.26,.60,field);' : 'c=vec3(.75,.019,.002)*(field*.8+.2)+vec3(1.4,.12,.005)*pow(threads,5.);c*=.42+strength*.85;float alpha=(.07+field*.37+threads*.17)*smoothstep(.24,.60,field);'}
    float facing=abs(dot(normalize(norm),normalize(plasmaView)));alpha*=smoothstep(.08,.5,facing)*smoothstep(.04,.54,plasmaEdge-field*.17);c*=.5+facing*.5;if(alpha<.025)discard;gl_FragColor=vec4(c,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
  });
}

/** Original Blender assets are placed as complete assemblies. No major asset
 * is discarded for low quality; only small distant service details are reduced. */
export async function createHelionEnvironment(
  { track, view, settings = {} },
  { loadAsset } = {},
) {
  const group = new T.Group();
  group.name = 'Helion / working thermal observatory';
  const asset = await (loadAsset
    ? loadAsset(helionModel)
    : loadLevelModel(helionModel));
  const templates = Object.fromEntries(
    asset.scene.children.map((part) => [part.name, part]),
  );
  const clearance = createRouteClearance(track, { localVertical: [-14, 22] });
  const placements = [];

  const bodies = [];
  const volumes = [];
  function clone(name) {
    if (!templates[name]) throw new Error(`Helion scene asset missing ${name}`);
    const result = templates[name].clone(true);
    result.traverse((part) => {
      if (part.isMesh) {
        part.castShadow = true;
        part.receiveShadow = true;
      }
    });
    return result;
  }
  function site(name, distance, offset, lift = -35, scale = 1, yaw = 0) {
    const object = clone(name);
    const frame = groundFrame(track, distance);
    object.scale.setScalar(scale);
    object.rotation.y = Math.atan2(frame.tangent.x, frame.tangent.z) + yaw;
    if (frame.position.y < SHIELD_Y) object.rotateZ(Math.PI);
    let accepted = false;
    let bounds;
    for (let attempt = 0; attempt < 48; attempt++) {
      object.position
        .copy(frame.position)
        .addScaledVector(
          frame.right,
          offset + Math.sign(offset) * attempt * 35,
        );
      object.position.y += lift;
      object.updateMatrixWorld(true);
      bounds = new T.Box3().setFromObject(object);
      const center = bounds.getCenter(new T.Vector3());
      const size = bounds.getSize(new T.Vector3());
      if (
        clearance.clears(
          center.x,
          center.z,
          size.x + 2,
          size.z + 2,
          bounds.max.y + 1,
          0,
          bounds.min.y - 1,
        )
      ) {
        accepted = true;
        break;
      }
    }
    if (!accepted)
      throw new Error(
        `Helion architecture fails route clearance: ${name} at ${distance}`,
      );
    group.add(object);
    placements.push({
      name,
      distance,
      bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
    });
    return object;
  }
  let observatory;
  try {
    // A repeated family with different joints/scale makes the ordinary road a
    // working facility, with gaps preserving long braking and star sightlines.
    for (const args of [
      ['Sunshield', 1120, 153, 8, 1.2, -0.6],
      ['RadiatorFan', 1650, -157, -22, 1.26, 0.48],
      ['RadiatorFan', 2440, 171, 25, 1.3, -0.46],
      ['InstrumentTower', 3530, -152, -24, 1.24, 0.67],
      ['Sunshield', 4930, 186, 35, 1.6, -0.35],
      ['InstrumentTower', 5490, -199, 40, 1.4, 0.48],
      ['RadiatorFan', 6360, -160, 35, 1.3, 0.68],
      ['Sunshield', 7600, 180, -20, 1.45, -0.7],
      ['RadiatorFan', 8180, 153, -10, 1.28, -0.2],
      ['RadiatorFan', 9270, -167, 8, 1.53, 0.4],
      ['Sunshield', 10930, -164, 6, 1.12, -0.5],
    ])
      site(...args);
    const flareDefinitions = [
      {
        id: 'crown',
        name: 'ProminenceCrown',
        s: 1090,
        scale: 1.65,
        yaw: Math.PI / 2,
        center: new T.Vector3(2640, 235, 2080),
      },
      {
        id: 'ribbon',
        name: 'ProminenceRibbon',
        s: 9980,
        scale: 1.55,
        yaw: 0,
        center: new T.Vector3(-150, 150, -1420),
      },
    ];
    for (const definition of flareDefinitions) {
      const body = clone(definition.name);
      body.scale.setScalar(definition.scale);
      body.rotation.y = definition.yaw;
      body.updateMatrixWorld(true);
      const initialBounds = new T.Box3().setFromObject(body);
      body.position
        .copy(definition.center)
        .sub(initialBounds.getCenter(new T.Vector3()));
      body.updateMatrixWorld(true);
      const bounds = new T.Box3().setFromObject(body);
      const center = bounds.getCenter(new T.Vector3()),
        size = bounds.getSize(new T.Vector3());
      if (
        !clearance.clears(
          center.x,
          center.z,
          size.x,
          size.z,
          bounds.max.y,
          0,
          bounds.min.y,
        )
      )
        throw new Error(
          `Helion prominence intersects driving corridor: ${definition.id}`,
        );
      group.add(body);
      placements.push({
        name: definition.name,
        distance: definition.s,
        bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
      });
      body.userData.aoExclude = true;
      const materials = [];
      body.traverse((part) => {
        if (!part.isMesh) return;
        const material = flareMaterial(
          part.material.name.includes('core'),
          part.material.name.includes('billow'),
        );
        part.material = material;
        part.visible = material.name.includes('hot core');
        part.castShadow = false;
        part.receiveShadow = false;
        materials.push(material);
      });
      const volume = createPlasmaVolume(
        JSON.parse(body.userData.helionDensityPockets),
      );
      body.add(volume.mesh);
      volumes.push(volume);
      const light = new T.PointLight('#ff7327', 0, 2600, 2);
      const spill = new T.PointLight('#ff6628', 0, 350, 2);
      const receiver = track.sample(definition.s);
      spill.position
        .copy(receiver.position)
        .addScaledVector(receiver.up, 65)
        .addScaledVector(receiver.right, -35);
      group.add(spill);
      light.position.copy(body.position).add(new T.Vector3(0, 210, 0));
      group.add(light);
      bodies.push({ ...definition, body, light, spill, materials, volume });
    }
    observatory = createHelionArchitecture({ track });
  } catch (error) {
    for (const volume of volumes) volume.dispose();
    release(asset.scene, group);

    throw error;
  }
  // Group whole parts so the chase and shadow cameras can independently
  // cull sections of the facility without splitting a single instrument.
  const districtCellSize = 620;
  group.updateMatrixWorld(true);
  const batches = new Map();
  const removed = [];
  group.traverse((object) => {
    if (!object.isMesh || object.material.isShaderMaterial) return;
    const center = new T.Vector3().setFromMatrixPosition(object.matrixWorld);
    const quadrant =
      Math.floor(center.x / districtCellSize) +
      ':' +
      Math.floor(center.z / districtCellSize);
    const key = `${object.material.uuid}:${quadrant}`;
    if (!batches.has(key))
      batches.set(key, { material: object.material, geometries: [] });
    const copy = object.geometry.clone().applyMatrix4(object.matrixWorld);
    for (const attribute of Object.keys(copy.attributes))
      if (!['position', 'normal', 'color'].includes(attribute))
        copy.deleteAttribute(attribute);
    batches.get(key).geometries.push(copy);
    removed.push(object);
  });
  for (const object of removed) object.removeFromParent();
  for (const { material, geometries } of batches.values()) {
    const merged = mergeGeometries(geometries);
    for (const part of geometries) part.dispose();
    if (!merged) throw new Error('Helion static architecture batching failed');
    const mesh = new T.Mesh(merged, material);
    mesh.name = `Helion / thermal district / ${material.name}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const thermal = createThermalSurfaces(track);
  group.add(thermal.group);
  const finished = new Set();
  for (const root of [asset.scene, group])
    root.traverse((object) => {
      for (const material of [object.material].flat().filter(Boolean)) {
        if (finished.has(material)) continue;
        finished.add(material);
        finishThermalMaterial(
          material,
          /copper/i.test(material.name)
            ? 'copper'
            : /graphite|shield|carbon/i.test(material.name)
              ? 'graphite'
              : 'ceramic',
        );
      }
    });
  group.add(observatory.group);
  const select = view?.renderer ? helionVisibility(observatory.group) : null;
  fadeSunShadowEdges(group);
  const baseSun = view?.sun?.intensity ?? 2.8;
  let disposed = false;
  let time = 0;
  let currentSun = baseSun;
  const metrics = {
    assetBytes: 7530252,
    modelPlacements: placements.length,
    source: helionModel,
    placements,

    meshCount: 0,
    triangles: 0,
  };
  group.traverse((object) => {
    if (!object.isMesh) return;
    metrics.meshCount++;
    metrics.triangles +=
      ((object.count ?? 1) *
        (object.geometry.index?.count ??
          object.geometry.attributes.position.count)) /
      3;
  });
  group.userData.metrics = metrics;
  return {
    group,
    metrics,
    setReflection(texture) {
      observatory.setReflection(texture);
    },
    update(frame = {}) {
      time = frame.state?.time ?? frame.time ?? time;
      observatory.update(time);
      select?.(frame);
      const current = frame.settings ?? settings;
      thermal.update({ ...frame, time, settings: current });
      const prominences = sampleHelionProminences(time);
      for (const body of bodies) {
        const event = prominences.find((entry) => entry.id === body.id);
        for (const material of body.materials) {
          material.uniforms.strength.value = event.strength;
          material.uniforms.time.value = current.reducedMotion ? 0 : time;
        }
        body.volume.update(event.strength, time, current);
        body.light.intensity = 4000 + event.strength ** 2 * 650000;
        body.spill.intensity = 1000 + event.strength ** 2 * 9000;
      }
      const state = frame.state;
      if (state) {
        const thermalSample = sampleHelionThermal(
          track,
          state.distance ?? 0,
          state.lateral ?? 0,
          time,
        );
        if (view?.sun) {
          const target =
            baseSun *
            (thermalSample.sheltered ? 0.36 : 1) *
            (0.91 +
              0.12 * prominences[0].strength +
              0.08 * prominences[1].strength);
          currentSun = frame.reset
            ? target
            : T.MathUtils.lerp(
                currentSun,
                target,
                1 - Math.exp(-Math.max(0, frame.dt ?? 0) * 2.2),
              );
          view.sun.intensity = currentSun;
        }
      }
    },
    reset() {
      time = 0;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (view?.sun) view.sun.intensity = baseSun;
      observatory.group.removeFromParent();
      observatory.dispose();
      thermal.dispose();
      for (const volume of volumes) volume.dispose();
      thermal.group.removeFromParent();
      release(asset.scene, group);

      group.clear();
    },
  };
}
