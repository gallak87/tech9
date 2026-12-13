import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Keep the structure at real-world scale, independent of the aggregate UVs.
// Integrate an edge over the unwrapped pixel footprint. A narrower fitting
// contributes its covered area instead of blinking between black and white.
const domain = `
  varying vec2 inductionP;
  float recess(float d,float radius,float pixel) {
    float w=pixel*1.24;
    return clamp(.5+(radius-abs(d))/w,0.,min(1.,2.*radius/w));
  }
  // Filter the signed slopes separately. Differentiating a filtered height
  // again leaves dotted highlights at grazing incidence on a moving road.
  float bevel(float d,float radius,float pixel) {
    return recess(d-radius,.055,pixel+.065)-recess(d+radius,.055,pixel+.065);
  }
  float casting(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    return fract((q.x+q.y)*q.z)-.5;
  }
  float abrasion(vec2 p) {
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(casting(i),casting(i+vec2(1,0)),f.x),
               mix(casting(i+vec2(0,1)),casting(i+1.),f.x),f.y);
  }
`;

const cassettes = `
  vec2 pixel=max(fwidth(inductionP),vec2(.002));
  float across=pixel.x, along=pixel.y, wide=max(across,along);
  float s=inductionP.y, x=inductionP.x, margin=inductionHalf-abs(x);
  // Five wide courses, staggered to break up the transverse seams.
  float pitch=inductionHalf*.4;
  float row=floor(x/pitch+.5);
  float station=s+abs(row)*6.;
  float endOffset=mod(station+9.,18.)-9., sideOffset=mod(x,pitch)-pitch*.5;
  float endCut=abs(endOffset), sideCut=abs(sideOffset);
  float panel=casting(vec2(row,floor(station/18.)));
  float closeUp=1.-smoothstep(.15,.75,wide);
  float wear=abrasion(inductionP*vec2(.91,.125))+
    .53*closeUp*abrasion(inductionP*vec2(3.74,.46));
  float travel=1.-smoothstep(.8,4.3,abs(abs(x)-2.7));
  float grain=clamp(dot(diffuseColor.rgb,vec3(1.,2.,1.)),.0,.72);
  vec3 face=diffuseColor.rgb*1.31+vec3(.042,.049,.057);
  face*=1.+.24*panel*(1.-flex)+.22*wear-.12*travel;
  vec3 continuous=face;
  float seal=max(recess(sideCut,.075,across),recess(endCut,.052,along));
  float rebate=max(recess(sideCut,.235,across),recess(endCut,.14,along));
  float lip=recess(sideCut-.216,.032,across);
  float seat=length(vec2(sideCut-.43,endCut-.57));
  float ring=recess(seat,.153,wide);
  float stud=recess(seat,.097,wide);
  face=mix(face,vec3(.073,.082,.094),rebate);
  face*=1.-.84*max(seal,ring);
  face+=vec3(.147,.147,.139)*(lip+.91*stud);
  face=mix(face,continuous,flex);
  float paint=recess(margin-4.175,.195,across);
  face=mix(face,vec3(.63,.53,.355),paint*(.77+.14*wear+.11*grain)*(1.-seal));
  // A stepped enamel shoulder carries a recessed cooling grille. Leave a
  // continuous dark reveal above the gutter and interrupt with oxide tabs.
  float bay=abs(mod(s+6.,12.)-6.);
  float cover=recess(margin-1.85,1.27,across);
  float ledge=recess(margin-1.85,1.58,across);
  float opening=abs(margin-1.58);
  float cut=recess(opening,.55,across)*recess(bay+.65*opening,3.64,along+.65*across);
  float vane=recess(mod(s+.25,.5)-.25,.084,along)*(1.-smoothstep(.17,.54,along));
  float key=recess(bay-5.29,.195,along)*recess(margin-2.45,.49,across);
  float oxide=recess(mod(s+5.,84.)-5.,4.89,along);
  vec3 ceramic=mix(vec3(.55,.487,.378),vec3(.37,.063,.033),oxide);
  ceramic*=.8+.44*grain+.31*wear;
  float split=recess(bay-6.,.088,along);
  vec3 shoulder=mix(vec3(.049,.055,.061),ceramic,cover);
  shoulder=mix(shoulder,vec3(.018,.022,.025)+.12*vane,cut);
  shoulder*=1.-.78*max(split,key);
  diffuseColor.rgb=mix(face,shoulder,ledge);
  diffuseColor.rgb*=mix(.24,1.,smoothstep(0.,1.51,margin));
  roughnessFactor=clamp(roughnessFactor+.102+panel*.14+wear*.12-.053*travel,.396,.84);
  roughnessFactor=mix(roughnessFactor,.54+.15*wear,ledge);
  metalnessFactor=mix(metalnessFactor,.53,max(max(rebate,stud)*(1.-flex),max(cut,ledge-cover)));
  vec2 bevelSlope=.094*(1.-flex)*vec2(bevel(sideOffset,.093,across),bevel(endOffset,.07,along));
  bevelSlope=mix(bevelSlope,vec2(.133*sign(x)*bevel(margin-1.85,1.27,across),0.),ledge);
`;

