import * as T from 'three';

// Keep the sill of the lower deck and its turning lights clear even from a
// low cockpit. The long lit waterline sits well below the racing viaduct.
export const basin = { x: -25, z: -1365, width: 710, depth: 210, height: 0.36 };
const ferries = [-1, 1].map(
  (side) => new T.Vector2(143 + side * 58 - basin.x, side * 70),
);
export function dockBlocks() {
  const blocks = [];
  function block(x, y, z, w, h, d, c) {
    blocks.push({
      matrix: new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z),
      color: c,
    });
  }
  const iron = 0x1d293a,
    edge = 0x495773;
  for (const side of [-1, 1]) {
    const z = basin.z + side * 103;
    block(basin.x, 2, z, 710, 4, 5, iron);
    block(basin.x, 4.36, z, 710, 0.72, 6, edge);
    block(basin.x, 3.75, z - side * 2.55, 710, 0.45, 0.28, 0xfdb768);
    for (let x = -367; x < 327; x += 22) {
      block(x, 2, z - side * 2.8, 2, 5, 2, iron);
      block(x, 5.26, z, 1.15, 1.24, 1.15, 0xff5528);
    }
    // Two-storey passenger ferry, with cabin windows above the fender belt.
    const ferry = ferries[side < 0 ? 0 : 1];
    const base = basin.z + ferry.y,
      mid = basin.x + ferry.x;
    block(mid, 1.4, base, 60, 2.8, 16, 0x0d544d);
    block(mid, 2.95, base, 60, 0.5, 16.23, 0xff8d4b);
    for (let i = 0; i < 6; i++) {
      const section = mid - 31 - i * 2,
        beam = 16 - i * 2.54;
      block(section, 1.4, base, 2, 2.8, beam, 0x0d544d);
      block(section, 2.95, base, 2, 0.5, beam + 0.2, 0xff8d4b);
      block(section, 3.33, base, 2, 0.26, beam, edge);
    }
    block(mid, 3.68, base, 60, 0.96, 15, 0xf0d0a3);
    for (const y of [5.72, 9.6]) {
      block(mid, y, base, 50, 3.12, 13, 0x143640);
      block(mid, y + 1.75, base, 57, 0.55, 15, 0x62bfa9);
      for (const across of [-1, 1]) {
        for (let k = -8; k <= 8; k++)
          block(
            mid + k * 2.95,
            y,
            base + across * 6.52,
            2.5,
            2,
            0.12,
            k % 5 === 0 ? 0x974337 : 0xffc96d,
          );
        block(mid + across * 25.1, y, base, 0.18, 1.4, 11, 0xffc96d);
      }
    }
    // The profile up here is mostly roof. Pick out skylights, companionways,
    // the wheelhouse visor and the black lip of the red funnel.
    block(mid - 18, 13.15, base, 12, 3.85, 11, 0xddd2b3);
    block(mid - 18, 13.7, base, 12.4, 1.65, 11.2, 0x143440);
    block(mid - 18, 15.1, base, 13.8, 0.52, 12.2, 0x548d8a);
    for (let i = -2; i <= 2; i++)
      block(mid - 24.24, 13.7, base + i * 2, 0.15, 1.42, 0.24, 0xffc277);
    for (const across of [-1, 1]) {
      block(mid - 4, 11.54, base + across * 3.5, 14, 0.36, 3, iron);
      for (let k = -2; k <= 2; k++)
        block(
          mid - 4 + k * 2.6,
          11.84,
          base + across * 3.5,
          2.1,
          0.26,
          2.5,
          0x357581,
        );
      block(mid, 11.9, base + across * 7, 55, 0.35, 0.33, 0xfce3a1);
      block(mid + 19, 11.9, base + across * 5.3, 9, 1.2, 2.8, 0xe6722a);
    }
    block(mid + 7, 14, base, 6, 5, 6, 0xb72c22);
    block(mid + 7, 17, base, 6.1, 1.1, 6.1, iron);
    block(mid - 16, 18, base, 0.5, 6, 0.5, edge);
    block(mid - 16, 20.6, base, 0.87, 0.9, 0.87, 0xff2e32);
  }
  return blocks;
}
export function createHarbour(rain) {
  const group = new T.Group();
  const clock = { value: 0 };
  const water = new T.Mesh(
    new T.PlaneGeometry(basin.width, basin.depth).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { grain: { value: rain }, clock, ferries: { value: ferries } },
      vertexShader: `varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform sampler2D grain; uniform float clock;uniform vec2 ferries[2];
  void main(){
   // Short wind ripples break the long reflections towards the takeoff.
   vec2 uv=p*vec2(.008,.0022);
   vec2 slip=texture2D(grain,uv+clock*.0017).rg-.5;
   vec2 n=texture2D(grain,uv*3.1+slip*.009-clock*.002).gb-.5;
   float z=p.y+slip.x*12.+n.x*5.;
   float d=105.-abs(p.y);
   vec3 gold=vec3(1.,.38,.08);
   vec4 city=texture2D(grain,vec2(.5+z*.00019,.25+p.x*.000012));
   vec3 light=mix(vec3(.86,.042,.19),vec3(.012,.68,.69),smoothstep(.35,.7,city.b));
   float shine=smoothstep(.5,.92,city.r)*(.32+.26*slip.y+.49*n.y);
   vec3 col=vec3(.005,.022,.065)*(1.+slip.y*.65+n.x*.7);
   col+=light*shine+vec3(.18,.38,.55)*smoothstep(.46,.73,n.y+slip.y);
   float x=p.x+slip.r*(4.+.3*d)+n.r*5.;
   // Use an independent light budget for each lamp and each bank. Only a
   // handful of bright lamps reach past the narrow wash along the quay.
   float fixture=(x+342.)/22.;
   vec2 lamp=texture2D(grain,vec2((floor(fixture+.5)+.5)/512.,.5+sign(p.y)*.25)).rg;
   float pool=pow(.5+.5*cos(6.283185*fixture),9.);
   col+=gold*pool*smoothstep(.29,.81,lamp.x)*exp(-d*(.058+.15*lamp.y));
   for(int i=0;i<2;i++){
    vec2 q=p-ferries[i]+slip*1.7;
    float rim=length(vec2(q.x-clamp(q.x,-30.,23.),q.y))-8.;
    col*=.16+.84*smoothstep(0.,7.,rim);
    float bow=1.-smoothstep(-34.,-15.,q.x);
    col+=vec3(.18,.43,.53)*exp(-abs(rim-2.)*.48)*(.54+n.y)*(.31+bow);
   }
   gl_FragColor=vec4(col,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   }`,
    }),
  );
  water.position.set(basin.x, basin.height, basin.z);
  const blocks = dockBlocks(),
    dock = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshBasicMaterial(),
      blocks.length,
    );
  blocks.forEach(({ matrix, color }, i) => {
    dock.setMatrixAt(i, matrix);
    dock.setColorAt(i, new T.Color(color));
  });
  group.add(dock, water);
  return {
    group,
    update(seconds) {
      clock.value = seconds;
    },
    dispose() {
      for (const o of [water, dock]) {
        o.geometry.dispose();
        o.material.dispose();
      }
      dock.dispose();
      group.clear();
    },
  };
}
