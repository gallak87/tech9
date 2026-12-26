import * as T from 'three';

// A periodic, filtered billow field. Precompute the gradients so shading the
// folds needs no extra marches toward the light. The four channels are linear.
export function cellNoise() {
  const size = 64;
  const density = new Float32Array(size ** 3);
  let seed = 139;
  for (let period = 4; period <= size; period *= 2) {
    const lattice = new Float32Array(period ** 3);
    for (let i = 0; i < lattice.length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      lattice[i] = seed / 4294967296 - 0.5;
    }
    const axis = Array.from({ length: size }, (_, i) => {
      const c = (i * period) / size,
        a = Math.floor(c),
        t = c - a;
      return { a, b: (a + 1) % period, t: t * t * (3 - 2 * t) };
    });
    const gain = (4 / period) ** 0.76;
    for (let z = 0; z < size; z++) {
      const k = axis[z],
        back = k.a * period * period,
        front = k.b * period * period;
      for (let y = 0; y < size; y++) {
        const j = axis[y],
          low = j.a * period,
          high = j.b * period;
        for (let x = 0; x < size; x++) {
          const i = axis[x];
          const m =
            (1 - k.t) *
              ((1 - j.t) * lattice[back + low + i.a] +
                j.t * lattice[back + high + i.a]) +
            k.t *
              ((1 - j.t) * lattice[front + low + i.a] +
                j.t * lattice[front + high + i.a]);
          const n =
            (1 - k.t) *
              ((1 - j.t) * lattice[back + low + i.b] +
                j.t * lattice[back + high + i.b]) +
            k.t *
              ((1 - j.t) * lattice[front + low + i.b] +
                j.t * lattice[front + high + i.b]);
          density[x + size * (y + size * z)] += gain * (m + i.t * (n - m));
        }
      }
    }
  }
  const packed = new Uint8ClampedArray(size ** 3 * 4);
  const at = (x, y, z) =>
    density[(x & 63) + size * ((y & 63) + size * (z & 63))];
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const j = 4 * (x + size * (y + size * z));
        packed[j] = 128 + at(x, y, z) * 185;
        packed[j + 1] = 128 + (at(x - 1, y, z) - at(x + 1, y, z)) * 390;
        packed[j + 2] = 128 + (at(x, y - 1, z) - at(x, y + 1, z)) * 390;
        packed[j + 3] = 128 + (at(x, y, z - 1) - at(x, y, z + 1)) * 390;
      }
  const texture = new T.Data3DTexture(
    new Uint8Array(packed.buffer),
    size,
    size,
    size,
  );
  texture.name = 'Tornado Alley / curling condensate and gradient';
  texture.wrapS = texture.wrapT = texture.wrapR = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// Outer bounds closely follow the column, including a low skirt of pulverized
// soil and a much wider shelf cloud. Keep the profile outside the density.
const profile = [
  [245, -60],
  [245, 0],
  [228, 52],
  [170, 109],
  [147, 152],
  [175, 255],
  [222, 356],
  [289, 432],
  [415, 505],
  [534, 590],
  [653, 709],
  [706, 812],
];

// Displacement of the rising column per metre of altitude. The visible
// strike stays beside Highline, with the upper vortex crossing the grid's sky.
export const highlineLean = new T.Vector2(0.25, 0.45);

function envelope(lean) {
  const mesh = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    64,
  );
  const p = mesh.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const h = Math.max(0, p.getY(i));
    p.setX(i, p.getX(i) + h * lean.x);
    p.setZ(i, p.getZ(i) + h * lean.y);
  }
  return mesh;
}

