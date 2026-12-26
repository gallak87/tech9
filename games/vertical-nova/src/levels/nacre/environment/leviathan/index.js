import { replaceShader } from '../../../../renderer/shader-patch.js';
import { assetURL } from '../../../../assets/url.js';
import * as T from 'three';
import { loadLevelModel } from '../../../../assets/level-model.js';
import {
  NACRE_LEVIATHAN,
  createLeviathanClock,
  createLeviathanPath,
  createLeviathanReturnPath,
} from './path.js';

import { createLeviathanSpray, LEVIATHAN_SPRAY_COUNT } from './spray.js';

const ASSET_URL = assetURL(
  'assets/levels/nacre/leviathan/nacre-leviathan-v2.glb.gz',
);
const POINT_COUNT = LEVIATHAN_SPRAY_COUNT;
const BODY_STATIONS = Math.ceil(NACRE_LEVIATHAN.length) + 6;

// Use the very same undeformed coordinates as the swimming pose. Moving
// highlights follow the camera, while pigment stays on each plate and flank.
function wetLeviathan(geometry, material, rest) {
  if (material.name === 'Cyan living photophores') {
    material.emissiveIntensity *= 2.4;
    return;
  }
  const shield = material.name === 'Nacre / overlapping dorsal shields';
  if (!shield && material.name !== 'Living deep teal / wet hide') return;
  geometry.setAttribute('restCoord', new T.BufferAttribute(rest, 3));
  material.roughness = shield ? 0.28 : 0.32;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec3 restCoord; varying vec3 vHide;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vHide=restCoord;',
      );
    shader.fragmentShader =
      'varying vec3 vHide;\n' +
      replaceShader(
        shader.fragmentShader,
        '#include <opaque_fragment>',
        `
      float eddy=sin(vHide.x*.47+sin(vHide.z*.83))*.61 + sin(vHide.y*1.64+vHide.x*.7)*.33;
      float rim=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
      float grain=1.-smoothstep(.7,2.8,length(fwidth(vHide)));
      outgoingLight *= 1. + .16*eddy*grain;
      ${
        shield
          ? `
      outgoingLight+=mix(vec3(.063,.09,.11),vec3(.27,.34,.36),rim*rim);
      `
          : `
      float seam=1.-smoothstep(.06,.39,abs(vHide.y+.19*eddy));
      float flank=smoothstep(3.,9.,abs(vHide.z));
      outgoingLight+=vec3(.016,.38,.49)*flank*seam;
      outgoingLight+=vec3(.016,.119,.16)*rim*rim;
      `
      }
      #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () =>
    shield ? 'nacre-dorsal-v1' : 'nacre-flank-v1';
}

function waterEffects(path) {
  const group = new T.Group();
  group.name = 'Leviathan / entry and dive foam';
  const rings = path.contacts.map((contact) => {
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      fog: true,
      uniforms: {
        ...T.UniformsUtils.clone(T.UniformsLib.fog),
        age: { value: -1 },
        wakeSide: { value: contact.side },
      },
      vertexShader: `
        varying vec2 waterUv;
        #include <fog_pars_vertex>
        void main(){
          waterUv=uv;
          vec4 mvPosition=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float age; uniform float wakeSide; varying vec2 waterUv;
        #include <fog_pars_fragment>
        float foamHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float foamNoise(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(foamHash(i),foamHash(i+vec2(1.,0.)),f.x),
            mix(foamHash(i+vec2(0.,1.)),foamHash(i+1.),f.x),f.y);
        }
        void main(){
          vec2 uv=(waterUv-.5)*2.;
          float r=length(uv);
          float t=max(age,0.);
          float fade=smoothstep(0.,.15,t)*(1.-smoothstep(2.5,4.7,t));
          vec2 drift=uv*8.-vec2(t*.26,t*.57);
          float broad=foamNoise(drift), grain=foamNoise(drift*3.1+vec2(2.7,-1.8));
          float offset=r+(broad-.5)*.15+(grain-.5)*.05;
          float front=(offset-(.26+t*.10))/.095;
          float rim=exp(-front*front);
          float core=(offset-.26)/.26;
          float churn=exp(-core*core);
          float wake=uv.y*wakeSide;
          float flank=(abs(uv.x)-.14-.38*wake+.16*(grain-.5))/.15;
          float wash=exp(-flank*flank)*smoothstep(-.1,.35,wake)*(1.-smoothstep(.16,.74,wake-t*.21));
          float islands=smoothstep(.21,.78,broad*.58+grain*.42);
          float ragged=.38+.62*smoothstep(.18,.70,grain);
          float aeration=min(.95,(rim*.77+churn*.86*islands+wash*.7)*ragged);
          vec3 color=mix(vec3(.11,.37,.46),vec3(.84,.95,1.),islands*.57+rim*.43);
          gl_FragColor=vec4(color,aeration*fade*(1.-smoothstep(.83,1.,r)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    const mesh = new T.Mesh(
      new T.PlaneGeometry(82, 82).rotateX(-Math.PI / 2),
      material,
    );
    mesh.position.copy(contact.position);
    mesh.rotation.y = Math.atan2(-path.cross.x, -path.cross.z);
    mesh.name =
      contact.side < 0
        ? 'Leviathan / eruption foam'
        : 'Leviathan / return foam';
    mesh.renderOrder = 4;
    mesh.userData.aoExclude = true;
    group.add(mesh);
    return mesh;
  });
  const { positions, velocity, births, sizes, lives, kinds, strengths } =
    createLeviathanSpray(path);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setAttribute('velocity', new T.BufferAttribute(velocity, 3));
  geometry.setAttribute('birth', new T.BufferAttribute(births, 1));
  geometry.setAttribute('size', new T.BufferAttribute(sizes, 1));
  geometry.setAttribute('life', new T.BufferAttribute(lives, 1));
  geometry.setAttribute('kind', new T.BufferAttribute(kinds, 1));
  geometry.setAttribute('strength', new T.BufferAttribute(strengths, 1));
  const material = new T.ShaderMaterial({
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      age: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    fog: true,
    vertexShader: `
      attribute vec3 velocity; attribute float birth; attribute float size; attribute float life; attribute float kind; attribute float strength;
      uniform float age; varying float alpha; varying float trail;
      varying vec2 flowDirection; varying float spraySeed; varying float particleAge;
      #include <fog_pars_vertex>
      void main(){
        float t=age-birth;
        // Water takes the fin's momentum, then slows as the sheet breaks.
        // The contact plume remains ballistic. See sampleLeviathanSpray.
        particleAge=max(t,0.);
        float drag=1./(1.+.83*kind*particleAge);
        vec3 p=position+velocity*particleAge*drag;
        p.y-=15.*particleAge*particleAge;
        vec4 mvPosition=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mvPosition;
        vec3 falling=velocity*drag*drag-vec3(0.,30.*particleAge,0.);
        // Individual rivulets hang under gravity as the sheet travels
        // forward. Keep their long axis separate from the plume's arc.
        vec3 runoff=vec3(falling.x*.17,-24.-16.*particleAge,falling.z*.17);
        falling=mix(falling,runoff,kind);
        vec4 direction=projectionMatrix*modelViewMatrix*vec4(falling,0.);
        vec2 projected=direction.xy*gl_Position.w-gl_Position.xy*direction.w;
        flowDirection=length(projected)>.0001?normalize(projected):vec2(0.,-1.);
        spraySeed=fract(sin(dot(position.xz,vec2(.052,.173))+birth*.91)*43758.5453);
        trail=kind;
        float stretch=mix(1.,(1.15+min(particleAge*.18,.35))*(.8+.35*spraySeed),trail);
        gl_PointSize=clamp(1800.*size/max(1.,-mvPosition.z)*stretch,1.5,mix(42.,62.,trail));
        alpha=smoothstep(0.,.06,t)*(1.-smoothstep(life*.64,life,t))*step(.02,p.y)*strength*(1.-.55*smoothstep(.3,2.1,t)*kind);
        if(alpha<.006) gl_Position=vec4(2.,2.,2.,1.);
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying float alpha; varying float trail;
      varying vec2 flowDirection; varying float spraySeed; varying float particleAge;
      #include <fog_pars_fragment>
      float sprayHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float sprayNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(sprayHash(i),sprayHash(i+vec2(1.,0.)),f.x),
          mix(sprayHash(i+vec2(0.,1.)),sprayHash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 uv=(gl_PointCoord-.5)*2.;
        vec2 direction=normalize(vec2(flowDirection.x,-flowDirection.y));
        vec2 q=vec2(dot(uv,vec2(-direction.y,direction.x)),dot(uv,direction));
        float r=length(q*vec2(1.,1.12));
        float grain=sprayNoise(q*mix(vec2(3.1),vec2(12.,2.7),trail)+spraySeed*19.7-vec2(0.,particleAge*.18));
        float grainFade=1.-smoothstep(.13,.35,length(fwidth(q)));
        grain=mix(.5,grain,grainFade);
        // Narrow wind-sheared spray opens along the ballistic velocity.
        // Coarser droplets retain an irregular bright core at distance.
        float eddy=(grain-.52)*.63;
        float plume=abs(q.x+eddy*.51+q.y*(spraySeed-.5)*.44);
        float fan=smoothstep(-.82,.74,q.y);
        float tuft=1.-smoothstep(.04,.12+.51*fan,plume);
        float cloud=tuft*(1.-smoothstep(.32,1.,r))*smoothstep(.18,.71,grain);
        cloud+=.14*exp(-r*r*3.5)*grain;
        float breakup=smoothstep(.22,1.7,particleAge);
        float taper=mix(.048,.018,breakup)*(.45+.55*grain);
        float wander=sin(q.y*3.+spraySeed*6.283)*(.017+.019*breakup);
        vec2 filaments=vec2((q.x-wander)/taper,(q.x+.05+.13*spraySeed+wander)/.021);
        float streak=dot(exp(-filaments*filaments),vec2(1.,.37));
        float veil=exp(-q.x*q.x*25.)*grain*(.23-.16*breakup);
        float stream=veil+streak*(.22+.61*grain)*(.5+.5*spraySeed);
        stream*=(1.-smoothstep(.2,.99,abs(q.y)))*(.48+.52*smoothstep(.2,.54,grain));
        // A fresh stream starts at the fin. Reveal the upper half only
        // after the drop has cleared it, keeping streaks off the back.
        stream*=smoothstep(-.13,.22,q.y+1.2*smoothstep(.04,.52,particleAge));
        float coverage=mix(cloud*.76,stream,trail);
        float a=coverage*alpha;
        if(a<.006) discard;
        gl_FragColor=vec4(mix(vec3(.51,.78,.87),vec3(1.09,1.25,1.31),grain),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const spray = new T.Points(geometry, material);
  spray.name = 'Leviathan / pooled breach spray';
  spray.frustumCulled = false;
  spray.renderOrder = 5;
  spray.userData.aoExclude = true;
  group.add(spray);
  return {
    group,
    update(age, active, reducedMotion, quality) {
      group.visible = active && !reducedMotion;
      material.uniforms.age.value = age;
      geometry.setDrawRange(
        0,
        quality === 'low' ? POINT_COUNT / 2 : POINT_COUNT,
      );
      rings.forEach((ring, index) => {
        const localAge = age - path.contacts[index].age;
        ring.material.uniforms.age.value = localAge;
        ring.visible = localAge >= 0 && localAge <= 4.7;
      });
    },
  };
}

/** One original Blender-authored animal; animation is scenery only. */
export function createNacreLeviathan(track, { loadAsset } = {}) {
  const group = new T.Group();
  group.name = 'Nacre / one enormous swimming leviathan';
  group.visible = false;
  const body = new T.Group();
  body.name = 'Leviathan / single continuously deforming body';
  body.visible = false;
  const path = createLeviathanPath(track);
  const encounters = [path, createLeviathanReturnPath(track)].map((route) => ({
    path: route,
    clock: createLeviathanClock(track, route),
  }));
  let encounter = encounters[0];
  function currentEncounter() {
    encounter =
      encounters.findLast((item) => item.clock.getState().active) ?? encounter;
    return encounter;
  }
  const effects = waterEffects(path);
  const entry = path.contacts[0];
  // Seven points follow the posed spine. One more holds the burst of
  // water in focus until the tail clears it. Reuse these in the lens pass.
  const spine = Array.from({ length: 7 }, () => new T.Vector3());
  const breaking = [...spine, entry.position.clone().setY(30)];
  const breach = new T.Vector4(entry.position.x, entry.position.z, 0, 0);
  group.add(body, effects.group);
  const meshes = [];
  const stations = new Float32Array(BODY_STATIONS * 12);
  const sample = {};
  const headSample = {};
  let disposed = false;
  let loading = false;
  let loaded = false;
  let error = null;
  let quality = 'high';
  let reducedMotion = false;
  let overview = false;
  let lastPose = null;
  let lastPath = null;
  let currentTime = 0;
  const metrics = {
    meshCount: 8,
    triangleCount: 36242,
    primitiveCount: 1,
    animalCount: 1,
    modelTriangles: 36238,
    bodyLength: NACRE_LEVIATHAN.length,
    sprayPointsHigh: POINT_COUNT,
    sprayPointsLow: POINT_COUNT / 2,
    textures: 0,
    additionalRenderPasses: 0,
    assetBytes: 920024,
  };
  function disposeGroup(target) {
    const geometries = new Set();
    const materials = new Set();
    target.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      for (const material of [object.material].flat().filter(Boolean))
        materials.add(material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    target.clear();
  }
  function accept(gltf) {
    if (disposed) {
      disposeGroup(gltf.scene);
      return;
    }
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((object) => {
      if (!object.isMesh) return;
      // Bake the export's Blender-to-GLTF transform once. Its dense rest rings
      // remain editable in the .blend; production positions follow arc length.
      const geometry = object.geometry;
      geometry.applyMatrix4(object.matrixWorld);
      const position = geometry.getAttribute('position');
      const normal = geometry.getAttribute('normal');
      const material = object.material;
      const mesh = new T.Mesh(geometry, material);
      mesh.name = 'Leviathan / ' + object.name;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.userData.aoExclude = true;
      material.side = T.DoubleSide;
      const rest = new Float32Array(position.array);
      wetLeviathan(geometry, material, rest);
      meshes.push({
        mesh,
        position,
        normal,
        rest,
        restNormal: new Float32Array(normal.array),
      });
      position.setUsage(T.DynamicDrawUsage);
      normal.setUsage(T.DynamicDrawUsage);
      body.add(mesh);
    });
    metrics.modelTriangles = meshes.reduce(
      (sum, item) =>
        sum + (item.mesh.geometry.index?.count ?? item.position.count) / 3,
      0,
    );
    metrics.triangleCount = metrics.modelTriangles + 4;
    metrics.meshCount = meshes.length + 3;
    loaded = true;
    loading = false;
    lastPose = null;
  }
  let ready = Promise.resolve(false);
  // Plain-Node environment construction is used by source tests. Only browsers
  // fetch assets unless an explicit loader is provided by an asset-level check.
  if (
    loadAsset ||
    (typeof document !== 'undefined' && typeof location !== 'undefined')
  ) {
    loading = true;
    const loader = loadAsset ?? (() => loadLevelModel(ASSET_URL));
    ready = Promise.resolve()
      .then(() => loader(ASSET_URL))
      .then((gltf) => {
        accept(gltf);
        return !disposed;
      })
      .catch((reason) => {
        loading = false;
        error = reason instanceof Error ? reason.message : String(reason);
        return false;
      });
  }
  function pose(age, path) {
    const headArc = path.headArc(age);
    for (let i = 0; i < BODY_STATIONS; i++) {
      const f = path.sample(headArc - i, sample);
      if (i % 46 === 0) spine[i / 46].copy(f.position);
      const offset = i * 12;
      stations.set(f.position.toArray(), offset);
      stations.set(f.back.toArray(), offset + 3);
      stations.set(f.up.toArray(), offset + 6);
      stations.set(f.side.toArray(), offset + 9);
    }
    for (const { position, normal, rest, restNormal } of meshes) {
      for (let i = 0; i < position.count; i++) {
        const v = i * 3;
        const x = T.MathUtils.clamp(rest[v], 0, BODY_STATIONS - 1.001);
        const a = Math.floor(x) * 12;
        const b = a + 12;
        const fraction = x - Math.floor(x);
        for (let axis = 0; axis < 3; axis++) {
          const p = T.MathUtils.lerp(
            stations[a + axis],
            stations[b + axis],
            fraction,
          );
          const bx = T.MathUtils.lerp(
            stations[a + axis + 3],
            stations[b + axis + 3],
            fraction,
          );
          const by = T.MathUtils.lerp(
            stations[a + axis + 6],
            stations[b + axis + 6],
            fraction,
          );
          const bz = T.MathUtils.lerp(
            stations[a + axis + 9],
            stations[b + axis + 9],
            fraction,
          );
          position.array[v + axis] = p + by * rest[v + 1] + bz * rest[v + 2];
          normal.array[v + axis] =
            bx * restNormal[v] +
            by * restNormal[v + 1] +
            bz * restNormal[v + 2];
        }
      }
      position.needsUpdate = true;
      normal.needsUpdate = true;
    }
  }
  return {
    group,
    ready,
    metrics,
    breach,
    focusPoints() {
      if (!group.visible || !body.visible || reducedMotion) return;
      return breach.w > 0 && breach.w < entry.age + 2.1 ? breaking : spine;
    },
    updateVehicle(vehicle) {
      if (!disposed)
        encounters.forEach((item) => item.clock.updateVehicle(vehicle));
    },
    update(time, settings = {}) {
      if (disposed) return;
      currentTime = time;
      quality = settings.quality ?? quality;
      reducedMotion = settings.reducedMotion ?? reducedMotion;
      overview = settings.overview ?? overview;
      const { clock, path: activePath } = currentEncounter();
      const state = clock.getState();
      const shown =
        state.active &&
        !overview &&
        (state.mode === 'racing' || state.mode === 'paused');
      group.visible = shown;
      body.visible = loaded;
      // Reduced motion uses the same animal at a calm submerged rest pose.
      const age = reducedMotion ? 0 : state.age;
      const relative = age - entry.age;
      const rising = shown && activePath === path && !reducedMotion;
      // Lift the sea first. The white collar widens as the crown comes
      // through and settles as the trailing fins clear the surface.
      breach.z = rising
        ? 62 *
          T.MathUtils.smoothstep(relative, -entry.age, -0.22) *
          (1 - T.MathUtils.smoothstep(relative, -0.18, 0.46))
        : 0;
      breach.w = rising ? age : 0;
      effects.update(age, shown && activePath === path, reducedMotion, quality);
      if (shown && loaded && (lastPose !== age || lastPath !== activePath)) {
        pose(age, activePath);
        lastPose = age;
        lastPath = activePath;
      }
    },
    getPresentation() {
      const { clock, path: activePath } = currentEncounter();
      const state = clock.getState();
      const head = activePath.sample(
        activePath.headArc(reducedMotion ? 0 : state.age),
        headSample,
      );
      const phase = !state.active
        ? 'idle'
        : reducedMotion
          ? 'quiet-submerged'
          : activePath.encounter === 'trench-return'
            ? 'return-swim'
            : head.cross < -NACRE_LEVIATHAN.waterCross
              ? 'swimming'
              : head.cross < 0
                ? 'breaching'
                : head.cross < NACRE_LEVIATHAN.waterCross
                  ? 'crossing'
                  : 'diving';
      return {
        ready: loaded,
        loading,
        error,
        phase,
        encounter: activePath.encounter,
        age: state.age,
        active: state.active,
        visible: group.visible && body.visible,
        animalCount: 1,
        eventCount: encounters.reduce(
          (sum, item) => sum + item.clock.getState().eventCount,
          0,
        ),
        lap: state.consumedLap,
        triggerDistance: state.triggerDistance,
        time: currentTime,
        anchorDistance: activePath.anchorDistance,
        heroDistance: activePath.heroDistance,
        heroAge: activePath.heroAge,
        headPosition: head.position.toArray(),
        reducedMotion,
        quality,
        overview,
        waterContacts: activePath.contacts.map((contact) =>
          contact.position.toArray(),
        ),
        duration: activePath.duration,
        crownAge: activePath.crownAge,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      loading = false;
      loaded = false;
      encounters.forEach((item) => item.clock.clear());
      group.removeFromParent();
      disposeGroup(group);
      meshes.length = 0;
    },
  };
}
