import { replaceShader } from './shader.js';
import * as T from 'three';

// The red channel of the porous basalt tile carries joint and inclusion
// detail. Sample at independent metre scales, including a broad fault
// across adjacent modules. No per-fragment 3D noise loop.
const stone = `
  vec3 world=ccWorld;
  vec3 N=normalize(transformDirectionByInverseViewMatrix(normal, viewMatrix));
  vec3 a=N*N; a*=a; a/=max(.001,a.x+a.y+a.z);
  vec3 p=world*.048;
  vec3 grain=texture2D(ccRock,p.yz).rgb*a.x+
    texture2D(ccRock,p.xz+.35).rgb*a.y+texture2D(ccRock,p.xy+.78).rgb*a.z;
  float detail=dot(grain,vec3(.36,.52,.12));
  float bed=texture2D(ccRock,vec2(.63*world.x+.73*world.z,world.y)*.005).r;
  float shear=world.y+.056*world.x+.085*world.z+bed*7.;
  float sheet=texture2D(ccRock,vec2(world.x-world.z,shear*3.)*.011).r;
  float ash=smoothstep(.42,.88,N.y*.72+sheet*.89+detail*.55);
  float grainTone=clamp(.33+detail*3.9,.38,1.85);
  float mineral=smoothstep(.05,.24,bed*.71+sheet*.29);
  float slip=1.-smoothstep(.025,.14,sheet);
  vec3 basalt=diffuseColor.rgb*mix(vec3(.63,.65,.81),vec3(1.75,1.46,1.32),mineral);
  basalt=basalt*(1.-slip*.45)+vec3(.016,.018,.031);
  vec3 dust=vec3(.22,.19,.187)+grain*.17;
  diffuseColor.rgb=mix(basalt,dust,ash*.75)*grainTone;
  roughnessFactor=mix(.69,.96,ash);
  float relief=detail*.28+sheet*.14+bed*.05;
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 r1=cross(dy,normal),r2=cross(normal,dx);
  float det=dot(dx,r1);
  vec3 slope=dFdx(relief)*r1+dFdy(relief)*r2;
  normal=normalize(max(abs(det),.000001)*normal-sign(det)*slope);
`;

// Stretched, flowing clinker skin. Heat changes from red at the cold edge
// to yellow in a torn core. Preserve the authored separate rope geometry.
const melt = `
  vec3 p=ccLocal;
  float fall=p.y+ccTime*21.;
  vec2 river=vec2((p.x+.67*p.z+.86*sin(p.y*.16+p.z*.33))*.086,fall*.026);
  float wave=texture2D(ccRock,river*.4).g;
  river.x+=wave*.35;
  float rope=texture2D(ccRock,river).r;
  float tears=texture2D(ccRock,river*vec2(4.3,2.9)+vec2(.27,ccTime*.12)).g;
  float fleck=texture2D(ccRock,river*vec2(8.,6.)).r;
  float heat=(wave*.32+rope*.92+tears*.65+fleck*.25);
  heat+=.101*sin(p.x*1.4+wave*12.+p.z*.8);
  // Cold crust wanders across strands instead of following the authored
  // ridge spacing. Use a shared world projection at the plunge.
  float sheet=texture2D(ccRock,vec2(p.x*.026+wave*.33,fall*.011)).r;
  heat+=.129*sin(p.x*.32+p.y*.062+rope*3.2+sheet*6.)+.19*(sheet-.12);
  float openFlow=smoothstep(.13,.316,heat+ccBias);
  float core=smoothstep(.31,.535,heat+ccBias);
  vec3 stream=mix(vec3(1.26,.061,.0015),vec3(2.21,.346,.019),smoothstep(.15,.34,heat));
  stream=mix(stream,vec3(3.15,.96,.159),core);
  diffuseColor.rgb=vec3(.044,.022,.026)*(.39+1.9*fleck);
  totalEmissiveRadiance=stream*(.041+.98*openFlow)*(.59+1.9*tears);
`;

