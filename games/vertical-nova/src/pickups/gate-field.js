import * as T from 'three';

// The same colours and animation phases as the hull effects, drawn once
// across each aperture. Local units are metres, including on wide gates.
const fields = {
  aegis: `
    float shoulder = smoothstep(w * .64, w - .18, abs(p.x));
    float roof = 4.39 - .44 * abs(p.x) / w - 1.33 * shoulder;
    float rim = min(min(w - .17 - abs(p.x), p.y - .09), roof - p.y);
    if (rim < 0.) discard;

    // Point-up cells interlock on two staggered triangular lattices.
    vec2 grid = vec2(1., 1.73205);
    vec2 uv = (p - vec2(0., 2.15)) / .84;
    vec2 a = mod(uv, grid) - grid * .5;
    vec2 b = mod(uv + grid * .5, grid) - grid * .5;
    vec2 local = dot(a,a) < dot(b,b) ? a : b;
    vec2 tile = uv - local;
    float seed = hash(dot(tile, vec2(13.72, 53.14)));
    vec2 q = abs(local);
    float edge = .5 - max(q.x, dot(q,vec2(.5,.866025)));
    float seam = line(edge, .024);
    float scan = abs(fract((tile.y + .45 * abs(tile.x)) * .11 - t * .42) - .5);
    float sweep = exp(-scan * 19.) * motion;
    float rail = exp(-rim * 7.);
    float face = .085 + .12 * seed + .065 * local.y;
    float light = seam * (.46 + .32 * seed + sweep) + .46 * rail;
    float front = age - .09 * seed - .23 * abs(tile.x) / w;
    float transferWave = smoothstep(0., .25, front);
    float wave = 4. * transferWave * (1. - transferWave);
    vec3 glass = mix(vec3(.003,.18,.21),color,.28 + .37 * seed + .25 * sweep);
    rgb = glass + color * (light + sweep * .45) + vec3(.56,1.,.92) * (seam * (.14 + .65 * sweep) + rail + wave);
    alpha = (face + light + .18 * sweep + wave * .26) * (1. - transferWave);
  `,
  repulsor: `
    vec2 q = p - vec2(0.,2.28);
    float radius = length(q);
    float angle = atan(q.y,q.x + 1e-6);
    float breathe = .5 + .5 * sin(t * 4.);
    float lobes = pow(.5 + .5 * cos(3. * angle + t * 3.),3.);
    float shell = 1.64 - .13 * breathe + age * 1.5;
    float r = radius - shell;
    float rim = line(r,.055) + .58 * line(r - .19,.022);
    float compression = fract(t * .74);
    float pulse = (1. - compression) * line(radius - (.32 + 1.7 * compression),.049);
    float halo = exp(-abs(r + .12) * 3.) * (.28 + lobes * .65);
    float spoke = exp(-abs(r) * 1.7) * lobes;
    float hub = line(radius - .45,.052) + .6 * line(radius - .28,.022);
    float jets = line(abs(q.y) - .08,.026) * smoothstep(1.7,2.,abs(q.x));
    float trace = rim * (.65 + .45 * lobes) + hub + pulse + jets;
    rgb = color * (1.14 + halo + rim * .55) + vec3(1.,.56,.65) * (spoke + trace * .34);
    alpha = (trace + halo + spoke * .54) * (1. - age);
  `,
  arc: `
    // Two unstable leaders, split by three bright discharge nodes. Use
    // continuous noise so changes in direction don't strobe at racing speed.
    float x = p.x / w;
    float socket = abs(x);
    float braid = sin(x * 5.6 + t * 2.) * .29;
    float bolt = 0., corona = 0.;
    for(int i=0;i<2;i++) {
      float side = float(i) * 2. - 1.;
      float s = p.x * side;
      float jitter = gateNoise(s*2.1 + t*4.)*.88 + gateNoise(s*6. - t*7.)*.39 + gateNoise(s*22. + t*13.)*.11;
      float y = 1.76 + side * (.43 + braid * (1.-socket)) + jitter * (1. - socket * socket);
      float d = p.y - y;
      float branch = fract(s*.55 + t*.55);
      float fork = d - side * branch * (.93 - .6 * jitter);
      float fade = (1.-smoothstep(.28,.97,branch)) * (1.-socket*socket);
      bolt += line(d,.044) + fade * line(fork,.019) * .82;
      corona += exp(-abs(d) * 6.1) + .38 * fade * exp(-abs(fork) * 11.);
    }
    float peak = exp(-abs(fract(1.5*x - t*.78) - .5) * 18.);
    float contact = exp(-length(vec2((1.-socket)*w, abs(p.y - 1.76)-.43))*3.);
    float charge = corona * (.52 + peak * .88) + contact;
    rgb = vec3(.016,.16,.96) + color * charge + vec3(.93,1.35,1.6) * bolt;
    alpha = (bolt + charge) * (1.-age);
  `,
  ion: `
    float x = p.x / w;
    float core = 0., veil = 0., charge = 0.;
    for(int i=0;i<3;i++) {
      float u = float(i) * 2.0944;
      float phase = x * 5.35 - t*2.45 + u;
      float depth = .5 + .5 * cos(phase);
      float y = 1.82 + .79 * sin(phase) + .19 * sin(x*8. + t*2.);
      float packet = exp(-pow(abs(fract(.61 * x - t*.47 + u*.32) - .5) * 8., 2.));
      float d = p.y - y;
      float ribbon = .045 + depth * .035 + packet * .13;
      core += line(d,ribbon) * (.44 + .56 * depth);
      float curl = d - .26 * sin(phase * 1.7 + 1.1);
      veil += exp(-abs(d)*4.) * (.32 + .3 * depth) + .32 * line(curl,.018);
      charge += packet * exp(-abs(d) * 3.);
    }
    rgb = vec3(.215,.018,.84) + color * (.6 * veil + core) + vec3(.84,.75,1.) * charge;
    alpha = (core + .48 * veil + charge) * (1. - age);
  `,
};

