import * as T from 'three';
import { NACRE_SKY_YAW } from '../environment/atmosphere.js';

export const firstGill = 14;
export const gillPitch = 23;

// The coat displaces a reflection many metres away. Smooth both the values
// and the slopes across each knot, including where the film tile repeats.
function filmField(width, height) {
  let seed = 7921;
  const knots = Uint8Array.from({ length: width * height * 2 }, () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed >>> 24;
  });
  const at = (x, y, axis) =>
    knots[2 * ((y % height) * width + (x % width)) + axis];
  const { lerp, smootherstep } = T.MathUtils;
  return (u, v, axis) => {
    const x = Math.floor(u),
      y = Math.floor(v);
    const t = smootherstep(u - x, 0, 1);
    return Math.round(
      lerp(
        lerp(at(x, y, axis), at(x + 1, y, axis), t),
        lerp(at(x, y + 1, axis), at(x + 1, y + 1, axis), t),
        smootherstep(v - y, 0, 1),
      ),
    );
  };
}

// Store signed distance to the actual outer and inner gill contours in
// red. A binary mask showed its texel steps when magnified at grazing angles.
function gillProfile(contours) {
  const segments = [];
  for (const k of [0, 2]) {
    contours.forEach((a, i) => {
      const b = contours[(i + 1) % contours.length];
      const z = a[k],
        y = a[k + 1],
        dz = b[k] - z,
        dy = b[k + 1] - y;
      segments.push({ z, y, dz, dy, inv: 1 / (dz * dz + dy * dy) });
    });
  }
  return (z, y) => {
    let inside = false,
      nearest = 1;
    for (const edge of segments) {
      const x = z - edge.z,
        h = y - edge.y;
      const crosses = h < 0 !== h < edge.dy;
      if (crosses && x < (edge.dz * h) / edge.dy) inside = !inside;
      const t = T.MathUtils.clamp((x * edge.dz + h * edge.dy) * edge.inv, 0, 1);
      const ex = x - t * edge.dz,
        ey = h - t * edge.dy;
      nearest = Math.min(nearest, ex * ex + ey * ey);
    }
    // Saturate 35 cm either side of the boundary, leaving a dry border.
    const d = Math.min(0.5, Math.sqrt(nearest) / 0.7);
    return Math.round(255 * (inside ? 0.5 + d : 0.5 - d));
  };
}

