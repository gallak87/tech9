import * as T from 'three';
import { cometVariation as variation } from './variation.js';

// Seamless noise and Voronoi distance in a single mip chain. The solid's
// coordinates determine the bedding, even on the back of the inverted vault.
export function createCometMineralMap() {
  const size = 512,
    pixels = new Uint8Array(size * size * 4);
  function value(x, z, n) {
    const u = x * n,
      v = z * n,
      i = Math.floor(u),
      j = Math.floor(v);
    const s = u - i,
      t = v - j;
    const ix = (i + 1) % n,
      iz = (j + 1) % n;
    const a = variation(i + j * n),
      b = variation(ix + j * n),
      c = variation(i + iz * n),
      d = variation(ix + iz * n);
    return (a + (b - a) * s) * (1 - t) + (c + (d - c) * s) * t;
  }
  for (let j = 0, k = 0; j < size; j++)
    for (let i = 0; i < size; i++, k += 4) {
      const x = i / size,
        z = j / size;
      let a = 4,
        b = 4;
      const u = x * 13,
        v = z * 13;
      for (let r = Math.floor(u) - 1; r <= Math.floor(u) + 1; r++)
        for (let q = Math.floor(v) - 1; q <= Math.floor(v) + 1; q++) {
          const id = ((r + 13) % 13) + 13 * ((q + 13) % 13);
          const d =
            (u - r - variation(id)) ** 2 + (v - q - variation(id + 175)) ** 2;
          if (d < a) {
            b = a;
            a = d;
          } else if (d < b) b = d;
        }
      let grain = 0,
        weight = 0;
      for (let n = 4; n <= 512; n *= 2) {
        const w = (4 / n) ** 0.55;
        weight += w;
        grain += w * value(x, z, n);
      }
      pixels[k] = Math.min(
        255,
        Math.max(0, 128 + 382 * (grain / weight - 0.5)),
      );
      pixels[k + 1] = Math.min(255, 320 * (Math.sqrt(b) - Math.sqrt(a)));
      pixels[k + 2] = Math.round(value(x, z, 128) * 255);
      pixels[k + 3] = Math.round(value(x, z, 32) * 255);
    }
  const map = new T.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = map.needsUpdate = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  return map;
}

