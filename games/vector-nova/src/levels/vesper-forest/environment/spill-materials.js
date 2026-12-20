import * as T from 'three';

// A single tile of uncorrelated gradients drives all three scales of water.
// Mips keep the strands and reflected highlights stable in the far field.
export function waterGrain() {
  const data = new Uint8Array(128 * 128 * 4);
  let seed = 847;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const grain = new T.DataTexture(data, 128, 128);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.generateMipmaps = true;
  grain.magFilter = T.LinearFilter;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.needsUpdate = true;
  return grain;
}

const shared = /* glsl */ `
  uniform sampler2D grain;
  uniform vec3 crest,source;
  uniform float clock, front, flow, splash;
  varying vec3 world;
  varying vec2 coord;
  varying vec4 strand;
  vec4 field(vec2 p) {
    return texture2D(grain, (p + .5) / 128.);
  }
`;

function surface(name, uniforms, vertex, fragment) {
  return new T.ShaderMaterial({
    name: 'Vesper / ' + name,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...uniforms },
    fog: true,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    side: T.DoubleSide,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec4 ribbon;
      ${shared}
      void main() {
        world = position;
        coord = uv;
        strand = ribbon;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        ${vertex}
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      ${shared}
      void main() {
        ${fragment}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

export function fallingMaterial(uniforms) {
  return surface(
    'Gravity curtains',
    uniforms,
    /* glsl */ `
    float pulse = sin(uv.x*49. + 14.*uv.y - clock*1.83 + ribbon.w);
    world.xz += sin(3.141593*uv.y)*vec2(1.8,2.74)*pulse;
    mvPosition = modelViewMatrix * vec4(world,1.);
  `,
    /* glsl */ `
    float t = coord.y;
    float x = coord.x;
    float width = strand.x;
    float surge = strand.y;
    float seed = strand.w;
    vec2 q = vec2(x*width*.17+seed, t*17.-clock*(1.99+.23*sin(seed)));
    vec4 drag=field(q*vec2(.28,1.87));
    q.x+=(drag.b-.5)*(1.05 + .77 * surge);
    vec4 coarse = field(q*vec2(.45,.8)+seed);
    vec4 band = field(q*vec2(1.85,1.4)+.6*coarse.ar);
    vec4 thread = field(q*vec2(8.,2.7)+coarse.rb);
    vec4 fine = field(q*vec2(17.,6.2)+.3*band.rg);
    float broken = dot(vec4(coarse.x,band.z,thread.y,fine.w),vec4(.32,.36,.21,.11));
    float edge = smoothstep(.65,1.,abs(x*2.-1.));
    float density = smoothstep(.09,.58,broken - edge*.29);
    float lace = smoothstep(.08,.59, .5*band.y + .5*thread.r - t*.15);
    float available = mix(1.,flow,surge);
    // Gravity stretches the UVs from the spring to the pool. Bias the
    // turbulent front behind its centre so the first splash meets the water.
    float head = front-t - .041*(1.-coarse.y) - .055*edge +
                 .015*(thread.g-.5) + .011*(drag.g-.5);
    float fill = mix(1.,smoothstep(-.008,.04,head+smoothstep(.89,1.,front)*.144),surge);
    float lead = surge*(1.-smoothstep(.02,.12,head))*(1.-smoothstep(.94,1.,front));
    float froth = smoothstep(.26,.86,.53*broken+.31*coarse.b+.23*t+.41*lead);
    vec3 body = mix(vec3(.005,.08,.115),vec3(.04,.43,.46),coarse.b);
    vec3 foam = mix(vec3(.4,.68,.79),vec3(1.4,1.42,1.23),
                    clamp(.12+.45*thread.w+.46*band.y+.21*surge,0.,1.));
    vec3 col = mix(body,foam,froth);
    col *= .17 + .48*coarse.y + .58*band.w + .41*thread.r;
    col += vec3(1.5,1.31,1.12) * (.21 + .47*thread.x)*lead;
    col += vec3(1.42,1.31,.94)*smoothstep(.72,.93,.43*fine.r+.35*thread.w+.22*band.g);
    float alpha = available * fill * density * (.6 + .37*lace) * strand.z;
    alpha *= 1.-smoothstep(.86,1.,abs(x*2.-1.));
    // Churned water across the broad overflow catches the light only
    // at the crests of the folds and in the tumbling head.
    float crease = smoothstep(.16,.72,.52*drag.y+.36*coarse.g+.12*thread.z);
    float air = smoothstep(.33,.79,.38*broken+.21*band.r+.26*coarse.x+
        .14*drag.z+.21*lead+.18*thread.b-.23*(1.-crease));
    vec3 deep = mix(vec3(.006,.049,.071),vec3(.041,.42,.47),crease);
    vec3 churning = mix(deep,vec3(.76,1.,.98),air);
    churning *= .48 + .46*coarse.y + .29*thread.w;
    churning += vec3(1.17,1.37,1.21) * smoothstep(.62,.86,
        .31*thread.x+.17*band.a+.25*fine.b+.19*drag.x+.13*lead);
    col=mix(col,churning,surge);
    gl_FragColor = vec4(col,alpha);
  `,
  );
}

export function sprayMaterial(uniforms) {
  return surface(
    'Impact foam and drifting spray',
    uniforms,
    /* glsl */ `
    float seed = ribbon.w;
    float phase = fract(seed + clock*.215);
    float size = ribbon.x;
    if (ribbon.z>1.5) {
      world+=(crest-source);
      world.y+=(.5-phase)*32.;
      world.z+=phase*18.;
      mvPosition=modelViewMatrix * vec4(world,1.);
      mvPosition.xy+=uv*size*vec2(1.,ribbon.z>2.5?2.2:1.);
      strand.x=sin(phase*3.1415926);
    } else if (ribbon.z < .5) {
      world.y += phase*phase*size*1.58;
      world.xz += vec2(sin(seed*53.), cos(seed*71.))*phase*size*.95;
      mvPosition = modelViewMatrix * vec4(world,1.);
      mvPosition.xy += uv * size * (.64+.92*phase);
      strand.x = sin(phase*3.1415926);
    } else {
      mvPosition = modelViewMatrix * vec4(position+vec3(uv.x,0.,uv.y)*size,1.);
    }
  `,
    /* glsl */ `
    float spark = strand.w;
    vec2 p = coord*vec2(3.9,2.2)+spark*40.;
    vec4 bubble = field(p+vec2(0.,clock*.44));
    vec4 fine = field(5.*p+vec2(clock,-clock)*1.05);
    float r = length(coord) + .45*(bubble.r-.5)+ .13*(fine.r-.5);
    float edge = 1.-smoothstep(.15,.99,r);
    float blow = mix(1.,splash,strand.y);
    float alpha = edge * strand.x * (.11+.31*bubble.a) * (.66+.38*fine.g);
    if(strand.z>1.5){
      blow=flow*(1.-smoothstep(.89,1.,front));
      if(strand.z>2.5) alpha=edge*strand.x;
    } else if (strand.z > .5) {
      float ring = .5+.5*cos(r*31.-clock*4.+.75*bubble.r);
      alpha = edge * smoothstep(.29,.7, .41*bubble.b+.39*fine.r+.23*ring);
    }
    gl_FragColor = vec4(vec3(.69,.91,.91)*(1.13-.41*bubble.b),alpha*blow);
  `,
  );
}
