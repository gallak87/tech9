import * as T from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';
import { shore } from './land.js';
import { coastGeometry } from './terrain.js';

import { Water } from '@worldkit/environment/water';
import { createOceanNormals } from '@worldkit/environment/ocean';

function sea(grain) {
  const size = 2048;
  const data = Float32Array.from({ length: size }, (_, i) =>
    shore(i * 3 - 1200),
  );
  const profile = new T.DataTexture(data, size, 1, T.RedFormat, T.FloatType);
  profile.needsUpdate = true;
  const normals = createOceanNormals();
  const mesh = new Water(new T.PlaneGeometry(17500, 17500), {
    waterNormals: normals,
    distortionScale: 9.4,
    sunColor: '#fff3d9',
    sunDirection: new T.Vector3(-0.8, 1, -0.38).normalize(),
    waterColor: '#0052b7',
    surface: {
      declarations: 'uniform sampler2D profile,grain;',
      normal: 'vec3 surfaceNormal=normalize(noise.xzy*vec3(.82,1.,.82));',
      shading: `
    vec2 st=worldPosition.xz;
    vec4 swell=texture2D(grain,st*.002+vec2(.001,.002)*time);
    float k=clamp((st.y+1200.)/3.,0.,2046.);
    float edge=mix(texelFetch(profile,ivec2(int(k),0),0).r,texelFetch(profile,ivec2(int(k)+1,0),0).r,fract(k))-st.x;
    float shoal=1.-smoothstep(0.,200.,edge+(swell.r-.5)*110.+(swell.g-.5)*26.);
    float white=1.-smoothstep(1.,14.,edge+noise.g*8.+swell.b*8.);
    vec4 wind=texture2D(grain,st*vec2(.018,.046)+vec2(-.016,.019)*time);
    vec3 depth=mix(vec3(.002,.056,.236),vec3(.001,.61,.56),shoal)*(.49+.24*swell.b+.38*noise.g+.16*noise.r+wind.b*.57);
    float mirror=clamp(reflectance*.46+.17,.18,.66);
    vec3 horizon=mix(vec3(.065,.243,.431),vec3(.45,.63,.87),reflectance);
    vec3 mirrored=mix(horizon,reflectionSample,reflectionValid);
    albedo=mix(depth*getShadowMask(),mirrored,mirror)+specularLight*3.;
    albedo+=vec3(1.18,1.46,1.74)*smoothstep(.725,.898,wind.b*.38+wind.g*.3+wind.a*.32);
    albedo=mix(albedo,vec3(.92,1.,1.),white*.86);
    // Sunlit wave caps ride the specular peaks. Fade the shortest glints
    // when the screen footprint grows wider than a boat wake.
    vec4 caps=texture2D(grain,st*vec2(.004,.012)+vec2(-.007,.009)*time);
    float crest=caps.b*.59+wind.g*.18+caps.a*.23;
    float spark=smoothstep(.692,.855,crest)*smoothstep(.0,.21,eyeDirection.y);
    albedo+=vec3(1.82,1.91,2.)*spark;
    albedo=mix(albedo,vec3(.44,.68,.92),smoothstep(560.,4900.,distance));`,
    },
  });
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.z = 1850;
  mesh.material.uniforms.profile = { value: profile };
  mesh.material.uniforms.grain = { value: grain };
  mesh.material.uniforms.size.value = 1.75;
  mesh.name = 'Costa / Tyrrhenian Sea';
  const eye = new T.Vector3();
  let quality;
  function update(frame, seconds) {
    if (frame.settings?.quality !== quality) {
      quality = frame.settings?.quality;
      const low = quality === 'low',
        n = low ? 384 : 768;
      mesh.renderTarget.setSize(n, n);
      mesh.reflectionStride = low ? 8 : 4;
      mesh.invalidateReflection();
    }
    if (
      frame.reset ||
      (frame.camera && eye.distanceToSquared(frame.camera.position) > 80 ** 2)
    )
      mesh.invalidateReflection();
    if (frame.camera) eye.copy(frame.camera.position);
    mesh.material.uniforms.time.value = seconds * 0.47;
  }
  return {
    mesh,
    update,
    dispose() {
      mesh.removeFromParent();
      mesh.dispose();
      mesh.geometry.dispose();
      normals.dispose();
      profile.dispose();
    },
  };
}

