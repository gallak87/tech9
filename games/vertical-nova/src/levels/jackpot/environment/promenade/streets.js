import * as T from 'three';

const size = 1024;
const metres = 4;
const center = new T.Vector2(700, -100);

// Bake the footprints only once. Channels contain the pedestrian areas,
// light spilled from lobbies, pools of lamplight and elevated road shadow.
function lighting({ parcels, pools, lamps, palms, road }) {
  const data = new Uint8Array(size * size * 4);
  function stamp({ x, z, w = 0, d = 0, cs = 1, sn = 0 }, radius, channel) {
    const u = (x - center.x) / metres + size * 0.5 - 0.5;
    const v = (z - center.y) / metres + size * 0.5 - 0.5;
    const a = (Math.abs(cs * w) + Math.abs(sn * d) + radius) / metres;
    const b = (Math.abs(sn * w) + Math.abs(cs * d) + radius) / metres;
    for (
      let j = Math.max(0, Math.ceil(v - b));
      j <= Math.min(size - 1, v + b);
      j++
    ) {
      for (
        let i = Math.max(0, Math.ceil(u - a));
        i <= Math.min(size - 1, u + a);
        i++
      ) {
        const dx = (i - u) * metres,
          dz = (j - v) * metres;
        const nearX = Math.max(0, Math.abs(dx * cs - dz * sn) - w);
        const nearZ = Math.max(0, Math.abs(dx * sn + dz * cs) - d);
        const power = 1 - (nearX * nearX + nearZ * nearZ) / (radius * radius);
        if (power <= 0) continue;
        const k = (j * size + i) * 4 + channel;
        const falloff = channel === 0 ? Math.min(1, 3 * power) : power * power;
        data[k] = Math.max(data[k], 255 * falloff);
      }
    }
  }
  for (const p of parcels) {
    stamp(p, 10, 0);
    stamp(p, 29, 1);
  }
  for (const p of pools) stamp(p, p.r + 11, 0);
  for (const p of lamps) stamp(p, 18, 2);
  for (const p of palms) stamp(p, 13, 2);
  for (const p of road) stamp(p, 36, 3);
  const mask = new T.DataTexture(data, size, size);
  mask.name = 'Jackpot / city light map';
  mask.magFilter = T.LinearFilter;
  mask.minFilter = T.LinearMipmapLinearFilter;
  mask.generateMipmaps = true;
  mask.needsUpdate = true;
  return mask;
}