function geologyMaterial(
  material,
  { time = { value: 0 }, rockTexture, molten = false } = {},
) {
  if (!rockTexture) return material;
  const bias = /pale narrow/.test(material.name)
    ? 0.073
    : /cooling red/.test(material.name)
      ? -0.031
      : 0;
  if (!molten) material.map = rockTexture.value;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.ccRock = rockTexture;
    shader.uniforms.ccTime = time;
    shader.uniforms.ccBias = { value: bias };
    const vary = 'varying vec3 ccWorld, ccLocal;\n';
    shader.vertexShader = replaceShader(
      vary + shader.vertexShader,
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      ccLocal=transformed;
      vec4 point=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        point=instanceMatrix*point;
      #endif
      ccWorld=(modelMatrix*point).xyz;`,
    );
    let fs =
      vary +
      'uniform sampler2D ccRock; uniform float ccTime,ccBias;\n' +
      shader.fragmentShader;
    fs = replaceShader(fs, '#include <map_fragment>', '');
    fs = replaceShader(
      fs,
      '#include <emissivemap_fragment>',
      molten ? melt : stone,
    );
    shader.fragmentShader = fs;
  };
  material.customProgramCacheKey = () =>
    molten ? 'volcanic-flow-v1' : 'volcanic-basalt-v1';
  return material;
}

// The tower is cast in local space before the level scales it to the gap.
// Keep joint spacing in metres on the tall heat shields.
function firebrick(material, rockTexture) {
  if (!rockTexture) return;
  const vary = 'varying vec3 vKiln;\n';
  material.customProgramCacheKey = () => 'caldera-firebrick';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.ccRock = rockTexture;
    shader.vertexShader = replaceShader(
      vary + shader.vertexShader,
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvKiln=position;',
    );
    shader.fragmentShader = replaceShader(
      vary + 'uniform sampler2D ccRock;\n' + shader.fragmentShader,
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 fireCoords=vec2(vKiln.x+vKiln.z,vKiln.y*4.);
      float ash=texture2D(ccRock,fireCoords*.033).r;
      float pit=texture2D(ccRock,fireCoords*.147).g;
      vec2 joint=abs(mod(fireCoords+vec2(3.,6.),vec2(6.,12.))-vec2(3.,6.));
      float px=max(.03,fwidth(fireCoords.y));
      float weld=1.-smoothstep(.046,.091+px,min(joint.x,joint.y));
      float joinery=abs(mod(fireCoords.y+24.,48.)-24.);
      float seam=1.-smoothstep(.86,1.17+px,joinery);
      float frame=1.-smoothstep(.16,.44+px,abs(abs(vKiln.x)-17.7));
      float cut=step(4.7,abs(vKiln.x))*step(abs(vKiln.x),13.)*step(abs(vKiln.y),2.82);
      vec3 face=diffuseColor.rgb*clamp(.37+ash*1.43+pit*.83,.39,1.34);
      face*=1.-weld*.48*(1.-smoothstep(.28,1.1,px));
      diffuseColor.rgb=mix(face,vec3(.051,.045,.047),max(seam,max(cut,frame))*.91);
      totalEmissiveRadiance+=vec3(1.87,.61,.096)*cut*(1.-smoothstep(.24,.42+px,abs(vKiln.y)*4.));`,
    );
  };
}

export function finishVolcanicKit(scene, time, rockTexture) {
  const materials = new Set();
  scene.traverse((node) => {
    for (const material of [node.material].flat().filter(Boolean))
      materials.add(material);
  });
  for (const material of materials) {
    if (/^Ceramic/.test(material.name)) firebrick(material, rockTexture);
    else if (/Basalt|Blackglass|Scoria|Ash/.test(material.name))
      geologyMaterial(material, { rockTexture });
    else if (/Lava/.test(material.name))
      geologyMaterial(material, { molten: true, time, rockTexture });
  }
}

export function createVolcanicMaterials({ rockTexture } = {}) {
  const basalt = geologyMaterial(
    new T.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.97,
      vertexColors: true,
    }),
    { rockTexture },
  );
  const lava = new T.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    uniforms: { ...T.UniformsLib.fog, time: { value: 0 }, pulse: { value: 0 } },
    vertexShader: `varying vec3 world;varying vec2 poolUV;
      #include <fog_pars_vertex>
      void main(){poolUV=uv;world=(modelMatrix*vec4(position,1.)).xyz;vec4 mvPosition=viewMatrix*vec4(world,1.);gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float time;uniform float pulse;varying vec3 world;varying vec2 poolUV;
      #include <fog_pars_fragment>
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      vec2 cell(vec2 p){vec2 g=floor(p),f=fract(p);float one=10.,two=10.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec2 o=vec2(float(x),float(y));vec2 r=o+vec2(hash(g+o),hash(g+o+31.2))*.7+.15-f;float d=dot(r,r);if(d<one){two=one;one=d;}else if(d<two)two=d;}return vec2(sqrt(one),sqrt(two));}
      void main(){
        vec2 p=world.xz*.047;float fold=noise(p*.8+vec2(time*.008,-time*.005));
        vec2 warped=p+vec2(noise(p*.7),noise(p*.73+17.))*1.7;
        vec2 c=cell(warped);float fissure=1.-smoothstep(.01,.18,c.y-c.x);
        float small=noise(warped*9.);float ropy=noise(warped*vec2(2.8,8.));
        vec3 crust=mix(vec3(.010,.012,.014),vec3(.044,.037,.031),fold)*(.65+ropy*.5);
        vec3 molten=mix(vec3(.74,.041,.003),vec3(2.31,.55,.023),small*.7+fold*.3+clamp(pulse*.1,0.,.1));
        float edge=length(poolUV)+(noise(world.xz*.027)-.5)*.07;
        float hot=1.-smoothstep(.74,.94,edge);
        float alpha=1.-smoothstep(.89,.995,edge);
        float lava=fissure*(.48+.72*small)+.94*smoothstep(.42,.68,small*.5+ropy*.3+fold*.2);
        vec3 color=mix(crust,molten,clamp(lava*hot,0.,1.));
        if(alpha<.003)discard;
        gl_FragColor=vec4(color,alpha);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { basalt, lava };
}
