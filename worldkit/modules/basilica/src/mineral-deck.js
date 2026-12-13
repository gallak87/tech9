import * as THREE from 'three';

function append(source, name, code) {
  const anchor = '#include <' + name + '>';
  if (!source.includes(anchor))
    throw new Error('Missing deck shader chunk ' + name);
  return source.replace(anchor, anchor + '\n' + code);
}

// Project before repeating so a pixel crossing a joint doesn't see a whole
// plate's width. Fade subpixel detail with its area, including at grazing angles.
const domain = `
  varying vec2 slabP;
  float fillet(float d,float r,float pixel) {
    // Clamp to the integrated width when the entire joint fits in one pixel.
    float w=pixel*1.24;
    return clamp((r-abs(d))/w+.5,0.,min(1.,2.*r/w));
  }
`;

const slab = `
  vec2 footprint=max(fwidth(slabP),vec2(.002));
  float across=footprint.x, along=footprint.y;
  float wide=max(across,along);
  float x=abs(slabP.x), s=slabP.y;
  float margin=slabHalfWidth-x;
  // Stagger the outer return courses. A broad uninterrupted stone slab
  // runs down the middle. Copper shoes bridge the four outboard joints.
  float row=floor(slabP.x/10.+.5);
  float offset=s+abs(row)*5.;
  float crossCut=abs(mod(offset+9.,18.)-9.);
  float longCut=abs(mod(x,10.)-5.);
  float joint=max(fillet(crossCut,.034,along),fillet(longCut,.034,across));
  float panel=sin(row*4.1+floor(offset/18.)*7.3);
  float stain=sin(s*.13+sin(x*.63))*sin(x*1.42+s*.028);
  float glaze=1.-smoothstep(2.5,5.,margin);
  vec3 enamel=diffuseColor.rgb*(1.+panel*.072+stain*.041);
  enamel*=1.-.22*glaze;
  enamel*=1.-.68*joint;
  // A keyed seam separates the heavier shoulder stones from the inner deck.
  float key=fillet(x-15.,.17,across);
  float bead=fillet(abs(x-15.)-.26,.037,across);
  float tongue=fillet(x-15.,.53,across)*fillet(mod(s+9.,18.)-9.,.19,along);
  float band=max(key,tongue);
  enamel*=1.-.58*max(bead,band);
  // Angled bronze clamps surround the dark service channel. Taper the
  // mounting at each fastening, with a raised washer and inset centre.
  float bay=abs(mod(s+4.5,9.)-4.5);
  float channel=abs(margin-2.13);
  float flange=fillet(channel,1.03,across);
  float well=fillet(channel,.66,across);
  float lug=fillet(bay+.54*channel,.84,along+.54*across)*fillet(channel,1.32,across);
  float contact=fillet(channel-.6,.095,across);
  float fixing=length(vec2(bay,channel-.75));
  float pin=fillet(fixing,.174,wide)-fillet(fixing,.084,wide);
  float slit=fillet(mod(s+.43,.86)-.43,.09,along)*fillet(channel,.37,across)
    *(1.-smoothstep(.38,1.,along));
  float rail=fillet(margin-.49,.49,across);
  float trim=max(max(band,flange),max(rail,lug));
  vec3 bronze=vec3(.33,.166,.075)*(1.+panel*.064+stain*.16);
  vec3 alloy=mix(bronze,vec3(.064,.048,.044),max(well,rail));
  alloy=mix(alloy,bronze*1.63,max(contact,lug));
  alloy*=1.-.83*slit*(1.-lug);
  alloy+=vec3(.26,.21,.12)*pin;
  diffuseColor.rgb=mix(enamel,alloy,trim);
  diffuseColor.rgb*=1.-.64*(1.-smoothstep(0.,.76,margin));
  metalnessFactor=mix(metalnessFactor,.65,trim);
  roughnessFactor=mix(clamp(roughnessFactor+panel*.066+stain*.047,.3,.92),.42+stain*.081,trim);
  float bevel=min(longCut,crossCut);
  float height=.014*(1.-fillet(bevel,.084,wide+.101))*(1.-trim)
    +.025*lug+.021*trim-.034*well*(1.-lug);
`;

const relief = `
  vec3 a=dFdx(-vViewPosition), b=dFdy(-vViewPosition);
  vec3 tx=cross(b,normal), ty=cross(normal,a);
  float det=dot(a,tx);
  vec3 slope=sign(det)*(dFdx(height)*tx+dFdy(height)*ty)/max(abs(det),.000001);
  slope*=(1.-smoothstep(.09,.36,wide))/max(1.,length(slope)*6.);
  normal=normalize(normal-slope);
`;

const rail = `
  vec2 footprint=max(fwidth(slabP),vec2(.002));
  float shell=abs(mod(slabP.x-.8+2.9,5.8)-2.9);
  float bay=abs(mod(slabP.y+4.5,9.)-4.5);
  float cuff=fillet(bay,.46,footprint.y);
  float reveal=fillet(bay-.46,.06,footprint.y);
  float cap=fillet(shell-.78,.16,footprint.x);
  float race=fillet(shell-1.37,.27,footprint.x);
  float window=fillet(shell-1.37,.117,footprint.x)*(1.-cuff);
  float cover=max(cuff,cap);
  diffuseColor.rgb*=1.-.83*max(reveal,race);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.54,.25,.084),cover);
  roughnessFactor=mix(.48,.31,cover);
  metalnessFactor=.64;
  totalEmissiveRadiance+=vec3(2.,1.05,.38)*window;
`;