// The rails face inward in matched pairs. Blue indexes installed heights,
// including empty jump slots. Green and alpha are independent film slopes.
export function createRailMap(contours, fins, beacons) {
  const width = 512,
    height = 64;
  const pixels = new Uint8Array(width * height * 4);
  const film = filmField(width / 4, height / 4);
  const profile = gillProfile(contours);
  for (let row = 0; row < height; row++) {
    const y = ((row + 0.5) * 8) / height - 1.25;
    for (let col = 0; col < width; col++) {
      const z = ((col + 0.5) * 14) / width - 5;
      const i = (row * width + col) * 4;
      pixels[i] = profile(z, y);
      pixels[i + 1] = film(col / 4, row / 4, 0);
      pixels[i + 3] = film(col / 4, row / 4, 1);
    }
  }
  for (const fin of fins) {
    const slot = (fin.distance - firstGill) / gillPitch;
    pixels[slot * 4 + 2] = Math.round(fin.scale[1] * 255);
  }
  // The remaining blue rows store the paired amber markers at three samples
  // per metre. Pack their elevation and signed longitudinal distance in a byte.
  for (const { distance, scale } of beacons) {
    const center = Math.round(distance * 3);
    for (let d = -6; d <= 6; d++) {
      pixels[(width + center + d) * 4 + 2] =
        Math.round(scale[1] * 2) * 16 + d + 7;
    }
  }
  const texture = new T.DataTexture(pixels, width, height);
  texture.name = 'Nacre / rail elevation and wet film';
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export const wetCoat = `
  // Resolve the reflected ray in the moving, banked road frame. The smooth
  // coat normal is independent of the aggregate normal below the varnish.
  vec3 up = normalize(nacreUp);
  vec2 dx = dFdx(nacreMetric), dy = dFdy(nacreMetric);
  // Take differences in eye space to retain precision on distant reaches.
  vec3 alongView = dFdx(vViewPosition)*dy.x - dFdy(vViewPosition)*dx.x;
  vec3 along = vec3(vec4(alongView,0.)*viewMatrix) * sign(dx.x*dy.y - dy.x*dx.y);
  along -= up*dot(along,up);
  along *= inversesqrt(max(1.e-15, dot(along,along)));
  vec3 across = cross(up, along);
  vec2 runoff = texture2D(nacreRail, nacreMetric * vec2(.061,.174)).ga - .5;
  vec2 grainUV = mat2(.96,.28,-.28,.96) * nacreMetric;
  vec2 grain = texture2D(nacreRail, grainUV * vec2(.29,.89)).ag - .5;
  vec2 film = (runoff*.009 + grain*.0028) * (1. - .58 * depthBlend);
  vec3 viewRay = normalize(nacreWorld - cameraPosition);
  vec3 ray = reflect(viewRay, normalize(up + across*film.x + along*film.y));
  float angle = 1. - clamp(abs(dot(viewRay,up)),0.,1.);
  float fresnel = angle * angle * angle;
  float blur = 1.85 + 1.45*(1. - fresnel) + .35*runoff.x;
  vec3 mirror = vec3(.035,.14,.21);
  #ifdef NACRE_SKY_MAP
    vec2 skyUV = vec2(atan(ray.z,ray.x)/6.28318530718+${NACRE_SKY_YAW},
                      asin(clamp(ray.y,-1.,1.))/3.14159265+.5);
    mirror = textureLod(nacreSky, skyUV, blur).rgb;
  #endif
  // Underwater the overhead swell replaces the open sky.
  vec3 canopy = mix(vec3(.005,.025,.063), vec3(.045,.21,.32),
                    smoothstep(.01,.54,ray.y) * (.48+.52*sun.x));
  mirror = mix(mirror, canopy, depthBlend);

  // Project to the nearest rail in unrolled metres. Fade distant hits before
  // curvature or a change of bank makes this local approximation unreliable.
  float side = dot(ray,across);
  float x = nacreMetric.x * sign(side);
  float run = dot(ray,along) / max(.001,abs(side));
  float rise = dot(ray,up) / max(.001,abs(side));
  float travel = nacreRailX - x;
  float hit = mod(nacreMetric.y + run*travel,nacreLength) - ${firstGill}.;
  float bay = clamp(floor(hit/${gillPitch}. + .5),0.,511.);
  float scaleY = texelFetch(nacreRail,ivec2(int(bay),0),0).b;
  float z = hit - bay*${gillPitch}.;
  float h = (rise*travel - 1.04) / max(.4,scaleY);
  float reach = (1.-smoothstep(23.,54.,abs(run*travel))) * step(.1,scaleY);
  vec2 elevation = (vec2(z,h)+vec2(5.,1.25))/vec2(14.,8.);
  float contour = textureLod(nacreRail,clamp(elevation,0.,1.),0.).r;
  float softness = min(.49,.18+.006*abs(run*travel)+.64*footprint);
  float fin = smoothstep(.5-softness,.5+softness,contour)*reach;
  float rimLight = smoothstep(.08,.46,h) * (1. - .71*smoothstep(.38,.93,fin));
  vec3 pearl = mix(vec3(.46,.52,.55),vec3(.11,.21,.26)*(.43+.98*sun.x),depthBlend);
  mirror = mix(mirror,pearl*(.43+rimLight),fin);

  // The curb and the continuous dark footing tie each image to the edge.
  float footing = 1.-smoothstep(.57,.96,travel*rise);
  mirror = mix(mirror,vec3(.006,.024,.034),footing*.87);
  float lip = 1.-smoothstep(.085,.23,abs((travel-.91)*rise-.36));
  mirror += vec3(.026,.11,.125)*lip;

  // The lamp sits on the inner wall of the shoe, ahead of the fin plane.
  float shoeZ = z - run*.92;
  float shoeY = rise*(travel-.92);
  float shoe = (1.-smoothstep(2.9,3.4,abs(shoeZ+.61)))
             * (1.-smoothstep(.84,1.2,shoeY))*reach;
  float led = (1.-smoothstep(1.68,2.16,abs(shoeZ+.75)))
             * (1.-smoothstep(.05,.23,abs(shoeY-.75)))*reach;
  mirror = mix(mirror,vec3(.016,.043,.061),shoe) + vec3(.46,1.24,1.45)*led;
  float station = mod(nacreMetric.y + run*(travel+.48),nacreLength);
  int address = clamp(int(station*3.+.5),0,32255);
  float mark = floor(.5 + 255.*texelFetch(nacreRail,ivec2(address%512,1+address/512),0).b);
  if (mark > 0. && abs(run*travel)<54.) {
    float lensY = (rise*(travel+.48)-.36) / (.5*floor(mark/16.));
    float lensZ = (mod(mark,16.)-7.)/3. + station - float(address)/3.;
    float lamp = (1.-smoothstep(.51,1.25,abs(lensZ+.22)))
               * smoothstep(.1,.28,lensY)*(1.-smoothstep(.85,1.,lensY));
    float panes = .56+.44*smoothstep(-.42,.44,cos((lensY-.29)*28.));
    mirror += vec3(.94,.42,.062)*lamp*panes*(1.-smoothstep(12.,39.,abs(run*travel)));
  }
  // Compress bright cloud openings before the panel seams lose contrast.
  mirror /= 1. + .65*max(0.,max(mirror.r,mirror.b)-.32);
  float sheen = (.19+.47*fresnel+runoff.y*.097+grain.x*.069)*(1.-.39*panelRim);
  outgoingLight = mix(outgoingLight, mirror, sheen);
`;
