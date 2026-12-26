import * as T from 'three';
import {
  appendShaderPatch,
  replaceShader,
} from '../../../renderer/shader-patch.js';

export const ROCK = 1,
  TIMBER = 2,
  WINDOW = 3,
  PANEL = 4,
  RAIL = 5,
  GLASS = 6,
  BANNER = 7,
  LIGHT = 8,
  COAT = 9,
  HOOD = 10,
  SNOW = 11;

// Wood siding, masonry and slats use metres. Window rows and banners use
// whole bays instead. Resolve the joinery to its average before it aliases.
const finishes = /* glsl */ `
varying vec3 vLodge;
float lodgeHash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.107, .119, .133));
  q += dot(q, q.zxy + 37.6);
  return fract((q.x + q.y) * q.z);
}
float joinery(vec2 uv,vec2 px,vec2 width) {
  vec2 t=abs(fract(uv)-.5), f=max(.5*px,vec2(.0001));
  vec2 g=mix(smoothstep(.5-width-f,.5-width+f,t),width*2.,smoothstep(.22,.75,px));
  return max(g.x,g.y);
}
void decorateLodge(inout vec3 paint,inout float roughness,inout vec3 glow) {
  vec2 uv=vLodge.xy;
  float kind=vLodge.z;
  vec2 px=fwidth(uv);
  if(kind < .5) return;
  if(kind < 1.5) {
    vec2 stone=uv*vec2(.82,1.85);
    stone.x+=.5*mod(floor(stone.y),2.);
    float joint=joinery(stone,px*vec2(.82,1.85),vec2(.016,.035));
    paint*=mix(.68+.59*lodgeHash(floor(stone))-.38*joint, .91, smoothstep(.12,.43,px.y));
  } else if(kind < 2.5) {
    float t=uv.y*3.8;
    float cut=joinery(vec2(.5,t),3.8*px,vec2(0.,.05));
    float knot=sin(uv.y*61.+3.*sin(uv.x+uv.y*6.));
    paint*=mix(.89+.32*lodgeHash(vec2(floor(t),26.))+.075*knot-.51*cut,1.,smoothstep(.041,.19,px.y));
  } else if(kind < 3.5 || (kind > 5.5 && kind < 6.5)) {
    vec2 p=abs(fract(uv)-.5);
    float curtains=lodgeHash(floor(uv)+paint.xy*17.);
    float lit=step(.84,curtains);
    bool cabin=kind<3.5;
    float mullions=joinery(uv*vec2(4.,2.),px*vec2(4.,2.),vec2(.031,.02));
    vec2 frame=cabin?vec2(.247,.19):vec2(.032,.049);
    float sill=joinery(uv,px,frame);
    float glass=1.-sill;
    float reveal=joinery(uv,px,frame+.033);
    vec3 sky=mix(vec3(.018,.031,.043),vec3(.14,.23,.31),smoothstep(.18,.72,fract(uv.y)));
    // Dark valances, reflected roof lines and a few warmly occupied rooms.
    float lower=smoothstep(.02,.4,fract(uv.y));
    float upper=smoothstep(.01,.35,1.-fract(uv.y));
    sky*=.77+.23*smoothstep(.33,.39,.9*fract(uv.y)+.12*sin(uv.x*3.1));
    vec3 source=cabin?mix(vec3(.013,.023,.039),sky,.44):sky*1.5;
    source=mix(source,vec3(.22,.096,.042),lit);
    source*=1.-.75*max(mullions,reveal);
    paint=mix(paint,source,glass);
    if(cabin) {
      float shutter=joinery(uv,px,vec2(.085,.16));
      float groove=joinery(uv*vec2(1.,11.),px*vec2(1.,11.),vec2(.1,.07));
      paint*=1.-.7*sill*(1.-shutter)*(.82+.39*groove);
      float grain=sin(uv.y*77.+.43*sin(uv.x*9.));
      paint*=1.+sill*.09*grain*(1.-smoothstep(.008,.04,px.y));
    } else {
      paint*=.74+.26*lower;
    }
    paint*=.59+.41*upper;
    if(cabin){
      paint*=.79+.21*lower;
    }
    roughness=mix(.83,.29,glass);
    glow+=vec3(.94,.40,.109)*lit*glass*(1.-max(reveal,mullions))*(1.-p.y);
  } else if(kind < 4.5) {
    float joint=joinery(uv*vec2(.31,.54),px*vec2(.31,.54),vec2(.012,.022));
    paint*=1.-.43*joint;
    roughness=.48;
  } else if(kind < 5.5) {
    float slot=joinery(uv*vec2(4.,1.),px*vec2(4.,1.),vec2(.104,.067));
    paint*=1.-.76*slot;
  } else if(kind < 7.5) {
    vec2 d=abs(uv-vec2(.5,.68));
    float emblem=min(max(d.x-.105,d.y-.086),max(d.x-.276,d.y-.033));
    paint=mix(paint,vec3(.98),1.-smoothstep(-.004,.004,emblem));
    paint*=.97+.113*sin(uv.x*11.7+uv.y*1.1)+.032*sin(uv.x*28.+uv.y*1.9);
    glow+=paint*.16;
  } else if(kind<8.5) glow+=paint*1.8;
  else if(kind<9.5) {
    paint=mix(vec3(.017,.023,.034),paint,smoothstep(.33,.48,uv.y));
    paint*=.44+.6*uv.y;
  } else if(kind<10.5) {
    vec3 face=mix(vec3(.51,.26,.14),vec3(.075,.061,.072),smoothstep(.25,.4,uv.y));
    paint=mix(face,paint,smoothstep(.44,.56,uv.y));
  } else {
    vec2 p=uv*1.2;
    float ripple=sin(2.2*p.x+sin(p.y*.7))*.31+.21*cos(p.x*.78-p.y)+.14*sin(8.2*p.y+.55*sin(p.x*.9));
    paint*=1.+.117*ripple;
    roughness=.74;
  }
}
`;

