import * as T from 'three';
import { assetURL } from '../../../assets/url.js';
import { RING_CENTER } from '../environment/constants.js';
import { leaseUmbraSurfaceNoise } from '../environment/surface-noise.js';

import { secondaryImage } from './secondary.js';
import { createAmbientClock } from '../../../presentation/ambient-clock.js';

const vertex = `varying vec3 vDirection; varying vec3 vEye;
void main(){
  vDirection=position;
  // Undo rotation and uniform scale, including the distant Workshop sky.
  vEye=transpose(mat3(modelMatrix))*(cameraPosition-modelMatrix[3].xyz)
    /dot(modelMatrix[0].xyz,modelMatrix[0].xyz);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

// The direct disk and its gravitationally bent image share a clock and a
// filtered volume. Sampling on a circle keeps the streams seamless in azimuth.
const plasma = `varying vec3 vDirection; varying vec3 vEye;
uniform float time;
uniform highp sampler3D plasmaNoise;
vec3 incandescent(vec2 azimuth,float depth){
  float angle=time*.064/(1.+depth*1.8)+depth*1.6;
  vec2 orbit=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*azimuth;
  float cloud=texture(plasmaNoise,vec3(.086*orbit,.17*depth)).r-.5;
  float stream=depth+cloud*.054;
  float folds=texture(plasmaNoise,vec3(.21*orbit,.51*stream)).r-.5;
  float veins=texture(plasmaNoise,vec3(.39*orbit,1.55*stream+.03*folds)).r-.5;
  float flux=max(.12,1.+cloud+folds*1.45+veins*1.65);
  float core=exp(-abs(stream-.118)*18.);
  vec3 gas=vec3(.94,.166,.03)*exp(-3.6*max(0.,stream-.14));
  // A narrow hot inner lane keeps bloom out of the shadow of the hole.
  return gas*flux+vec3(2.64,1.44,.66)*core*flux;
}`;

const diskFragment = `${plasma}
uniform float outerRadius,innerRadius,radiance;
void main(){
  float r=length(vDirection.xy);
  float depth=(r-innerRadius)/(outerRadius-innerRadius);
  vec2 orbit=vDirection.xy/max(r,.001);
  // Only the near side crosses the silhouette. The far side reappears
  // above the horizon in the lensed image.
  float facing=dot(orbit,normalize(vEye.xy));
  float opacity=smoothstep(0.,.064,depth)*(1.-smoothstep(.55,1.,depth));
  opacity*=smoothstep(-.52,.18,facing);
  vec3 gas=incandescent(orbit,depth)*radiance*(1.+.44*orbit.x);
  gl_FragColor=vec4(gas,opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const lensFragment = `${plasma}
uniform vec3 pole;
uniform float horizon;
void main(){
  // Impact parameter in horizon radii. A mesh ring projects as an ellipse
  // from oblique views, whereas these rays always graze the opaque sphere.
  vec3 ray=normalize(vDirection-vEye);
  vec3 impact=(vEye-ray*dot(ray,vEye))/horizon;
  float r=length(impact);
  vec3 right=normalize(cross(pole,vEye));
  vec3 up=cross(normalize(vEye),right);
  vec2 arc=vec2(dot(impact,right),dot(impact,up))/max(r,.001);
  float primary=smoothstep(-.4,.23,arc.y);
  float base=mix(1.24,1.43,primary);
  float delta=r-base;
  float width=max(.008,fwidth(r));
  float rim=exp(-abs(r-1.009)*1.8/width);
  float strands=sin(arc.x*9.+arc.y*3.+time*.08);
  float bend=delta+.007*strands;
  float depth=max(0.,bend*1.56+.072);
  vec3 image=incandescent(arc,depth);
  float light=mix(.039,1.,primary)*(.84+.35*arc.x);
  image*=light*smoothstep(-.027,.014,bend)*(1.-smoothstep(.46,.88,delta));
  image+=vec3(2.2,.98,.31)*light*exp(-abs(bend)*76.);
  image+=vec3(.48,.16,.046)*rim+vec3(.025,.013,.009)*exp(-abs(r-1.)*11.);
  image+=vec3(.07,.024,.012)*light*exp(-abs(delta)*7.);
  gl_FragColor=vec4(image,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Localized composed lensing: never samples/distorts the rendered road or HUD. */
export async function createUmbraBackdrop({
  track,
  settings = {},
  distant = false,
  loadTexture = (url) => new T.TextureLoader().loadAsync(url),
} = {}) {
  const race = Boolean(track?.accretionCenter) && !distant;
  const horizonRadius = race ? 292 : 262;
  const texture = await loadTexture(
    assetURL('assets/levels/umbra/umbra-sky-v2.png'),
  );
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  texture.wrapT = T.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  const group = new T.Group();
  group.name = 'umbra-accretion-sky';
  group.userData.spaceBackdrop = true;
  group.userData.aoExclude = true;
  const sky = new T.Group();
  group.add(sky);
  const nebula = new T.Mesh(
    new T.SphereGeometry(14000, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { stellarSky: { value: texture } },
      vertexShader: vertex,
      fragmentShader: `varying vec3 vDirection; uniform sampler2D stellarSky;
      const float PI=3.141592653589793;
      void main(){
        vec3 n=normalize(vDirection);
        float u=fract(atan(n.z,n.x)/(2.*PI)+.29);
        float v=asin(clamp(n.y,-1.,1.))/PI+.5;
        float overlap=.035;
        float mapped=u*(1.-overlap);
        vec3 dx=dFdx(n),dy=dFdy(n);
        float ls=(1.-overlap)/(2.*PI*max(dot(n.xz,n.xz),.000001));
        float vs=1./(PI*sqrt(max(1.-n.y*n.y,.000001)));
        vec2 gx=vec2((n.x*dx.z-n.z*dx.x)*ls,dx.y*vs);
        vec2 gy=vec2((n.x*dy.z-n.z*dy.x)*ls,dy.y*vs);
        vec3 color=textureGrad(stellarSky,vec2(mapped,v),gx,gy).rgb;
        if(mapped<overlap) color=mix(textureGrad(stellarSky,vec2(mapped+1.-overlap,v),gx,gy).rgb,color,smoothstep(0.,overlap,mapped));
        float pv=n.y>0. ?.99:.01;
        vec3 pole=(textureLod(stellarSky,vec2(.125,pv),3.).rgb+textureLod(stellarSky,vec2(.375,pv),3.).rgb+textureLod(stellarSky,vec2(.625,pv),3.).rgb+textureLod(stellarSky,vec2(.875,pv),3.).rgb)*.25;
        color=mix(color,pole,smoothstep(.965,.998,abs(n.y)));
        // Lift the painted dust without enlarging the baked stellar cores.
        color=color*${race ? '.4/(1.+color*11.)' : '.26/(1.+color*12.)'}+vec3(.0011,.00155,.0025);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  nebula.renderOrder = -1000;
  sky.add(nebula);
  const starVertices = [],
    starColors = [];
  let seed = 1029;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const starCount = 9400;
  for (let i = 0; i < starCount; i++) {
    const z = random() * 2 - 1,
      a = random() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z),
      d = 12000;
    starVertices.push(r * Math.cos(a) * d, z * d, r * Math.sin(a) * d);
    const intensity = 0.12 + random() ** 8 * 1.25;
    starColors.push(
      intensity * (0.65 + random() * 0.35),
      intensity * 0.85,
      intensity,
    );
  }
  const starGeometry = new T.BufferGeometry();
  starGeometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(starVertices, 3),
  );
  starGeometry.setAttribute(
    'color',
    new T.Float32BufferAttribute(starColors, 3),
  );
  const stars = new T.Points(
    starGeometry,
    new T.ShaderMaterial({
      vertexColors: true,
      depthWrite: false,
      transparent: true,
      vertexShader: `varying vec3 vStar;
        void main(){
          vStar=color;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          gl_PointSize=2.8+color.b*1.15;
        }`,
      fragmentShader: `varying vec3 vStar;
        void main(){
          vec2 p=gl_PointCoord-.5;
          gl_FragColor=vec4(vStar,.75*exp(-18.*dot(p,p)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  stars.renderOrder = -990;
  sky.add(stars);
  const hole = new T.Group();
  hole.name = 'Umbra / localized black hole and accretion disk';
  if (race) hole.position.copy(track.accretionCenter);
  else hole.position.set(...RING_CENTER);
  const observationPoint = new T.Vector3(0, 130, 0);
  hole.lookAt(observationPoint);
  if (distant) {
    // Preserve the apparent size and inclination from the observatory, even
    // when the camera is following a custom course far from the world origin.
    hole.position.sub(observationPoint).multiplyScalar(40);
    hole.scale.setScalar(40);
    sky.scale.setScalar(10);
  }
  group.add(hole);
  const voidMesh = new T.Mesh(
    new T.SphereGeometry(horizonRadius, 64, 40),
    new T.MeshBasicMaterial({ color: '#010103' }),
  );
  hole.add(voidMesh);
  const outer = race ? 730 : 810;
  const diskMaterial = new T.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      outerRadius: { value: outer },
      innerRadius: { value: horizonRadius },
      radiance: { value: race ? 1.8 : 1.12 },
    },
    vertexShader: vertex,
    fragmentShader: diskFragment,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    forceSinglePass: true,
  });
  diskMaterial.uniforms.plasmaNoise = {
    value: leaseUmbraSurfaceNoise(diskMaterial),
  };
  const disk = new T.Mesh(
    new T.PlaneGeometry(outer * 2, outer * 2),
    diskMaterial,
  );
  disk.rotation.set(1.73, 0.1, -0.22);
  disk.name = 'Layered incandescent orbital accretion';
  hole.add(disk);
  // The shell bounds shading to the hole's vicinity, behind all track detail.
  const lensMaterial = new T.ShaderMaterial({
    uniforms: {
      time: diskMaterial.uniforms.time,
      horizon: { value: horizonRadius },
      pole: { value: new T.Vector3(0, 0, -1).applyEuler(disk.rotation) },
    },
    vertexShader: vertex,
    fragmentShader: lensFragment,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  lensMaterial.uniforms.plasmaNoise = {
    value: leaseUmbraSurfaceNoise(lensMaterial),
  };
  const lensHalo = new T.Mesh(
    new T.SphereGeometry(horizonRadius * 2.38, 32, 18),
    lensMaterial,
  );
  lensHalo.renderOrder = -980;
  hole.add(lensHalo);
  const image = race ? secondaryImage(horizonRadius) : null;
  if (image) {
    image.position.copy(hole.position);
    group.add(image);
  }
  const clock = createAmbientClock();
  let simulationTime = 0;
  let disposed = false;
  return {
    group,
    sunDirection: new T.Vector3(-0.66, 0.31, -0.68).normalize(),
    sunColor: '#ffd9b4',
    sunIntensity: 2.7,
    ambientSky: '#a2c2e4',
    ambientGround: '#526579',
    ambientIntensity: 0.9,
    fillColor: '#91c8f1',
    fillIntensity: 0.76,
    environmentIntensity: 0.65,
    far: distant ? 200000 : 22000,
    ownedTextures: [texture],
    assets: { ringCenter: hole.position.toArray() },
    update({
      camera,
      settings: current = settings,
      dt = 0,
      time = 0,
      reset = false,
      mode,
      state,
    }) {
      if (camera) sky.position.copy(camera.position);
      if (image && camera) {
        image.lookAt(camera.position);
        const range = camera.position.distanceTo(hole.position);
        image.material.opacity =
          0.82 * T.MathUtils.smoothstep(range, 850, 1260);
        image.visible = image.material.opacity > 0;
      }
      if (race && (mode === 'title' || mode === 'countdown' || reset || dt > 0))
        simulationTime = clock({ mode, state, reset, time });
      else if (reset || dt > 0) simulationTime = Math.max(0, time);
      diskMaterial.uniforms.time.value = current.reducedMotion
        ? 0
        : simulationTime;
      starGeometry.setDrawRange(
        0,
        current.quality === 'low' ? 4200 : starCount,
      );
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      texture.dispose();
      group.traverse((node) => {
        node.geometry?.dispose();
        node.material?.dispose();
      });
      group.clear();
    },
  };
}
