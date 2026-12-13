function replaceShader(source, anchor, replacement) {
  if (!source.includes(anchor))
    throw new Error('Missing obsidian shader anchor ' + anchor);
  return source.replace(anchor, replacement);
}

const mineralNoise = `
float mineralHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float mineralNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(mineralHash(i),mineralHash(i+vec3(1,0,0)),f.x),mix(mineralHash(i+vec3(0,1,0)),mineralHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(mineralHash(i+vec3(0,0,1)),mineralHash(i+vec3(1,0,1)),f.x),mix(mineralHash(i+vec3(0,1,1)),mineralHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;

// Silhouette fractures belong to Blender. Separate geological exposure and
// six-metre grain retain a useful material scale from both flight and close road.
export function finishVeinedObsidian(
  material,
  texture,
  exposureTexture,
  { copper = false, weathered = false, jade = false, sheltered = false } = {},
) {
  material.map = texture;
  material.bumpMap = null;
  // Pigment and physical finish share continuous world-space fields across
  // authored face boundaries; upward ledges retain a rough weathered rind.
  material.color.set(
    jade ? '#65c9b0' : copper ? '#ca9875' : weathered ? '#9b9aab' : '#b699ac',
  );
  if (jade) {
    material.emissive.set('#167c6d');
    material.emissiveIntensity = 0.29;
  }
  material.roughness = sheltered ? 0.63 : 0.29;
  material.metalness = copper ? 0.42 : 0.14;
  material.envMapIntensity = sheltered ? 0.44 : 1.05;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.mineralExposure = { value: exposureTexture };
    shader.vertexShader =
      'varying vec3 mineralWorld;varying vec3 mineralWorldNormal;\n' +
      replaceShader(
        shader.vertexShader,
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vec4 mineralPosition=vec4(position,1.);
      #ifdef USE_BATCHING
        mineralPosition=batchingMatrix*mineralPosition;
      #endif
      #ifdef USE_INSTANCING
        mineralPosition=instanceMatrix*mineralPosition;
      #endif
      mineralWorld=(modelMatrix*mineralPosition).xyz;
      mineralWorldNormal=inverseTransformDirection(transformedNormal,viewMatrix);
    `,
      );
    shader.fragmentShader =
      'varying vec3 mineralWorld;varying vec3 mineralWorldNormal;uniform sampler2D mineralExposure;\n' +
      mineralNoise +
      replaceShader(
        replaceShader(
          replaceShader(
            replaceShader(
              replaceShader(
                shader.fragmentShader,
                // COLOR_0 is Blender's baked contact occlusion, not mineral pigment.
                '#include <color_fragment>',
                '',
              ),
              '#include <aomap_fragment>',
              `#include <aomap_fragment>
        // A down-facing fracture sees the dark foot of the formation.
        // A sky probe by itself reflects the bright horizon up into vaults.
        #ifdef USE_MAP
        float skyOpening=smoothstep(-.83,.18,mineralWorldNormal.y);
        reflectedLight.indirectSpecular*=mix(.16,1.,skyOpening);
        #endif
        #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        float mineralOcclusion=clamp(vColor.r,.45,1.);
        reflectedLight.indirectDiffuse*=mineralOcclusion;
        #if defined(USE_ENVMAP) && defined(STANDARD)
        reflectedLight.indirectSpecular*=computeSpecularOcclusion(saturate(dot(geometryNormal,geometryViewDir)),mineralOcclusion,material.roughness);
        #endif
        #endif`,
            ),
            '#include <map_fragment>',
            `#ifdef USE_MAP
        vec3 axis=pow(abs(mineralWorldNormal),vec3(4.));axis/=max(.0001,axis.x+axis.y+axis.z);
        vec3 p=mineralWorld/6.;
        vec3 grain=texture2D(map,p.zy).rgb*axis.x+texture2D(map,p.xz).rgb*axis.y+texture2D(map,p.xy).rgb*axis.z;
        float face=mineralNoise(mineralWorld*vec3(.007,.0025,.007));
        float strain=mineralNoise(mineralWorld*vec3(.013,.004,.013)+face*2.);
        vec3 q=mineralWorld/vec3(50.,260.,50.)+vec3(face*.36,strain*.08,face*.34);
        vec3 exposure=texture2D(mineralExposure,q.zy).rgb*axis.x+texture2D(mineralExposure,q.xz).rgb*axis.y+texture2D(mineralExposure,q.xy).rgb*axis.z;
        float mineralMass=dot(exposure,vec3(.2126,.7152,.0722));
        float mineralGrain=dot(grain,vec3(.2126,.7152,.0722));
        float fine=clamp(mineralGrain/.045,.55,1.6);
        float ledgeExposure=smoothstep(-.12,.65,mineralWorldNormal.y);
        float exposed=smoothstep(.3,.7,strain)*ledgeExposure;
        // A continuous weather front crosses neighboring fracture faces.
        // Upward ledges retain more worn rind than sheltered fresh cheeks.
        float rindCoverage=smoothstep(.28,.76,face*.65+strain*.35+ledgeExposure*.18)*(.35+.65*ledgeExposure);
        vec3 silica=mix(vec3(.91,.96,1.09),vec3(1.15,1.08,1.01),exposed*.65);
        // Hematite-rich folds cut through cooler glass. A stretched, warped
        // field breaks the copper and verdigris into discontinuous stringers.
        float seam=exposure.r-exposure.b;
        float inclusion=smoothstep(.003,.027,seam)*smoothstep(.26,.6,strain);
        float lightFace=smoothstep(-.43,.86,dot(mineralWorldNormal,vec3(-.65,.5,.57)));
        float oxide=smoothstep(.35,.8,face+.14*strain)*(.28+.72*lightFace);
        float substrateExposure=.61+rindCoverage*.15;
        vec3 bodyColor=mix(vec3(.023+face*.025),exposure,substrateExposure);
        diffuseColor.rgb*=bodyColor*3.48*mix(1.,fine,.26)*(.55+strain*.85)*silica;
        diffuseColor.rgb*=mix(vec3(.69,.83,1.06),vec3(1.31,.81,.76),oxide);
        diffuseColor.rgb+=vec3(.17,.079,.038)*inclusion;
        totalEmissiveRadiance*=.29+smoothstep(.014,.062,mineralMass)*1.35;
        vec3 mineralGlaze=mix(vec3(.008,.044,.065),vec3(.068,.025,.023),oxide);
        float grazing=1.-abs(dot(normalize(cameraPosition-mineralWorld),normalize(mineralWorldNormal)));
        totalEmissiveRadiance+=mineralGlaze*(.10+grazing*grazing*.54)*(.45+strain);
        totalEmissiveRadiance+=vec3(.052,.023,.01)*inclusion;
        // Height uses a filtered geological signal, never the sharp albedo grain.
        // Treating every bright fleck as metres of relief creates specular glitter.
        vec3 reliefExposure=texture2D(mineralExposure,q.zy,2.).rgb*axis.x+texture2D(mineralExposure,q.xz,2.).rgb*axis.y+texture2D(mineralExposure,q.xy,2.).rgb*axis.z;
        float mineralRelief=(face-.5)*(1.1+rindCoverage*.65)+dot(reliefExposure,vec3(.2126,.7152,.0722))*substrateExposure*2.+mineralGrain*.008*(1.-smoothstep(.3,2.2,length(fwidth(mineralWorld))));
        #endif`,
          ),
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        #ifdef USE_MAP
        // A continuous exposure field varies the dielectric finish. Upward
        // ledges stay matte so the pale road is not mirrored into the mineral.
        float wear=(face-.5)*.3+smoothstep(.025,.08,mineralMass)*.2-exposed*.04;
        roughnessFactor=clamp(mix(.32,.73,rindCoverage)+wear*.45-inclusion*.16,.29,.9);
        float ceiling=1.-smoothstep(-.89,-.16,mineralWorldNormal.y);
        roughnessFactor=max(roughnessFactor,mix(roughness,.84,max(ceiling,ledgeExposure)));
        #endif`,
        ),
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        #ifdef USE_MAP
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),rx=cross(sy,normal),ry=cross(normal,sx);
        float det=dot(sx,rx);
        normal=normalize(normal-sign(det)*(dFdx(mineralRelief)*rx+dFdy(mineralRelief)*ry)/max(abs(det),.00001));
        #endif`,
      );
  };
  // All mineral surfaces share this program and the same physical field.
  material.customProgramCacheKey = () => 'veined-obsidian-v1';
  material.needsUpdate = true;
}