export function lodgeMaterial() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.name = 'Alpine Rush / stained larch, granite and glazing';
  return appendShaderPatch(m, '/alpine-lodges', (shader) => {
    shader.vertexShader =
      'attribute vec3 lodge; varying vec3 vLodge;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvLodge=vec3(lodge.xy/128.,lodge.z);',
      );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <common>',
      '#include <common>\n' + finishes,
    );
    shader.fragmentShader = replaceShader(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\ndecorateLodge(diffuseColor.rgb,roughnessFactor,totalEmissiveRadiance);',
    );
  });
}

// Districts share one material and a single draw range. Silhouettes, windows
// and flags stay visible after narrow trim and individual spectators fade.
export function district() {
  const p = [],
    n = [],
    c = [],
    surface = [],
    main = [],
    details = [];
  const color = new T.Color(),
    a = new T.Vector3(),
    b = new T.Vector3();
  let index = main,
    site,
    cs,
    sn;
  function place(lot, turn = 0) {
    site = lot;
    cs = Math.cos(site.yaw + turn);
    sn = Math.sin(site.yaw + turn);
  }
  function detail(build) {
    index = details;
    build();
    index = main;
  }
  function face(A, B, C, D, paint, type = 0, w = 1, h = 1, offset = 0) {
    a.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
    b.set(C[0] - A[0], C[1] - A[1], C[2] - A[2]);
    a.cross(b).normalize();
    const nx = Math.round((cs * a.x + sn * a.z) * 127),
      ny = Math.round(a.y * 127),
      nz = Math.round((cs * a.z - sn * a.x) * 127);
    const start = p.length / 3;
    color.setHex(paint);
    const r = Math.round(color.r * 255),
      g = Math.round(color.g * 255),
      blue = Math.round(color.b * 255);
    function add([x, y, z], u, v) {
      p.push(site.x + x * cs + z * sn, site.y + y, site.z + z * cs - x * sn);
      n.push(nx, ny, nz);
      c.push(r, g, blue);
      surface.push(Math.round(128 * (offset + u)), Math.round(128 * v), type);
    }
    add(A, 0, 0);
    add(B, w, 0);
    add(C, w, h);
    index.push(start, start + 1, start + 2);
    if (D) {
      add(D, 0, h);
      index.push(start, start + 2, start + 3);
    }
  }
  // Horizontal centres, elevation of the underside.
  function box(x, y, z, w, h, d, paint, type = 0) {
    const l = x - w / 2,
      r = x + w / 2,
      f = z + d / 2,
      k = z - d / 2,
      t = y + h;
    face([l, y, f], [r, y, f], [r, t, f], [l, t, f], paint, type, w, h);
    face([r, y, k], [l, y, k], [l, t, k], [r, t, k], paint, type, w, h);
    face([r, y, f], [r, y, k], [r, t, k], [r, t, f], paint, type, d, h);
    face([l, y, k], [l, y, f], [l, t, f], [l, t, k], paint, type, d, h);
    face([l, t, f], [r, t, f], [r, t, k], [l, t, k], paint);
    face([l, y, k], [r, y, k], [r, y, f], [l, y, f], paint);
  }
  function mesh(material, name) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    geo.setAttribute('normal', new T.Int8BufferAttribute(n, 3, true));
    geo.setAttribute('color', new T.Uint8BufferAttribute(c, 3, true));
    geo.setAttribute('lodge', new T.Int16BufferAttribute(surface, 3));
    geo.setIndex(main.concat(details));
    geo.computeBoundingBox();
    const node = new T.Mesh(geo, material);
    node.name = name;
    node.userData.mainCount = main.length;
    node.castShadow = node.receiveShadow = true;
    node.matrixAutoUpdate = false;
    return node;
  }
  return { place, face, box, detail, mesh };
}
