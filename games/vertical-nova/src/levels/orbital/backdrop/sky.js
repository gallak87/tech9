import * as T from 'three';
import { createLcgRandom } from '../../../environment/random.js';

const GALACTIC_NORMAL = new T.Vector3(0.42, 0.88, -0.2).normalize();

function randomGenerator(seed) {
  return createLcgRandom(seed);
}

function createStars() {
  const fieldCount = 5000;
  const count = fieldCount + 12500;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const random = randomGenerator(41917);
  const along = new T.Vector3()
    .crossVectors(GALACTIC_NORMAL, new T.Vector3(0, 1, 0))
    .normalize();
  const across = new T.Vector3().crossVectors(GALACTIC_NORMAL, along);
  const direction = new T.Vector3();
  for (let i = 0; i < count; i++) {
    const longitude = random() * Math.PI * 2;
    if (i < fieldCount) {
      const y = random() * 2 - 1;
      const radius = Math.sqrt(1 - y * y);
      direction.set(
        Math.cos(longitude) * radius,
        y,
        Math.sin(longitude) * radius,
      );
    } else {
      const latitude =
        Math.sqrt(-2 * Math.log(Math.max(0.00001, random()))) *
        Math.cos(random() * Math.PI * 2) *
        0.076;
      direction
        .copy(along)
        .multiplyScalar(Math.cos(longitude) * Math.cos(latitude))
        .addScaledVector(across, Math.sin(longitude) * Math.cos(latitude))
        .addScaledVector(GALACTIC_NORMAL, Math.sin(latitude));
    }
    positions.set(direction.multiplyScalar(35000).toArray(), i * 3);
    const brightness = (i < fieldCount ? 0.24 : 0.12) + random() ** 8 * 1.45;
    const warmth = random();
    colors.set(
      [
        brightness * (0.65 + warmth * 0.53),
        brightness * 0.88,
        brightness * (1.34 - warmth * 0.74),
      ],
      i * 3,
    );
    // Keep a resolved footprint as points cross pixel centres on both presets.
    sizes[i] = 2.8 + random() ** 9 * 1.8;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  geometry.setAttribute('starSize', new T.BufferAttribute(sizes, 1));
  const material = new T.ShaderMaterial({
    name: 'Asterion / resolved galactic and foreground stars',
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float starSize;
      varying vec3 vColor;
      void main() {
        vColor=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=starSize;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        vec2 offset=gl_PointCoord-.5;
        float alpha=.68*exp(-17.*dot(offset,offset));
        gl_FragColor=vec4(vColor,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const stars = new T.Points(geometry, material);
  stars.name =
    '17500 resolved stars / galactic concentration and all-sky field';
  stars.frustumCulled = false;
  stars.renderOrder = -990;
  stars.userData.reflectionExclude = true;
  return stars;
}

function createMoonMap() {
  const width = 1024,
    height = 512;
  const data = new Uint8Array(width * height * 4);
  const random = randomGenerator(89347);
  const craters = Array.from({ length: 240 }, (_, i) => {
    const y = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y);
    const radius =
      i < 12 ? 0.1 + random() * 0.13 : 0.018 + random() ** 2 * 0.075;
    return [Math.cos(angle) * r, y, Math.sin(angle) * r, 1 - Math.cos(radius)];
  });
  const hash = (x, y, z) => {
    let h =
      Math.imul(x, 374761393) ^
      Math.imul(y, 668265263) ^
      Math.imul(z, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const noise = (x, y, z) => {
    const ix = Math.floor(x),
      iy = Math.floor(y),
      iz = Math.floor(z);
    x -= ix;
    y -= iy;
    z -= iz;
    x *= x * (3 - 2 * x);
    y *= y * (3 - 2 * y);
    z *= z * (3 - 2 * z);
    const a = T.MathUtils.lerp(hash(ix, iy, iz), hash(ix + 1, iy, iz), x);
    const b = T.MathUtils.lerp(
      hash(ix, iy + 1, iz),
      hash(ix + 1, iy + 1, iz),
      x,
    );
    const c = T.MathUtils.lerp(
      hash(ix, iy, iz + 1),
      hash(ix + 1, iy, iz + 1),
      x,
    );
    const d = T.MathUtils.lerp(
      hash(ix, iy + 1, iz + 1),
      hash(ix + 1, iy + 1, iz + 1),
      x,
    );
    return T.MathUtils.lerp(
      T.MathUtils.lerp(a, b, y),
      T.MathUtils.lerp(c, d, y),
      z,
    );
  };
  for (let j = 0; j < height; j++) {
    const latitude = (j / (height - 1) - 0.5) * Math.PI;
    const ny = Math.sin(latitude),
      r = Math.cos(latitude);
    for (let i = 0; i < width; i++) {
      const longitude = (i / width) * Math.PI * 2;
      const nx = -Math.cos(longitude) * r,
        nz = Math.sin(longitude) * r;
      const broad = noise(nx * 3.8 + 2, ny * 3.8, nz * 3.8);
      const fine = noise(nx * 81, ny * 81, nz * 81);
      let relief = (noise(nx * 24, ny * 24, nz * 24) - 0.5) * 0.025;
      let rim = 0;
      for (const [cx, cy, cz, craterSize] of craters) {
        const q = (1 - nx * cx - ny * cy - nz * cz) / craterSize;
        if (q > 1.7) continue;
        const distance = Math.sqrt(Math.max(0, q));
        const raised = Math.exp(-(((distance - 1) / 0.14) ** 2));
        const bowl = Math.max(0, 1 - distance * distance);
        relief += raised * 0.11 - bowl * 0.07;
        rim += raised * 0.1 + Math.exp(-((distance / 0.16) ** 2)) * 0.04;
      }
      const maria = T.MathUtils.smoothstep(broad, 0.38, 0.62);
      const albedo = 0.35 + maria * 0.31 + rim + (fine - 0.5) * 0.075;
      const pixel = (j * width + i) * 4;
      data[pixel] = T.MathUtils.clamp(albedo * 255, 0, 255);
      data[pixel + 1] = T.MathUtils.clamp((0.5 + relief * 2.3) * 255, 0, 255);
      data[pixel + 2] = maria * 255;
      data[pixel + 3] = 255;
    }
  }
  const map = new T.DataTexture(data, width, height);
  map.name = 'Original deterministic lunar albedo and crater height';
  map.wrapS = T.RepeatWrapping;
  map.wrapT = T.ClampToEdgeWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function createMoon(sunDirection) {
  const map = createMoonMap();
  const material = new T.ShaderMaterial({
    name: 'Asterion / sunlit cratered satellite',
    uniforms: {
      moonMap: { value: map },
      sunDirection: { value: sunDirection },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vTangent;
      void main() {
        vUv=uv;
        vNormal=normalize(mat3(modelMatrix)*normal);
        vTangent=normalize(mat3(modelMatrix)*vec3(position.z,0.,-position.x));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vTangent;
      uniform sampler2D moonMap;
      uniform vec3 sunDirection;
      void main() {
        vec3 n=normalize(vNormal);
        vec3 t=normalize(vTangent), b=normalize(cross(n,t));
        vec4 surface=texture2D(moonMap,vUv);
        float east=texture2D(moonMap,vUv+vec2(1./1024.,0.)).g;
        float west=texture2D(moonMap,vUv-vec2(1./1024.,0.)).g;
        float north=texture2D(moonMap,vUv+vec2(0.,1./512.)).g;
        float south=texture2D(moonMap,vUv-vec2(0.,1./512.)).g;
        vec3 relief=normalize(n-t*(east-west)*3.8-b*(north-south)*3.8);
        float sun=max(dot(relief,sunDirection),0.);
        float day=smoothstep(-.035,.055,dot(n,sunDirection));
        vec3 rock=mix(vec3(.37,.39,.42),vec3(.64,.60,.53),surface.b)*surface.r;
        vec3 radiance=rock*(.018+sun*3.0*day);
        gl_FragColor=vec4(radiance,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const moon = new T.Mesh(new T.SphereGeometry(2100, 96, 64), material);
  moon.name = 'Selene / 4.2 km cratered natural satellite';
  moon.position.copy(
    new T.Vector3(0.55, 0.28, 0.786).normalize().multiplyScalar(25000),
  );
  moon.renderOrder = -980;
  moon.userData.reflectionExclude = true;
  return { moon, map };
}

// Pack adjacent depth slices into RG for a single bilinear lookup per octave.
// Sample in direction space to keep the stellar clouds continuous at the poles.
function createDustField() {
  const random = randomGenerator(7163);
  const data = new Uint8Array(256 * 256 * 2);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const value = Math.floor(random() * 256);
      data[2 * (y * 256 + x)] = value;
      data[2 * (((y - 17) & 255) * 256 + ((x - 37) & 255)) + 1] = value;
    }
  const field = new T.DataTexture(data, 256, 256, T.RGFormat);
  field.name = 'Asterion / molecular cloud density slices';
  field.wrapS = field.wrapT = T.RepeatWrapping;
  field.minFilter = field.magFilter = T.LinearFilter;
  field.needsUpdate = true;
  return field;
}

export function createOrbitalSky(sunDirection) {
  const stars = createStars();
  const { moon, map } = createMoon(sunDirection);
  const dust = createDustField();
  const material = new T.ShaderMaterial({
    name: 'Asterion / stellar disc, dust lanes and distant sun',
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      sunDirection: { value: sunDirection },
      galacticNormal: { value: GALACTIC_NORMAL },
      dustField: { value: dust },
    },
    vertexShader: `
      varying vec3 rayDirection;
      void main() {
        rayDirection=position;
        vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position=p.xyww;
      }
    `,
    fragmentShader: `
      uniform vec3 sunDirection;
      uniform vec3 galacticNormal;
      uniform sampler2D dustField;
      varying vec3 rayDirection;
      float density(vec3 p) {
        vec3 cell=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        vec2 uv=(cell.xy+vec2(37.,17.)*cell.z+f.xy+.5)/256.;
        vec2 layers=texture2D(dustField,uv).rg;
        return mix(layers.x,layers.y,f.z)-.5;
      }
      float cloud(vec3 p) {
        return density(p)+.71*density(p.zxy*2.13)+.52*density(p.yzx*4.61)
          +.37*density(p*9.36)+.24*density(p.zxy*19.4);
      }
      float falloff(float x) { return exp(-x*x); }
      vec3 stellarLight(vec3 ray) {
        float latitude=dot(ray,galacticNormal);
        float bulge=pow(max(0.,dot(ray,vec3(.432,0.,.902))),5.);
        float warp=cloud(ray*5.2+19.);
        float band=latitude+.105*warp;
        vec3 folded=ray+galacticNormal*(.05*warp+.022*density(ray*47.));
        float stars=cloud(folded*23.7);
        float knots=smoothstep(.18,.86,stars);
        float halo=falloff(band/(.24+.12*bulge));
        float core=falloff(band/(.083+.075*bulge));
        // A patchy foreground cloud obscures clusters, with blue light
        // extinguished first. The warm central bulge only fills one quadrant.
        float dust=cloud(folded*17.+4.);
        float lane=falloff((band+.028*stars+.022)/.077);
        float column=smoothstep(-.29,.53,dust+.53*lane-.22)*halo;
        vec3 transmission=exp(-column*vec3(1.84,2.3,2.83));
        vec3 outer=vec3(.015,.023,.047)*halo*(.81+.53*warp);
        vec3 inner=mix(vec3(.042,.046,.066),vec3(.115,.086,.063),bulge);
        vec3 clusters=inner*core*max(.06,.88+stars*1.35+knots*.72);
        return (outer+clusters)*transmission;
      }
      void main() {
        vec3 ray=normalize(rayDirection);
        vec3 galaxy=stellarLight(ray);
        float alignment=dot(ray,sunDirection);
        float solarDisc=smoothstep(.999975,.999982,alignment);
        float corona=pow(max(alignment,0.),1800.)*.09;
        vec3 color=vec3(.002,.003,.006)+galaxy+vec3(1.,.94,.84)*(solarDisc*14.+corona);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const radiance = new T.Mesh(new T.SphereGeometry(37000, 32, 16), material);
  radiance.name = 'Broad galactic disc with structured interstellar dust';
  radiance.frustumCulled = false;
  // Draw at far depth after opaque ships, road and planet. Early depth
  // rejection skips cloud sampling there. Transparent stars still draw last.
  radiance.renderOrder = 1000;
  return { radiance, stars, moon, ownedTextures: [map, dust] };
}