export function createCometIce(map, sun, fragment = false) {
  return new T.ShaderMaterial({
    name: 'Glasswake / carbon seams and blue fracture ice',
    uniforms: { stone: { value: map }, key: { value: sun } },
    defines: fragment ? { SHARD: 1 } : {},
    vertexShader: `
      varying vec3 W,N,local; varying float oc,light;
      #ifndef SHARD
        attribute float sunlight, exposure;
      #endif
      void main(){
        vec4 p=vec4(position,1.);
        N=normal;
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
          mat3 B=mat3(instanceMatrix);
          N=B*(normal/vec3(dot(B[0],B[0]),dot(B[1],B[1]),dot(B[2],B[2])));
        #endif
        W=(modelMatrix*p).xyz;
        local=position;
        N=mat3(modelMatrix)*N;
        #ifdef SHARD
          oc=.65;light=1.;
        #else
          oc=exposure;
          light=sunlight;
        #endif
        gl_Position=projectionMatrix*viewMatrix*vec4(W,1.);
      }`,
    fragmentShader: `
      uniform sampler2D stone;uniform vec3 key;
      varying vec3 W,N,local; varying float oc,light;

      // Use the smooth rock normal for all three projections so a change of
      // face cannot change the pattern at a boundary. No dependent fine UV
      // warping: a fault should stay in the same place at every mip level.
      vec4 iceField(vec3 p,vec3 w) {
        return texture2D(stone,p.zy)*w.x+
               texture2D(stone,p.xz)*w.y+
               texture2D(stone,p.xy)*w.z;
      }

      void main(){
        vec3 V=cameraPosition-W;
        float range=length(V);V/=max(.01,range);
        vec3 n=normalize(N);
        vec3 weights=n*n;
        weights*=weights;
        weights/=dot(weights,vec3(1.));
        #ifdef SHARD
          // Ice inclusions must rotate with their parent fragment.
          vec3 p=local*.58;
          p.xz=mat2(.8,.6,-.6,.8)*p.xz;
          p.y+=.12*sin(6.1*p.x+2.4*p.z)+.084*cos(9.3*p.y-3.7*p.z);
          weights=vec3(.34,.28,.38);
        #else
          vec3 p=local*.0037;
        #endif
        vec4 block=iceField(p*3.65+vec3(.38,.32,.13),weights);
        vec4 bed=iceField(p+.026*(block.r-.5)+.004*(block.a-.5),weights);
        vec4 grit=iceField(p*19.45,weights);
        float ao=smoothstep(.15,.78,oc);

        // Long dipping beds survive the side-to-side change of slope.
        // The narrow blue snow layers follow the same fold as the ore.
        float h=dot(p,vec3(.21,1.,.29))+.14*sin(p.x*1.19+p.z*.61)
          +.052*sin(p.x*3.53-p.z*1.12)+.143*(bed.r-.5)+.022*block.r;
        float soft=min(.24,fwidth(h)*1.45);
        float cut=abs(fract(h*1.31+.37)-.5);
        float carbon=1.-smoothstep(.067-soft,.108+soft,cut+.04*(block.r-.5));
        float shale=smoothstep(.55,.72,.66*bed.r+.21*block.r+.22*(1.-ao)+.14*bed.a);
        carbon=max(carbon*.94,shale);
        float line=abs(fract(10.2*h+.31*bed.r)-.5);
        float shelf=(1.-smoothstep(.013,.095+8.*soft,line))*(1.-smoothstep(.004,.045,soft));
        float snow=smoothstep(.35,.68,n.y+.37*(bed.r-.5)+.20*(block.r-.5)+.13*(grit.r-.5)-.14*(1.-light));
        // Wind strips the crest back to blue glass along each fault.
        float crust=.55*bed.r+.49*block.r+.22*grit.r-.18*carbon;
        snow*=.09+.88*smoothstep(.37,.82,crust);
        #ifdef SHARD
          snow*=.24+.63*smoothstep(.22,.81,bed.r);
        #endif
        float fracture=min(bed.g,block.g+.034);
        float seam=1.-smoothstep(.013,.084,fracture);
        float glint=1.-smoothstep(.006,.041,fracture);
        float mineral=clamp(.49*bed.r+.36*block.r+.21*grit.r+.13*sin(36.*h+1.7*block.r),0.,1.);
        vec3 ice=mix(vec3(.003,.028,.105),vec3(.042,.37,.56),mineral*mineral);
        vec3 ore=mix(vec3(.004,.006,.016),vec3(.074,.069,.074),block.r*grit.a);
        vec3 rock=mix(ice,ore,carbon);
        rock*=.73+.19*grit.b+.16*block.a+.28*grit.r+.28*shelf;
        rock*=1.-.59*seam;
        rock=mix(rock,vec3(.64,.815,.94)*(.52+.24*block.a+.32*grit.r),snow);

        // Sheared faces catch the sun, with blue diffusion on the dark side.
        vec3 face=normalize(cross(dFdx(W),dFdy(W)));
        float rough=.35*(1.-snow*.62);
        vec3 micro=grit.rab-.5;
        n=normalize(mix(n,face,.28)+rough*(micro*.57+(block.abr-.5)*.52));
        float sun=clamp(dot(n,key),0.,1.);
        float edge=pow(max(0.,1.-abs(dot(n,V))),3.);
        float cutLight=(1.-carbon)*(1.-snow);
        vec3 sky=vec3(.125,.249,.577)*(.31+.89*ao);
        vec3 solar=vec3(2.6,1.875,1.36)*light*sun;
        vec3 c=rock*(sky+solar);
        float diffusion=(.28+mineral*.81)*(.24+.85*ao);
        c+=vec3(.004,.105,.216)*cutLight*diffusion*(.52+.81*edge+.62*shelf);
        c+=vec3(.045,.48,.65)*cutLight*(glint+.16*seam)*(.23+.83*block.r)*(.34+.62*ao);
        c+=vec3(.13,.36,.59)*edge*(.055+.26*cutLight)*ao;
        c+=vec3(1.,.81,.63)*pow(max(dot(n,normalize(V+key)),0.),42.)*light*(.04+.86*cutLight);
        #ifdef SHARD
          float cleavage=smoothstep(.495,.52,local.x);
          c*=.8+.48*bed.r+.27*grit.a;
          c=mix(c*.49,vec3(.016,.091,.18)*(.31+.84*mineral+sun)+c*.44,cleavage);
        #endif
        c=mix(c,vec3(.018,.052,.127),1.-exp(-.00065*range));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