function limestone(grain) {
  const mat = new T.MeshStandardMaterial({ roughness: 0.84 });
  return appendShaderPatch(mat, '/costa-marl', (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader =
      'varying vec3 cliff,tilt;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <uv_vertex>',
        '#include <uv_vertex>\ncliff=position; tilt=normal;',
      );
    shader.fragmentShader =
      `varying vec3 cliff,tilt;uniform sampler2D grain;
   vec4 stoneNoise(vec3 p,vec3 w){
    return texture2D(grain,p.zy)*w.x+texture2D(grain,p.xz)*w.y+texture2D(grain,p.xy)*w.z;
   }
   ` +
      replaceShader(
        shader.fragmentShader,
        '#include <color_fragment>',
        `
    vec3 N=normalize(tilt);
    vec3 face=normalize(cross(dFdx(cliff),dFdy(cliff)));
    vec3 blend=face*face;
    blend/=dot(blend,vec3(1.));
    vec3 basis=cliff*vec3(.97,1.27,1.04);
    vec4 a=stoneNoise(basis*.004,blend);
    vec4 b=stoneNoise(basis*vec3(.008,.021,.008)+.016*a.bgr,blend);
    vec4 c=stoneNoise(basis*.15,blend);
    float tiltY=N.y;
    float cavity=smoothstep(.1,.52,a.r*.42+b.g*.31+c.g*.27);
    float grow=smoothstep(.46,.88,tiltY+.48*(a.r-.5)+.3*(b.r-.5)+.27*(c.g-.5))*smoothstep(6.,31.,cliff.y);
    float strata=cliff.y*.112+cliff.z*.016+cliff.x*.027+b.g*.26+a.g*1.05;
    float joint=abs(fract(strata)-.5);
    float shelf=smoothstep(.35,.478,joint)*(1.-smoothstep(.17,.66,fwidth(strata)));
    float split=1.-smoothstep(.025,.087,abs(b.r-.57+.125*(a.g-.5)));
    float shade=.45+.33*a.g+.22*b.r+.29*b.b+.25*c.g;
    vec3 marl=mix(vec3(.106,.091,.074),vec3(.71,.65,.54),smoothstep(.21,.73,b.g*.41+b.b*.22+c.b*.32));
    marl*=1.-.31*shelf-.27*split;
    marl*=.72+.54*max(.0,dot(face,normalize(vec3(-.8,1.,-.38))));
    vec3 leaf=mix(vec3(.013,.038,.006),vec3(.178,.245,.032),b.g*a.r+.19*b.b);
    // Wind rows of vines along the flank of the cape and inland hills.
    float rows=cliff.x*.122+cliff.z*.041+cliff.y*.18+a.g*.29;
    float vines=1.-smoothstep(.18,.42,abs(fract(rows)-.5));
    float field=smoothstep(.67,.93,tiltY)*smoothstep(.18,.53,a.r)*(1.-smoothstep(.17,.49,fwidth(rows)));
    leaf=mix(leaf,mix(vec3(.096,.063,.022),vec3(.037,.091,.009),vines)*(.83+.86*c.g),field);
    diffuseColor.rgb=mix(marl,leaf,grow)*shade*mix(.36,1.,cavity)*(.71+.29*smoothstep(0.,18.,cliff.y));
  `,
      );
  });
}

export function coastline(group, track, grain) {
  const water = sea(grain);
  group.add(water.mesh);
  const geo = coastGeometry(track);
  const mat = limestone(grain);
  const land = new T.Mesh(geo, mat);
  land.castShadow = land.receiveShadow = true;
  group.add(land);
  // Wrap the coast into a series of receding ridges beyond the racing volume.
  for (const side of [-1, 1]) {
    const far = new T.PlaneGeometry(5300, 1300, 130, 22)
      .rotateX(-Math.PI / 2)
      .translate(-210, 0, 1850 + side * 3660);
    const p = far.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        d = Math.abs(z - 1850) - 3010;
      const ridge =
        286 +
        144 * Math.sin(x * 0.007 + z * 0.005) +
        57 * Math.sin(x * 0.023 + z * 0.016) +
        22 * Math.sin(x * 0.119 + z * 0.143);
      p.setY(
        i,
        Math.min(
          -15 + Math.min(x + 2860, 2440 - x) * 0.34,
          ridge,
          Math.max(
            -50,
            d * 0.74 +
              Math.min(0, x * 0.26) +
              85 * Math.sin(x * 0.009 + z * 0.001),
          ),
          (1300 - d) * 0.71 + (x < 300 ? -75 : 0),
        ),
      );
    }
    far.computeVertexNormals();
    group.add(new T.Mesh(far, mat));
  }
  return water;
}