function finish(material, halfWidth) {
  const isDeck = halfWidth !== undefined;
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = append(
      shader.vertexShader,
      'common',
      'varying vec2 slabP;',
    );
    shader.vertexShader = append(
      shader.vertexShader,
      'begin_vertex',
      'slabP=uv;',
    );
    shader.fragmentShader = append(
      shader.fragmentShader,
      'common',
      domain + (isDeck ? 'uniform float slabHalfWidth;' : ''),
    );
    shader.fragmentShader = append(
      shader.fragmentShader,
      'metalnessmap_fragment',
      isDeck ? slab : rail,
    );
    if (isDeck) {
      shader.uniforms.slabHalfWidth = { value: halfWidth };
      shader.fragmentShader = append(
        shader.fragmentShader,
        'normal_fragment_maps',
        relief,
      );
      shader.fragmentShader = append(
        shader.fragmentShader,
        'clearcoat_normal_fragment_maps',
        `
        #ifdef USE_CLEARCOAT
        clearcoatNormal=normalize(clearcoatNormal-slope*.71);
        #endif`,
      );
      shader.fragmentShader = append(
        shader.fragmentShader,
        'lights_physical_fragment',
        `
        #ifdef USE_CLEARCOAT
        material.clearcoat*=1.-.77*trim;
        material.clearcoatRoughness=clamp(material.clearcoatRoughness+panel*.042+stain*.022,.155,.38);
        #endif`,
      );
    }
  };
  material.customProgramCacheKey = () =>
    key + ':mineral-bridge-v1:' + (isDeck ? 'slab' : 'rail');
  material.needsUpdate = true;
}

export function finishMineralBridge({ deck, coping, halfWidth }) {
  if(!Number.isFinite(halfWidth) || halfWidth <= 0) throw new RangeError('Mineral bridge requires a positive halfWidth in metres');
  finish(deck, halfWidth);
  finish(coping);
}

// A cast socket, luminous crystal, forked metal cheeks and top ferrule.
// Cross-sections are [height, half width, half depth, forward lean] in metres.
export function createMineralBeacon() {
  function build(parts) {
    const vertices = [],
      colors = [];
    function section([y, w, d, z = 0], x) {
      return [
        [-w * 0.61, y, z - d],
        [w * 0.61, y, z - d],
        [w, y, z - d * 0.61],
        [w, y, z + d * 0.61],
        [w * 0.61, y, z + d],
        [-w * 0.61, y, z + d],
        [-w, y, z + d * 0.61],
        [-w, y, z - d * 0.61],
      ].map(([u, v, t]) => [x + u, v, t]);
    }
    for (const [color, profile, x = 0] of parts) {
      const tint = new THREE.Color(color);
      function tri(a, b, c) {
        vertices.push(...a, ...b, ...c);
        for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b);
      }
      let from = section(profile[0], x);
      for (let i = 1; i < 7; i++) tri(from[0], from[i], from[i + 1]);
      for (const row of profile.slice(1)) {
        const to = section(row, x);
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8;
          tri(from[i], to[i], to[j]);
          tri(from[i], to[j], from[j]);
        }
        from = to;
      }
      for (let i = 1; i < 7; i++) tri(from[0], from[i + 1], from[i]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }
  const base = '#503934',
    strap = '#d5995e',
    bronze = '#926443';
  return {
    housing: build([
      [
        base,
        [
          [-1.9, 0.98, 1.43],
          [1.42, 0.98, 1.43],
          [1.81, 0.86, 1.25],
          [2.52, 0.78, 1.1],
          [2.84, 0.67, 0.9],
        ],
      ],
      [
        strap,
        [
          [1.08, 1, 1.49],
          [1.4, 1, 1.49],
          [1.54, 0.96, 1.42],
        ],
      ],
      [
        bronze,
        [
          [2.33, 0.87, 1.22],
          [2.68, 0.87, 1.22],
          [2.93, 0.74, 0.95],
        ],
      ],
      ...[-0.72, 0.72].map((x) => [
        bronze,
        [
          [2.3, 0.21, 1.04],
          [4.5, 0.19, 0.77, 0.19],
          [8.34, 0.142, 0.52, 0.55],
          [9.77, 0.094, 0.32, 0.74],
        ],
        x,
      ]),
      [
        strap,
        [
          [8.15, 0.95, 0.73, 0.55],
          [8.41, 0.95, 0.73, 0.55],
          [8.57, 0.85, 0.58, 0.55],
        ],
      ],
      [
        bronze,
        [
          [9.53, 0.84, 0.51, 0.72],
          [9.79, 0.82, 0.48, 0.72],
          [10, 0.53, 0.32, 0.72],
        ],
      ],
    ]),
    lens: build([
      [
        '#a5e7e3',
        [
          [2.78, 0.61, 0.84],
          [4.34, 0.65, 0.82, 0.17],
          [8.19, 0.65, 0.59, 0.55],
        ],
      ],
      [
        '#f3ffff',
        [
          [8.46, 0.64, 0.49, 0.55],
          [9.64, 0.65, 0.42, 0.72],
        ],
      ],
    ]),
  };
}

// Unit casting for instanced cross-ties, with two long bevels on its exposed crown.
export function createBridgeClasp() {
  const section = new THREE.Shape()
    .moveTo(-0.5, -0.5)
    .lineTo(0.5, -0.5)
    .lineTo(0.5, 0.28)
    .lineTo(0.45, 0.5)
    .lineTo(-0.45, 0.5)
    .lineTo(-0.5, 0.28);
  section.closePath();
  const clasp = new THREE.ExtrudeGeometry(section, {
    depth: 1,
    bevelEnabled: false,
  });
  clasp.translate(0, 0, -0.5);
  clasp.rotateY(Math.PI / 2);
  return clasp;
}
