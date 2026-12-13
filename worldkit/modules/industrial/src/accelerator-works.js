// Manufactured cladding at metre scale. The projection follows the dominant
// plane of each casting, including unwrapped and instanced panels with no UVs.
export function bindAcceleratorHousing(material, { ceramic = false } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 worksPosition;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 body=vec4(transformed,1.);
        #ifdef USE_BATCHING
          body=batchingMatrix*body;
        #endif
        #ifdef USE_INSTANCING
          body=instanceMatrix*body;
        #endif
        worksPosition=(modelMatrix*body).xyz;`,
      );
    shader.fragmentShader =
      `
      varying vec3 worksPosition;
      float mill(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float scuff(vec2 p){
        vec2 i=floor(p),v=fract(p);
        v=v*v*(3.-2.*v);
        return mix(mix(mill(i),mill(i+vec2(1.,0.)),v.x),
                   mix(mill(i+vec2(0.,1.)),mill(i+1.),v.x),v.y);
      }
      float routed(float r,float d,float w){
        return clamp(.5+(r-d)/w,0.,min(1.,2.*r/w));
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      vec3 nWork=abs(cross(dFdx(worksPosition),dFdy(worksPosition)));
      vec2 metres=nWork.y>max(nWork.x,nWork.z)?worksPosition.xz:
                   (nWork.x>nWork.z?worksPosition.zy:worksPosition.xy);
      vec2 span=vec2(${ceramic ? '9.6,4.8' : '6.4,3.2'});
      vec2 panel=metres/span;
      vec2 edge=(.5-abs(fract(panel)-.5))*span;
      float footprint=max(.004,max(length(dFdx(worksPosition)),length(dFdy(worksPosition))));
      float nearby=1.-smoothstep(.42,2.7,footprint);
      float gap=min(edge.x,edge.y);
      float seam=routed(.046,gap,footprint);
      float lip=routed(.036,abs(gap-.114),footprint);
      float fitting=length(edge-vec2(.34,.29));
      float recess=routed(.119,fitting,footprint);
      float cap=routed(.064,fitting,footprint);
      float oxide=scuff(metres*vec2(.72,.094));
      float pits=scuff(metres*2.4);
      float leak=smoothstep(.42,.91,oxide)*(.35+.65*exp(-edge.y*2.));
      float grain=(pits-.5)*(1.-smoothstep(.12,.5,footprint));
      float plate=mill(floor(panel))-.5;
      diffuseColor.rgb*=1.+nearby*(plate*.14+grain*.18+lip*.22-.66*seam-.8*recess+.6*cap-.15*exp(-gap*3.));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.79,.69,.57),leak*nearby);
      diffuseColor.rgb*=.87+.21*scuff(metres*.047);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+nearby*(.19*leak+.11*plate+.07*grain-.18*cap),.29,1.);
    `,
        );
  };
  material.customProgramCacheKey = () =>
    'worldkit-accelerator-housing-v1-' + ceramic;
  material.needsUpdate = true;
}

// The mounting shoe, optics and cable path share a single local frame.
// A consumer can feed these primitives into its static geometry and solids.
export function buildFloodlightHead(box) {
  box('dark', 0, -0.6, 0, 4.8, 1.2, 6.6);
  box('metal', 0, -0.2, 0, 5.2, 0.4, 7);
  box('lens', 0, -1.31, 0, 4.1, 0.22, 5.8);
  // Two raked braces meet the inner reflector hood at its rear and front.
  for (const side of [-1, 1]) {
    box('metal', 1.86, -2.06, side * 0.75 - 1.1, 0.47, 3.38, 0.48, 0.56);
    box('dark', 1.35, -1.23, side * 0.75 - 1.1, 1.14, 0.59, 0.68);
    box('dark', 2.66, -3.35, side * 0.75 - 1.1, 1.42, 0.84, 0.73);
    box('metal', 2.69, -3.34, side * 1.18 - 1.1, 0.56, 0.53, 0.21);
    box('dark', 2.13, -6.4, side * 0.63 - 1.1, 0.36, 6.4, 0.44);
    box('metal', 2.02, -6.45, side * 0.63 - 1.1, 0.24, 5.8, 0.18);
    box('dark', 1.12, -10.59, side * 0.67 - 1.1, 0.23, 2.3, 0.6);
  }
  box('dark', 2.7, -9.62, -1.1, 3.39, 0.6, 3.81);
  box('ceramic', 2.7, -9.1, -1.1, 2.58, 0.46, 3.19);
  box('dark', -2.55, -0.85, 0, 0.18, 0.8, 5.9);
  for (const z of [-2.25, 0, 2.25])
    box('metal', -2.65, -0.83, z, 0.18, 0.66, 0.25);
  box('metal', 0, 0.21, 0, 2.3, 0.5, 5.5);
  for (const side of [-1, 1]) {
    box('ceramic', side * 2.36, -0.88, 0, 0.45, 1.34, 6.78);
    box('dark', side * 1.58, 0.12, 0, 0.76, 0.31, 5.92);
    box('metal', 0, -0.79, side * 3.33, 4.28, 0.86, 0.32);
    box('dark', 0, -0.76, side * 3.52, 3.73, 0.54, 0.14);
    box('ceramic', side * 1.65, -0.64, side * 3.63, 0.39, 0.76, 0.23);
  }
  for (let i = -2; i <= 2; i++)
    box('dark', 0, 0.47, i * 1.08, 2.03, 0.22, 0.52);
}

// A recessed maintenance gallery. Tie the horizontal coolant runs into the
// outer wall piers and keep the luminaires in armoured ceiling pockets.
export function buildAcceleratorGallery(box) {
  for (const side of [-1, 1]) {
    const wall = (key, x, y, z, w, h, d) => box(key, side * x, y, z, w, h, d);
    wall('graphite', 46.3, 12, 0, 2.6, 19, 80);
    for (const y of [6, 10, 14]) {
      wall(y === 10 ? 'red' : 'metal', 44.9, y, 0, 1.9, 1.7, 80);
      for (const z of [-31, -9, 13, 35])
        wall('cream', 44.9, y, z, 2.52, 2.7, 2.4);
    }
    wall('metal', 44.8, 20, 0, 5.6, 1.7, 80);
    wall('red', 42.5, 22.7, 0, 0.45, 0.55, 80);
    for (let i = -38; i < 40; i += 7.6)
      wall('red', 42.5, 21.6, i, 0.46, 2.55, 0.42);
    for (const z of [-31, -9, 13, 35]) {
      wall('graphite', 32, 40.5, z, 19, 2, 5.3);
      wall('cream', 32, 39.4, z, 15.8, 1, 4.2);
      wall('amber', 32, 38.73, z, 13.5, 0.55, 2.1);
      wall('red', 45.1, 29, z, 2.7, 8.5, 4.7);
      wall('metal', 43.5, 29, z, 1.1, 5.6, 3.1);
    }
    for (const x of [6, 14]) {
      wall('metal', x, 41.3, 0, 3.7, 1.7, 80);
      wall('graphite', x, 40.73, 0, 2.3, 0.85, 80);
    }
    wall('amber', 47.3, 1, 0, 0.8, 0.56, 77);
  }
}

// A bridge of control rooms, accessible catwalks and rooftop aerials on a
// process building. Coordinates are local to the centre of the receiver plant.
export function buildReceiverBridge(box) {
  box('graphite', 0, 119, -194, 171, 18, 14);
  box('cream', 0, 128, -195, 183, 3, 17);
  box('metal', 0, 110, -199, 183, 3, 14);
  for (let i = -8; i <= 8; i++) {
    box('metal', i * 10, 119, -201, 1.2, 17, 2.6);
    box(i % 4 === 1 ? 'metal' : 'amber', i * 10, 121, -201.22, 8, 1.6, 0.7);
    box('red', i * 10, 113, -205, 0.62, 4, 0.62);
  }
  box('red', 0, 115, -205, 172, 0.66, 0.65);
  for (const x of [-118, 118]) {
    box('red', x, 149, -189, 33, 22, 3.6);
    for (let j = -1; j <= 1; j++)
      box('cream', x + 7 * j, 150, -191.1, 4, 12, 1);
  }
  for (const [x, z, h] of [
    [-105, 89, 108],
    [-81, 89, 58],
    [78, 105, 76],
  ]) {
    box('graphite', x, 222, z, 19, 23, 20);
    box('metal', x, 227 + h / 2, z, 4.6, h, 4.6);
    for (let y = 238; y < 221 + h; y += 19) {
      box('red', x, y, z, 5.6, 8, 5.6);
      box('cream', x, y + 5, z, 6.5, 2.5, 6.5);
    }
    box('amber', x, 228 + h, z, 4.3, 3, 4.3);
  }
}