export function nightStreets(plan) {
  const mask = lighting(plan);
  const clock = { value: 0 };
  const material = new T.ShaderMaterial({
    fog: true,
    name: 'Jackpot / night traffic',
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      cityLighting: { value: mask },
      cityCenter: { value: center },
      runways: {
        value: plan.pools
          .slice(3)
          .map((p) => new T.Vector4(p.x, p.z, p.w, p.r)),
      },
      extent: { value: size * metres },
      showTime: clock,
    },
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec2 vGround;
      void main() {
        vGround = position.xz;
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec2 vGround;
      uniform sampler2D cityLighting;
      uniform vec2 cityCenter;
      uniform vec4 runways[2];
      uniform float showTime;
      uniform float extent;
      const vec3 amber = vec3(1.,.42,.12);

      float line(float d, float w, float px) {
        return (1.-smoothstep(max(0.,w-px),w+px,abs(d))) * min(1.,w/px);
      }

      float spot(vec2 p) { return exp2(-dot(p,p)); }

      // Opposing headlamps and tail lights travel in the two carriageways.
      // Their elongated reflections pick up the same movement in the tarmac.
      vec3 avenue(vec2 p, vec2 px, float period) {
        float lane = floor(p.x/period);
        float across = (fract(p.x/period)-.5)*period;
        float edge = abs(across);
        float offset = fract(lane*.3719);
        float dir = sign(across);
        float space = 28. + offset*27.;
        float phase = p.y*dir-showTime*(12.+offset*6.)+offset*43.;
        float along = (fract(phase/space)-.5)*space;
        float light = abs(edge - 6.);
        float fade = 1.-smoothstep(3.,16.,max(px.x,px.y));
        float beam = line(abs(light-.91),.58,px.x);
        float glow = light*.33;
        float white = beam*line(along-2.4,1.,px.y)*3.5 + spot(vec2(glow,(along-5.)*.22))*.19;
        float red = beam*line(along+2.4,1.,px.y)*2.6 + spot(vec2(glow,(along+4.)*.31))*.24;
        vec3 lights = white*vec3(1.,.777,.48) + red*vec3(1.,.016,.018);
        float dash = line(edge-5.,.15,px.x)*line(mod(p.y,8.)-4.,1.9,px.y);
        float stripe = line(edge-10.,.4,px.x) + line(across,.21,px.x);
        float lamp = line(edge-13.,1.2,px.x)*line(mod(p.y,24.)-12.,1.23,px.y);
        float wash = spot(vec2(edge-13.,mod(p.y,24.)-12.)*.18);
        return (lights + amber*(stripe*.17 + dash*.16 + lamp*1.6 + wash*.11))*fade;
      }

      // A paved waterside walk follows each basin. Concentric brass
      // inlays and repeating fans run between the lamps and the water.
      vec3 boardwalk(vec2 p, vec2 px, vec4 basin, vec3 trim) {
        vec2 q = abs(p-basin.xy);
        float edge = length(vec2(max(0.,q.x-basin.z),q.y))-basin.w;
        float aa = max(px.x,px.y);
        float shore = 1.-smoothstep(22.,29.,edge);
        float edgeGlow = spot(vec2(.31*(edge-1.),0.));
        float border = line(edge-2.,.49,aa)+line(edge-21.,.4,aa)+line(edge-23.,.17,aa);
        vec2 offset = vec2(mod(p.x-basin.x+basin.z+21.,42.)-21.,edge-16.);
        float radius = length(offset);
        float rings = line(radius-7.1,.35,aa) + line(radius-9.,.24,aa);
        vec2 radial = abs(offset)/max(radius,.03);
        float spoke = min(min(radial.x,radial.y),abs(radial.x-radial.y));
        float star = line(spoke*radius,.41,aa)*(1.-smoothstep(4.7,7.,radius));
        vec3 tile = vec3(.012,.017,.042)*(.6+cos(radius*.45)*.37);
        return shore*(trim*(border*.83 + rings*.39 + star*.23 + edgeGlow*.35) + tile);
      }

      void main() {
        vec2 p = vGround;
        vec2 px = max(fwidth(p)*.58,vec2(.012));
        vec2 mapUV = (p-cityCenter)/extent;
        vec4 city = texture2D(cityLighting,mapUV+.5);
        city *= 1.-smoothstep(.47,.5,max(abs(mapUV.x),abs(mapUV.y)));
        vec2 grid = abs((fract(p/vec2(150.,145.))-.5)*vec2(150.,145.));
        float curb = min(grid.x,grid.y);
        float street = 1.-smoothstep(10.,14.,curb);
        float rightOfWay = (1.-city.r)*(1.-city.a);
        float stage = 1.-smoothstep(-1220.,-740.,p.y);
        vec3 paving = mix(vec3(.024,.019,.031),vec3(.012,.014,.048),stage);
        vec2 tile = abs(fract(p*.2)-.5);
        float joint = line(tile.x,.014,px.x*.2)+line(tile.y,.014,px.y*.2);
        vec2 block = abs(fract(p/vec2(150.,145.)+.5)-.5)*vec2(150.,145.);
        float circle = length(block);
        float arc = line(circle-38.,.51,max(px.x,px.y)) + line(circle-43.,.83,max(px.x,px.y));
        float ray = line(abs(block.x-block.y),.45,max(px.x,px.y));
        float stripes = line(abs(block.x-block.y)-3.,.36,max(px.x,px.y));
        paving *= 1. - .49*joint + .22*cos(circle*.23);
        paving += vec3(.079,.056,.044)*(arc + .62*ray + .28*stripes)*(1.-city.a);
        vec3 color = mix(paving,vec3(.011,.012,.023),street*rightOfWay);
        color += (avenue(p,px,150.) + avenue(p.yx,px.yx,145.))*rightOfWay;
        color *= 1. - city.a*.77;
        // Occlusion under the forecourt and indirect pools around it.
        float angle = .5+.5*sin(.043*p.x+.054*p.y);
        vec3 warmth = mix(vec3(.12,.019,.033),vec3(.152,.079,.029),angle);
        vec3 cool = mix(vec3(.11,.006,.075),vec3(.013,.085,.194),angle);
        float shade = smoothstep(.71,1.,city.g);
        color += city.g*mix(warmth,cool,stage)*(.71+.25*cos(circle*.27));
        color *= 1.-.76*shade;
        color += city.b*mix(amber,vec3(.38,.41,1.),stage)*.38;
        if (p.y>820. && p.y<1180.) color += boardwalk(p,px,runways[0],amber);
        if (p.y< -1090.) color += boardwalk(p,px,runways[1],vec3(.77,.054,.54));
        // Beyond the last blocks the unlit desert joins the base of the
        // midnight sky. Taper the surface and its fog together.
        float outskirts = smoothstep(1670.,2980.,length(p-cityCenter));
        color = mix(color,vec3(.01,.009,.024),outskirts);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 horizon = gl_FragColor.rgb;
        #include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb,horizon,outskirts);
      }`,
  });
  const floor = new T.PlaneGeometry(6600, 6600)
    .rotateX(-Math.PI / 2)
    .translate(center.x, 0, center.y);
  const mesh = new T.Mesh(floor, material);
  mesh.name = 'Jackpot / city streets';
  return {
    mesh,
    update({ showTime }) {
      clock.value = showTime;
    },
    dispose() {
      mask.dispose();
    },
  };
}