export function createGateField(device, mount, signal) {
  const uniforms = {
    ...signal,
    visibility: { value: 1 },
    halfWidth: { value: device.width / 2 },
    transfer: { value: 0 },
  };
  const material = new T.ShaderMaterial({
    name: 'Pickup field / ' + device.type,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    vertexShader: `
      varying vec2 p;
      void main() {
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float time, motion, visibility, halfWidth, transfer;
      uniform vec3 color;
      varying vec2 p;
      float hash(float k) {return fract(sin(k * 27.39) * 4267.); }
      float gateNoise(float x) {return mix(hash(floor(x)),hash(floor(x)+1.),fract(x)) - .5;}
      float line(float d, float width) {
        float aa = max(.001, fwidth(d));
        return min(1., 2.*width / aa) * (1. - smoothstep(max(0.,width - aa*.5),width + aa*.6,abs(d)));
      }
      void main() {
        float w = halfWidth;
        float t = time * motion;
        float age = transfer;
        vec3 rgb;
        float alpha;
        ${fields[device.type]}
        alpha = min(alpha,.98) * visibility;
        if (alpha < .004) discard;
        gl_FragColor = vec4(rgb,alpha);
      }`,
  });
  const mesh = new T.Mesh(
    new T.PlaneGeometry(device.width, 4.5).translate(0, 2.25, 0),
    material,
  );
  mesh.name = device.id + ' / transfer field';
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(mount.basis);
  mesh.matrixWorldNeedsUpdate = true;
  mesh.userData.aoExclude = mesh.userData.reflectionExclude = true;
  return {
    mesh,
    updateCamera(camera, ship, translation) {
      uniforms.visibility.value = mount.visibility(camera, ship, translation);
    },
    update(available) {
      // The edge light's activation pulse starts exactly on the swept gate
      // crossing. Discharge the opening into the already forming hull effect.
      const age = available ? 0 : Math.min(1, (1 - signal.pop.value) * 3.5);
      uniforms.transfer.value = age;
      mesh.visible = age < 1 && uniforms.visibility.value > 0;
    },
  };
}