const containment = `
  vec2 pixel=max(fwidth(inductionP),vec2(.002));
  float across=pixel.x, along=pixel.y, wide=max(across,along);
  float s=inductionP.y, u=abs(inductionP.x-.5);
  float bay=abs(mod(s+6.,12.)-6.);
  float joint=recess(bay,.048,along);
  float clampPlate=recess(bay,.53,along);
  float groove=recess(u-.396,.033,across);
  float socket=recess(length(vec2(bay-.82,u-.29)),.065,wide);
  float grain=abrasion(inductionP*vec2(4.,.78))+
    .53*abrasion(inductionP*vec2(14.,5.))*(1.-smoothstep(.06,.28,wide));
  float grime=1.-smoothstep(.25,1.6,bay);
  diffuseColor.rgb*=.96+grain*.45-.35*grime-.22*smoothstep(.31,.5,u);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.111,.126,.146),clampPlate);
  diffuseColor.rgb*=1.-.83*max(max(joint,groove),socket);
  metalnessFactor=mix(metalnessFactor,.71,clampPlate);
  roughnessFactor=clamp(.67+grain*.14-.25*clampPlate,.37,.91);
  vec2 bevelSlope=vec2(-.081*bevel(inductionP.x-.5,.431,across),
    -.11*bevel(mod(s+6.,12.)-6.,.53,along));
`;

// Perturb the existing scan normal in view space only where the machining
// is resolvable. The rendered deck, collision mesh and silhouettes stay put.
const reliefNormal = `
  vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
  vec3 tx=cross(dy,normal), ty=cross(normal,dx);
  float det=dot(dx,tx);
  float du=dot(bevelSlope,dFdx(inductionP)), dv=dot(bevelSlope,dFdy(inductionP));
  vec3 slope=sign(det)*(du*tx+dv*ty)/max(abs(det),.000001);
  slope*=(1.-smoothstep(.08,.39,wide))/max(1.,length(slope)*5.);
  normal=normalize(normal-slope);
`;

function append(source, name, code) {
  const anchor = '#include <' + name + '>';
  if (!source.includes(anchor))
    throw new Error('Missing induction shader chunk ' + name);
  return source.replace(anchor, anchor + '\n' + code);
}

function bind(material, halfWidth, rail) {
  const prepare = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () =>
    key + (rail ? '-induction-rail-v1' : '-induction-deck-v1');
  material.onBeforeCompile = function (shader, renderer) {
    prepare.call(this, shader, renderer);
    if (!rail) shader.uniforms.inductionHalf = { value: halfWidth };
    shader.vertexShader =
      (rail ? '' : 'attribute float deckFlex; varying float flex;\n') +
      'attribute vec2 roadCoord; varying vec2 inductionP;\n' +
      append(
        shader.vertexShader,
        'begin_vertex',
        rail
          ? 'inductionP=vec2(uv.x,roadCoord.x);'
          : 'inductionP=roadCoord.yx;flex=deckFlex;',
      );
    shader.fragmentShader =
      domain +
      (rail ? '' : 'varying float flex;uniform float inductionHalf;\n') +
      append(
        shader.fragmentShader,
        'metalnessmap_fragment',
        rail ? containment : cassettes,
      );
    shader.fragmentShader = append(
      shader.fragmentShader,
      'normal_fragment_maps',
      reliefNormal,
    );
  };
}

export function bindInductionDeck(material, { halfWidth }) {
  bind(material, halfWidth, false);
}

export function bindInductionContainment(material) {
  bind(material, null, true);
}

