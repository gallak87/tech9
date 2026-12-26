import { apronLayout, channelLightPosition } from './landmarks-harbor.js';
import { hydraulics } from './hydraulics.js';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finishNightweirMetal } from './materials.js';
import { createNacreOceanNormals } from '../../nacre/environment/ocean-normals.js';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';
import { createFallingWaterMaterial } from './falling-water.js';
import { createTurbineWater } from './turbine-water.js';
import { createNightweirBasinMaterial } from './basin-material.js';
export const floodgatePhase = (track, distance) =>
  T.MathUtils.clamp(distance / track.finishDistance, 0, 1);
// Intersect the reflected view ray with the real lamp row. A narrow glint
// follows each tile of moving water, brightening as the last district powers up.
function reflectHarbor(material, track, opening) {
  const quays = [-1, 1].map((side) => {
    const { start, end } = apronLayout(track, side);
    return new T.Vector4(start.x - side * 120, start.z, end.z, 0);
  });
  appendShaderPatch(material, '/dock-light', (shader) => {
    shader.uniforms.harborPhase = opening;
    shader.uniforms.harborLamp = {
      value: new T.Vector2(channelLightPosition.x, channelLightPosition.z),
    };
    shader.uniforms.pileRows = { value: quays };
    shader.fragmentShader =
      'uniform vec4 pileRows[2]; uniform vec2 harborLamp; uniform float harborPhase;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        if(waterPoint.y<1. && harborPhase>.8){
          vec2 ray=(waterPoint.xz-cameraPosition.xz)/max(18.,cameraPosition.y);
          vec2 disturbed=ray+slope*.8;
          vec2 image=waterPoint.xz+disturbed*47.;
          vec4 row=waterPoint.x<pileRows[0].x+207.?pileRows[0]:pileRows[1];
          float period=(row.z-row.y)/8.;
          float index=clamp(floor((image.y-row.y)/period),0.,7.);
          vec2 center=vec2(row.x,row.y+(index+.375)*period);
          vec2 gap=(image-center)/vec2(13.,25.);
          float bright=1./(1.+dot(gap,gap));
          float phase=smoothstep(.814+index*.004,.823+index*.004,harborPhase);
          float sparkle=smoothstep(-.08,.28,slope.y+fine.x*.22);
          vec2 beam=(waterPoint.xz+disturbed*101.-harborLamp)/vec2(25.,75.);
          float guide=1./(1.+dot(beam,beam));
          float light=phase*bright*bright*1.6+smoothstep(.823,.829,harborPhase)*guide*guide*2.3;
          totalEmissiveRadiance+=vec3(1.,.54,.22)*light*(.14+sparkle);
        }
      `,
      );
  });
}

export function createNightweirWater(track) {
  const kit = hydraulics(track);
  const { basins } = kit;
  const group = new T.Group();
  group.name = 'Nightweir / the floodgates';
  const geometries = new Set(),
    materials = new Set();
  const rippleTexture = createNacreOceanNormals();
  const flowClock = createAmbientClock();
  const clock = { value: 0 },
    opening = { value: 0 };
  const turbineWater = createTurbineWater(
    kit.turbineWater ?? [],
    clock,
    rippleTexture,
  );
  group.add(turbineWater.group);
  // Reuse Nacre's analytic wave field at a sheltered harbor amplitude. This is
  // presentation water; it never substitutes a wave mesh for the solid road.
  const basinPieces = [],
    slices = [];
  let offset = 0;
  for (const { start, end, y, left, right } of basins) {
    const width = right - left,
      length = end - start;
    const g = new T.PlaneGeometry(
      width,
      length,
      Math.ceil(width / 74),
      Math.max(2, Math.ceil(length / 74)),
    );
    g.rotateX(-Math.PI / 2);
    g.translate((left + right) / 2, y, (start + end) / 2);
    slices.push({ start, end, first: offset, count: g.index.count });
    offset += g.index.count;
    basinPieces.push(g);
  }
  const riverGeometry = mergeGeometries(basinPieces);
  basinPieces.forEach((g) => g.dispose());
  geometries.add(riverGeometry);
  const river = createNightweirBasinMaterial(clock, rippleTexture, {
    color: '#264c54',
  });
  reflectHarbor(river, track, opening);
  materials.add(river);
  const basin = new T.Mesh(riverGeometry, river);
  basin.name = 'Nightweir / falling river and lower basin';
  basin.userData.aoExclude = true;
  group.add(basin);
  const waterMaterial = createFallingWaterMaterial(
    clock,
    opening,
    rippleTexture,
  );
  // Broad beams from the dam galleries graze the turbulent water.
  // Keep the reflected lighting local to this descent.
  appendShaderPatch(waterMaterial, '/quay-galleries', (shader) => {
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      `
        #include <emissivemap_fragment>
        float run=vFlow.y/max(1.,vSize.y);
        float quay=smoothstep(48.,52.,vSize.x)*smoothstep(.77,.86,flood);
        float beam=pow(max(0.,1.-abs(vFlow.x/vSize.x-.5)*2.),2.);
        totalEmissiveRadiance+=quay*foam*(
          vec3(.14,.54,.74)*(.45+beam)+
          vec3(2.9,1.4,.54)*exp(-run*7.)*(1.-beam));
      `,
    );
  });
  materials.add(waterMaterial);
  const pos = [],
    uv = [],
    seeds = [],
    cross = [],
    releases = [],
    widths = [],
    heights = [],
    rights = [],
    indices = [];
  const foamCenters = [],
    impactFrames = [];
  for (const fall of kit.falls) {
    const top = new T.Vector3(...fall.top),
      right = new T.Vector3(...fall.right),
      outward = new T.Vector3(right.z, 0, -right.x),
      n = 32,
      columns = Math.max(4, Math.ceil(fall.width / 8)),
      offset = pos.length / 3;
    // Dams spill toward +Z. The default curtain normal points upstream and
    // bowed five metres into a wall only four metres behind the spill mouth.
    if (fall.kind === 'dam') outward.negate();
    for (let i = 0; i <= n; i++) {
      const fraction = (i / n) ** 2,
        down = fall.height * fraction,
        belly = Math.sin(fraction * Math.PI);
      for (let j = 0; j <= columns; j++) {
        const x = (j / columns) * fall.width,
          p = top.clone().addScaledVector(right, x - fall.width / 2),
          rope =
            Math.sin(x * 0.21 + fall.seed) * 0.7 +
            Math.sin(x * 0.49 + fall.seed * 3) * 0.3;
        p.y -= down;
        // Corrugated surface relief catches the borrowed city reflection. Its
        // entire envelope stays downstream, with fixed lip/impact attachments.
        p.addScaledVector(outward, belly * (5 + rope * 1.4));
        pos.push(...p.toArray());
        uv.push(x, down);
        seeds.push(fall.seed);
        cross.push(fall.kind === 'crossing' ? 1 : 0);
        releases.push((fall.distance ?? 0) / track.finishDistance);
        widths.push(fall.width);
        heights.push(fall.height);
        rights.push(...right.toArray());
        if (i < n && j < columns) {
          const k = offset + i * (columns + 1) + j;
          indices.push(
            k,
            k + columns + 1,
            k + 1,
            k + 1,
            k + columns + 1,
            k + columns + 2,
          );
        }
      }
    }
    impactFrames.push({
      p: top.clone().add(new T.Vector3(0, -fall.height + 1.3, 0)),
      // Local +V follows the discharge, including the downstream dam face.
      right: fall.kind === 'dam' ? right.clone().negate() : right,
      width: fall.width,
      seed: fall.seed,
    });
    for (let x = -fall.width / 2 + 8; x < fall.width / 2; x += 32)
      foamCenters.push(
        top
          .clone()
          .addScaledVector(right, x)
          .add(new T.Vector3(0, -fall.height, 0)),
      );
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('sourcePhase', new T.Float32BufferAttribute(seeds, 1));
  g.setAttribute('crossed', new T.Float32BufferAttribute(cross, 1));
  g.setAttribute('releaseAt', new T.Float32BufferAttribute(releases, 1));
  g.setAttribute('sheetWidth', new T.Float32BufferAttribute(widths, 1));
  g.setAttribute('sheetHeight', new T.Float32BufferAttribute(heights, 1));
  g.setAttribute('flowRight', new T.Float32BufferAttribute(rights, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  geometries.add(g);
  const sheets = new T.Mesh(g, waterMaterial);
  sheets.name = 'Nightweir / actual falling curtains';
  sheets.userData.aoExclude = true;
  sheets.renderOrder = 3;
  group.add(sheets);
  const sprayPositions = [],
    spraySeeds = [];
  for (const [n, p] of foamCenters.entries())
    for (let i = 0; i < 38; i++) {
      sprayPositions.push(
        p.x + Math.sin(i * 17 + n) * 23,
        p.y + Math.cos(i * 13) * 4,
        p.z + Math.cos(i * 11 + n) * 14,
      );
      spraySeeds.push(i * 0.618 + n, 6 + (i % 5) * 2);
    }
  const sg = new T.BufferGeometry();
  sg.setAttribute('position', new T.Float32BufferAttribute(sprayPositions, 3));
  sg.setAttribute('seedSize', new T.Float32BufferAttribute(spraySeeds, 2));
  geometries.add(sg);
  const sprayMaterial = new T.ShaderMaterial({
    name: 'Nightweir / foot-of-fall mist',
    transparent: true,
    depthWrite: false,
    uniforms: { waterTime: clock },
    vertexShader: `uniform float waterTime;attribute vec2 seedSize;varying float fade;void main(){float phase=fract(waterTime*.19+seedSize.x);vec3 p=position+vec3(sin(seedSize.x*7.)*phase*9.,phase*28.,cos(seedSize.x*11.)*phase*9.);vec4 v=modelViewMatrix*vec4(p,1.);gl_PointSize=min(100.,seedSize.y*500./max(8.,-v.z));fade=sin(phase*3.14159)*.11;gl_Position=projectionMatrix*v;}`,
    fragmentShader: replaceShader(
      `varying float fade;void main(){float a=(1.-smoothstep(.1,.5,length(gl_PointCoord-.5)))*fade;gl_FragColor=vec4(.65,.78,.81,a);#include <tonemapping_fragment>\n#include <colorspace_fragment>}`,
      'a);#include',
      'a);\n#include',
    ),
  });
  materials.add(sprayMaterial);
  const spray = new T.Points(sg, sprayMaterial);
  spray.name = 'Nightweir / waterfall spray';
  spray.userData.aoExclude = true;
  group.add(spray);

  // Plumes, tower wakes and the hydraulic jump in each tailrace all
  // meet the level of their own basin. Keep the centres in world space
  // so that a bank or inversion never carries the foam off the water.
  for (const site of kit.frames) {
    if (site.kind !== 'power' && site.kind !== 'rise' && site.kind !== 'spill')
      continue;
    const p = new T.Vector3().setFromMatrixPosition(site.matrix);
    p.y = kit.bed(p.z) + 1.2;
    const right = new T.Vector3(1, 0, 0).transformDirection(site.matrix);
    const rising = site.kind === 'rise';
    const radius = rising ? 42 : site.kind === 'power' ? 64 : 35;
    impactFrames.push({
      p,
      right,
      radius,
      shape: rising ? 1 : 2,
      width: radius * 2,
      seed: site.s,
    });
  }
  for (const system of kit.turbineWater) {
    const p = new T.Vector3(...system.runoff.points.at(-1));
    p.y = kit.bed(p.z) + 1.5;
    impactFrames.push({
      p,
      right: new T.Vector3(...system.basin.along).negate(),
      width: 38,
      seed: system.distance,
    });
  }
  const impactGeometry = new T.PlaneGeometry(1, 1);
  impactGeometry.rotateX(-Math.PI / 2);
  const footprints = impactFrames.flatMap((f) => [
    f.shape ?? 0,
    f.radius ?? f.width / 2,
    f.seed,
  ]);
  impactGeometry.setAttribute(
    'footprint',
    new T.InstancedBufferAttribute(new Float32Array(footprints), 3),
  );
  geometries.add(impactGeometry);
  const impactMaterial = new T.ShaderMaterial({
    name: 'Nightweir / aerated plunge pools',
    transparent: true,
    depthWrite: false,
    uniforms: { waterTime: clock, eddies: { value: rippleTexture } },
    vertexShader: `
      attribute vec3 footprint;
      varying vec3 pool;
      varying vec2 poolUV;
      varying vec2 flow;
      void main(){
        pool=footprint;
        poolUV=uv;
        vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);
        flow=(w-(modelMatrix*instanceMatrix)[3]).xz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `
      uniform float waterTime;
      uniform sampler2D eddies;
      varying vec3 pool;
      varying vec2 poolUV;
      varying vec2 flow;
      void main(){

        vec2 q=poolUV*2.-1.;
        bool jet=pool.x<.5;
        float radius=pool.y;
        vec2 local=q*vec2(radius+92.,jet?122.:radius+92.);
        vec2 box=abs(local)-vec2(radius,radius*.8);
        float dist=jet?length(vec2(max(0.,abs(local.x)-radius*.65),local.y)):
          pool.x<1.5?length(local)-radius:length(max(box,0.))+min(0.,max(box.x,box.y));
        // Spilling water projects away from the lip. The basin current
        // splits around fixed caissons and trails toward the harbor (+Z).
        vec2 stream=jet?local:flow;
        vec2 p=stream+vec2(37.,19.)*mod(pool.z,83.);
        vec2 coarse=texture2D(eddies,p*.008-vec2(.006,.041)*waterTime).rg*2.-1.;
        vec2 streak=texture2D(eddies,p*vec2(.031,.013)+coarse*.16-vec2(0.,.087)*waterTime).rg*2.-1.;
        float grain=texture2D(eddies,p*.086+streak*.16-vec2(.028,.16)*waterTime).x;
        float rough=coarse.x*14.+streak.y*7.;
        float fade=1.-smoothstep(.72,1.,max(abs(q.x),abs(q.y)));
        float reach=max(0.,stream.y);
        float across=abs(stream.x+rough);
        float churn=1.-smoothstep(2.,jet?40.:17.,dist+rough);
        float plume=(1.-smoothstep(.5,1.2,across/(radius+18.+reach*.39)))*
          smoothstep(-20.,9.,stream.y)*(1.-smoothstep(20.,120.,reach+rough));
        float wake=1.-smoothstep(1.,29.,abs(across-(radius+6.-reach*.24)));
        wake*=smoothstep(0.,radius,reach)*(1.-smoothstep(0.,93.,reach-radius));
        float froth=smoothstep(.18,.92,grain+.46*streak.x+.33*coarse.y);
        float turbulence=jet?max(churn,plume):max(.54*churn,.73*wake);
        float foam=clamp(turbulence*(froth*1.35+.2),0.,1.);
        vec3 tint=mix(jet?vec3(.03,.26,.29):vec3(.02,.10,.12),vec3(.74,.94,1.),foam);
        float alpha=fade*min(.96,turbulence*.54+foam*.88);
        gl_FragColor=vec4(tint,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  materials.add(impactMaterial);
  const impacts = new T.InstancedMesh(
      impactGeometry,
      impactMaterial,
      impactFrames.length,
    ),
    im = new T.Matrix4();
  impacts.name = 'Nightweir / source-fed plunge foam';
  impacts.userData.aoExclude = true;
  impacts.renderOrder = 2;
  impactFrames.forEach((f, i) => {
    const q = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(0, 1, 0),
      -Math.atan2(f.right.z, f.right.x),
    );
    im.compose(
      f.p,
      q,
      new T.Vector3(f.width + 184, 1, f.shape ? f.width + 184 : 244),
    );
    impacts.setMatrixAt(i, im);
  });
  group.add(impacts);
  // Gate leaves visibly lift over their fixed feeder openings. They are outside
  // the driving envelope; source flow grows without concealing landing decks.
  const gateMaterial = new T.MeshStandardMaterial({
    name: 'Nightweir / lifting floodgate leaves',
    color: '#674530',
    roughness: 0.46,
    metalness: 0.68,
  });
  materials.add(gateMaterial);
  finishNightweirMetal(gateMaterial);
  const panelParts = [new T.BoxGeometry(53, 17, 1.4)];
  for (const x of [-24, -12, 0, 12, 24])
    panelParts.push(new T.BoxGeometry(0.8, 17, 1.3).translate(x, 0, -1.2));
  for (const y of [-6.6, 6.6])
    panelParts.push(new T.BoxGeometry(53, 0.8, 1.8).translate(0, y, -1.4));
  const gateGeometry = mergeGeometries(panelParts);
  panelParts.forEach((g) => g.dispose());
  geometries.add(gateGeometry);
  const colors = [];
  for (let i = 0; i < gateGeometry.attributes.position.count; i++) {
    const z = gateGeometry.attributes.position.getZ(i);
    colors.push(...(z < -0.8 ? [0.48, 0.59, 0.61] : [1, 1, 1]));
  }
  gateGeometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  gateMaterial.vertexColors = true;
  const portalSources = (
    kit.gates ?? track.curtains.map((_, sourceIndex) => ({ sourceIndex }))
  ).map(({ sourceIndex }) => track.curtains[sourceIndex]);
  const gates = new T.InstancedMesh(
    gateGeometry,
    gateMaterial,
    portalSources.length,
  );
  gates.name = 'Nightweir / rising sluice leaves';
  group.add(gates);
  const m = new T.Matrix4();
  const hoistGeometry = new T.BoxGeometry(1, 1, 1),
    hoistMaterial = new T.MeshStandardMaterial({
      name: 'Nightweir / sluice hoist iron',
      color: '#263c43',
      roughness: 0.43,
      metalness: 0.6,
    });
  geometries.add(hoistGeometry);
  materials.add(hoistMaterial);
  finishNightweirMetal(hoistMaterial);
  const hoists = new T.InstancedMesh(
      hoistGeometry,
      hoistMaterial,
      portalSources.length * 2,
    ),
    weights = new T.InstancedMesh(
      hoistGeometry,
      hoistMaterial,
      portalSources.length * 2,
    );
  hoists.name = 'Nightweir / gate lifting stems';
  weights.name = 'Nightweir / descending counterweights';
  group.add(hoists, weights);

  for (const material of [sprayMaterial, impactMaterial]) {
    material.fog = true;
    Object.assign(material.uniforms, T.UniformsUtils.clone(T.UniformsLib.fog));
    material.vertexShader =
      '#include <fog_pars_vertex>\n' + material.vertexShader;
    material.vertexShader = replaceShader(
      material.vertexShader,
      /}\s*$/,
      '\nvec4 mvPosition=modelViewMatrix*vec4(position,1.);\n#include <fog_vertex>\n}',
    );
    if (material === impactMaterial)
      material.vertexShader = replaceShader(
        material.vertexShader,
        'vec4 mvPosition=modelViewMatrix*vec4(position,1.);',
        'vec4 mvPosition=viewMatrix*w;',
      );
    material.fragmentShader =
      '#include <fog_pars_fragment>\n' +
      replaceShader(
        material.fragmentShader,
        '#include <colorspace_fragment>',
        '#include <colorspace_fragment>\n#include <fog_fragment>\n',
      );
  }
  let last = -1,
    disposed = false;
  return {
    group,
    setReflection(texture) {
      turbineWater.setReflection(texture);
      waterMaterial.envMap = texture;
      waterMaterial.needsUpdate = true;
      river.envMap = texture;
      river.envMapIntensity = 1.0;
      river.needsUpdate = true;
    },
    update(frame = {}) {
      if (disposed) return;
      const { state = { distance: 0 }, settings = {} } = frame;
      if (frame.camera) {
        const z = frame.camera.position.z;
        const a = slices.find((s) => s.end >= z - 4400);
        const b = slices.findLast((s) => s.start <= z + 4400);
        riverGeometry.setDrawRange(
          a?.first ?? 0,
          a && b ? b.first + b.count - a.first : 0,
        );
      }
      // Water runs while waiting for green, then carries that phase into the
      // simulation. Pressure gates still follow the driver's actual position.
      const flowTime = flowClock(frame);
      clock.value = settings.reducedMotion ? 0 : flowTime;
      group.userData.flowTime = clock.value;
      turbineWater.update();
      const phase =
        group.userData.phaseOverride ?? floodgatePhase(track, state.distance);
      opening.value = phase;
      group.userData.phase = phase;
      group.userData.wetness = 0;
      if (last !== phase) {
        portalSources.forEach((c, i) => {
          const open =
            group.userData.phaseOverride ??
            T.MathUtils.smoothstep(state.distance, c.s - 300, c.s - 80);
          const f = track.sample(c.s),
            p = f.position.clone().add(new T.Vector3(0, 44 + 26 * open, 0)),
            right = f.right.clone().setY(0).normalize(),
            forward = new T.Vector3().crossVectors(
              right,
              new T.Vector3(0, 1, 0),
            );
          const q = new T.Quaternion().setFromRotationMatrix(
            new T.Matrix4().makeBasis(right, new T.Vector3(0, 1, 0), forward),
          );
          p.addScaledVector(forward, -12);
          m.compose(p, q, new T.Vector3(1, 1, 1));
          gates.setMatrixAt(i, m);
          for (const [j, side] of [-1, 1].entries()) {
            const root = f.position
              .clone()
              .addScaledVector(right, side * 30)
              .addScaledVector(forward, -12);
            m.compose(
              root.clone().add(new T.Vector3(0, 74, 0)),
              q,
              new T.Vector3(1.8, 70, 2.6),
            );
            hoists.setMatrixAt(i * 2 + j, m);
            m.compose(
              root.clone().add(new T.Vector3(0, 91 - 26 * open, 0)),
              q,
              new T.Vector3(5, 9, 5),
            );
            weights.setMatrixAt(i * 2 + j, m);
          }
        });
        for (const mesh of [gates, hoists, weights]) {
          mesh.instanceMatrix.needsUpdate = true;
          mesh.computeBoundingSphere();
        }
        last = phase;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const mesh of [gates, hoists, weights, impacts]) mesh.dispose();
      turbineWater.dispose();
      rippleTexture.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      group.clear();
    },
  };
}