const fragmentShader = `
precision highp sampler3D;
varying vec3 start,ray;
uniform sampler3D field;
uniform float seconds,flash,opacity;
uniform vec2 lean;
uniform vec3 rayScale;
uniform int budget;

float radiusAt(float h) {
  return 56.+h*(.082+h*.00032)+292.*smoothstep(367.,765.,h);
}

void main(){
  vec3 d=normalize(ray*rayScale);
  float distanceToEye=length(ray);
  vec3 hash=fract(gl_FragCoord.xyx*.1031); hash+=dot(hash,hash.yzx+33.33); float jitter=fract((hash.x+hash.y)*hash.z);
  vec3 sum=vec3(0.);
  float remaining=1., travel=0.;
  vec3 sun=normalize(vec3(-.97,.24,.12));
  float flicker=flash*max(0.,.4+dot(d,sun)*.6);
  float low=budget<24?.75:0.;
  float lod=low+clamp(log2(max(1.,distanceToEye/1550.)),0.,1.);
  // Integrate from the near wall to the first opaque part of the vortex.
  // The step follows local radius so the wispy ground contact stays resolved.
  for(int i=0;i<36;i++){
    if(i>=budget || remaining<.007) break;
    float y=start.y+d.y*travel;
    if(y< -60. || y>812.) break;
    float h=max(0.,y);
    float radius=radiusAt(h);
    float skirt=1.-smoothstep(10.,135.,h);
    float stride=(min(22.,radius*.083)+skirt*5.)*(32./float(budget));
    vec3 p=start+d*(travel+stride*(.34+.32*jitter));
    travel+=stride;
    h=max(-20.,p.y);
    vec2 axis=p.xz-h*lean;
    axis-=vec2(13.*sin(seconds*.19+h*.015),9.*sin(h*.022-seconds*.16));
    float radial=length(axis);
    // Skip the empty margin between the envelope and both density fields.
    if(radial>=1.31*radius && (skirt<=0. || radial>=217.)) continue;
    vec2 outwards=axis/max(.1,radial);
    float shelf=smoothstep(332.,642.,h);
    float angle=6.2*log(1.+.0031*h)-seconds*.246+.15*sin(.018*h-seconds*.23);
    vec4 curl=textureLod(field,vec3(axis.x+seconds*5.,h-seconds*7.,axis.y)*.0028,lod);
    vec2 knots=(curl.gb-.5)*(15.+shelf*37.);
    axis+=knots;
    mat2 spin=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
    vec2 flow=spin*axis;
    vec3 q=vec3(flow.x,h-seconds*11.,flow.y);
    vec4 cloud=textureLod(field,q/(208.+shelf*354.),lod);
    float warp=(cloud.r-.5)*32.+(curl.r-.5)*42.;
    vec3 detail=vec3(q.x,1.88*q.y+warp,q.z);
    vec4 filaments=textureLod(field,detail/(102.+shelf*173.),lod+.25);
    float coarse=cloud.r-.5, fine=filaments.r-.5;
    float ridge=coarse*.8+fine*.57+(curl.r-.5)*.78;
    float wall=radial/radius-.58*ridge;
    float edge=1.-smoothstep(1.05,1.31-.16*smoothstep(540.,710.,h),radial/radius);
    float body=edge*(1.-smoothstep(.735,1.095,wall));
    float earth=skirt>.0 ? textureLod(field,p*.009+vec3(seconds*-.1,.0,.0),lod).r-.5 : .0;
    float dust=skirt*(1.-smoothstep(.26,1.06,radial/(94.+skirt*114.)-.43*ridge-.48*earth));
    dust*=1.-smoothstep(174.,217.,radial);
    float cover=body+dust*(1.-body)*.58;
    if(cover<.001)continue;
    // Erode the crown into the sky instead of terminating it on a flat plane.
    float fade=(1.-smoothstep(495.,767.,h-102.*ridge))*smoothstep(-47.,-5.,p.y);
    float extinction=(.147-.118*shelf)*cover*fade;
    float alpha=1.-exp(-stride*extinction);

    vec3 g=(cloud.gba*.67+filaments.gba*.33)-.5;
    g.xz=transpose(spin)*g.xz;
    g+=.26*(curl.gba-.5);g.y+=dot(g.xz,vec2(-axis.y,axis.x))*.005;
    vec3 n=normalize(vec3(outwards.x,-.16-shelf*.7+skirt*.72,outwards.y)+g*3.8);
    float wrap=clamp(.45+.55*dot(n,sun),0.,1.);
    float rim=smoothstep(.55,1.18,wall);
    float sunward=clamp(dot(vec2(-.99,.12),outwards)*.66+.57,0.,1.);
    float sparkle=max(.25,.93+coarse+fine*.65);
    float light=(wrap*wrap*(.18+sunward)+.28*rim)*sparkle*(.55+smoothstep(.17,.7,sunward)*.60);
    float soil=max(1.-smoothstep(59.,198.,h),dust);
    vec3 ambient=mix(vec3(.017,.021,.023),vec3(.024,.042,.046),shelf);
    ambient=mix(ambient,vec3(.065,.038,.017),soil);
    vec3 sunColor=mix(vec3(.56,.366,.183),vec3(.227,.222,.194),shelf);
    sunColor=mix(sunColor,vec3(.53,.265,.098),soil);
    vec3 radiance=(ambient*(.86+.71*ridge)+sunColor*light)*(1.+dust*earth*1.67);
    radiance+=vec3(.018,.034,.057)*flicker*(.25+rim);
    sum+=remaining*alpha*radiance;
    remaining*=1.-alpha;
  }
  if(remaining>.997) discard;
  float haze=.54*smoothstep(610.,3990.,distanceToEye);
  vec3 rgb=mix(sum/(1.-remaining),vec3(.19,.197,.196),haze);
  gl_FragColor=vec4(rgb,(1.-remaining)*opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createFunnel({
  field = cellNoise(),
  lean = highlineLean,
  width = 1,
  height = 1,
} = {}) {
  const uniforms = {
    field: { value: field },
    seconds: { value: 0 },
    flash: { value: 0 },
    budget: { value: 32 },
    opacity: { value: 1 },
    lean: { value: lean },
    // March in the envelope's local metres and keep haze in world metres.
    rayScale: { value: new T.Vector3(1 / width, 1 / height, 1 / width) },
  };
  const material = new T.ShaderMaterial({
    name: 'Tornado Alley / lifted dust, rotating funnel and shelf cloud',
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 start,ray;
      void main(){
        start=position;
        ray=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader,
  });
  const mesh = new T.Mesh(envelope(lean), material);
  mesh.scale.set(width, height, width);
  mesh.name = 'Tornado Alley / volumetric prairie twister';
  mesh.renderOrder = -1;
  mesh.userData.aoExclude = true;
  return { mesh, field, uniforms };
}