// Use the terminal's existing flat end face. The recesses line up with the
// five cassette courses and the dim side reflectors sit below the guide paint.
export function createInductionFascia() {
  const material = new T.MeshStandardMaterial({
    name: 'Induction deck / transverse receiver',
    side: T.DoubleSide,
    roughness: 0.61,
    metalness: 0.35,
  });
  material.customProgramCacheKey = () => 'induction-fascia-v1';
  material.onBeforeCompile = function (shader) {
    shader.vertexShader =
      'varying vec2 inductionP;\n' +
      append(
        shader.vertexShader,
        'begin_vertex',
        'inductionP=(uv-.5)*vec2(5.,1.);',
      );
    shader.fragmentShader =
      domain +
      append(
        shader.fragmentShader,
        'metalnessmap_fragment',
        `
      vec2 pixel=max(fwidth(inductionP),vec2(.002));
      float x=abs(inductionP.x), h=inductionP.y;
      float plate=abs(fract(x+.5)-.5);
      float rib=recess(plate-.45,.041,pixel.x);
      float beam=recess(abs(h)-.39,.082,pixel.y);
      float inlet=recess(plate,.36,pixel.x)*recess(h+.037,.214,pixel.y);
      float grille=recess(fract(x*10.+.5)-.5,.14,pixel.x*10.);
      float clampPlate=recess(x-2.21,.23,pixel.x);
      float light=recess(x-2.21,.154,pixel.x)*recess(h-.06,.063,pixel.y);
      vec3 casing=mix(vec3(.135,.156,.174),vec3(.33,.32,.284),max(rib,beam));
      casing=mix(casing,vec3(.014,.019,.024)+.12*grille,inlet);
      casing=mix(casing,vec3(.47,.086,.035),clampPlate*(1.-beam));
      diffuseColor.rgb=casing*(1.-.56*smoothstep(.39,.5,abs(h)));
      totalEmissiveRadiance+=light*vec3(.62,.34,.13);
    `,
      );
  };
  return material;
}

// Closed parts fitted inside unit boxes. The deck builder can reuse the same
// transforms for a coarse collision proxy and the three instanced batches.
export function createInductionBeacon() {
  const parts = [];
  const steel = 0x687681,
    oxide = 0xa43e23,
    shell = 0xd6cdb7,
    carbon = 0x22262a;
  function add(g, color, x, y, z) {
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    flat.translate(x, y, z);
    flat.deleteAttribute('uv');
    if (color !== null) {
      const c = new T.Color(color);
      const rgb = new T.BufferAttribute(
        new Float32Array(flat.attributes.position.count * 3),
        3,
      );
      for (let i = 0; i < rgb.count; i++) rgb.setXYZ(i, c.r, c.g, c.b);
      flat.setAttribute('color', rgb);
    }
    parts.push(flat);
  }
  const box = (color, w, h, d, x, y, z) =>
    add(new T.BoxGeometry(w, h, d), color, x, y, z);
  // Chamfered castings, section cut in XZ and stacked around the vertical mast.
  function casting(color, w, h, d, y, r) {
    const a = w / 2,
      b = d / 2;
    const outline = new T.Shape();
    outline.moveTo(-a + r, -b);
    outline.lineTo(a - r, -b);
    outline.lineTo(a, -b + r);
    outline.lineTo(a, b - r);
    outline.lineTo(a - r, b);
    outline.lineTo(-a + r, b);
    outline.lineTo(-a, b - r);
    outline.lineTo(-a, -b + r);
    outline.closePath();
    const g = new T.ExtrudeGeometry(outline, { depth: h, bevelEnabled: false });
    add(g.rotateX(-Math.PI / 2), color, 0, y - h / 2, 0);
  }
  function batch(w, h, d) {
    const geometry = mergeGeometries(parts).scale(1 / w, 1 / h, 1 / d);
    for (const p of parts) p.dispose();
    parts.length = 0;
    return geometry;
  }
  casting(carbon, 3, 1.35, 5, -0.825, 0.4);
  casting(steel, 2.98, 0.24, 4.94, -0.06, 0.36);
  casting(oxide, 2.6, 0.55, 3.15, 0.32, 0.33);
  casting(carbon, 2.41, 0.64, 2.98, 0.89, 0.28);
  casting(steel, 2.26, 0.29, 2.73, 1.355, 0.27);
  for (const side of [-1, 1]) {
    box(shell, 1.69, 0.33, 0.23, 0, -0.71, side * 2.38);
    for (const end of [-1, 1]) {
      add(
        new T.CylinderGeometry(0.19, 0.19, 0.22, 8),
        steel,
        side * 1.04,
        0.16,
        end * 1.94,
      );
    }
  }
  const socket = batch(3, 3, 5);
  casting(carbon, 1.24, 7.28, 1.79, -0.36, 0.22);
  casting(oxide, 1.4, 0.33, 2, 3.44, 0.24);
  casting(shell, 1.39, 0.4, 1.97, 3.8, 0.23);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      box(shell, 0.28, 5.71, 0.57, side * 0.56, 0.365, end * 0.68);
    }
  }
  const blade = batch(1.4, 8, 2);
  for (const side of [-1, 1]) {
    box(null, 0.61, 5.47, 0.1, 0, 0.34, side * 0.91);
    box(null, 0.07, 5.47, 0.49, side * 0.635, 0.34, 0);
  }
  return { socket, blade, lens: batch(1.4, 8, 2) };
}
