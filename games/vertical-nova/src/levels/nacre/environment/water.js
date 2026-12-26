import * as T from 'three';
import {
  NACRE_SKY_YAW,
  NACRE_HORIZON_COLOR,
  NACRE_WATER_COLOR,
} from './atmosphere.js';
import { createNacreOceanNormals } from './ocean-normals.js';
import { createNacreOceanReflection } from './ocean-reflection.js';
import {
  createNacreOceanGeometry,
  NACRE_WAVE_GLSL,
  NACRE_WAVE_HEIGHT_BOUND,
  NACRE_WAVE_HORIZONTAL_BOUND,
  NACRE_OCEAN_PROFILE,
} from './ocean-waves.js';

export function createNacreWater(
  size,
  waterY,
  {
    skyTexture = null,
    track = null,
    horizon = size,
    contacts = [],
    breach = null,
  } = {},
) {
  // The fixed grid uses world metres. A vertex farther outside one clip
  // plane than a cell diagonal plus a full swell cannot belong to any
  // visible triangle, even when its neighbours move in the opposite phase.
  const guard =
    Math.SQRT2 * NACRE_OCEAN_PROFILE.mesh.farSpacing +
    Math.hypot(NACRE_WAVE_HEIGHT_BOUND, NACRE_WAVE_HORIZONTAL_BOUND);
  const rippleTexture = createNacreOceanNormals(256, { foam: true });
  const material = new T.ShaderMaterial({
    name: 'Nacre / living two-sided ocean',
    defines: {
      ...(track &&
        horizon === size && { NACRE_WAVE_GUARD: Math.ceil(guard).toFixed(1) }),
      ...(breach && { NACRE_UPWELLING: 1 }),
      ...(skyTexture && { NACRE_SKY_REFLECTION: 1 }),
      ...(contacts.length && { NACRE_SEA_CONTACT: 1 }),
    },
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    depthWrite: true,
    uniforms: {
      rippleTexture: { value: rippleTexture },
      time: { value: 0 },
      wetness: { value: 0 },
      upwelling: { value: breach },
      nearSurface: { value: 1 },
      stormSky: { value: skyTexture },
      skyYaw: { value: NACRE_SKY_YAW },
      seaHaze: { value: NACRE_HORIZON_COLOR },
      trenchHaze: { value: NACRE_WATER_COLOR },
      trenchDensity: { value: 0 },
    },
    vertexShader: `
      uniform float time;
      uniform mat4 reflectionMatrix;
      #ifdef NACRE_UPWELLING
        uniform vec4 upwelling;
      #endif
      attribute vec3 waveShelter;
      attribute vec3 waveResolution;
      #ifdef NACRE_SEA_CONTACT
        attribute float seaContact;
        varying float wash;
      #endif
      varying vec3 worldPosition;
      varying vec2 oceanCoordinate;
      varying vec3 oceanNormal;
      varying vec3 waveData;
      #ifdef NACRE_UPWELLING
        varying float openWater;
        varying float breaker;
      #endif
      varying vec4 reflectionCoordinate;
      ${NACRE_WAVE_GLSL}
      void main() {
        vec4 world=modelMatrix*vec4(position,1.);
        #ifdef NACRE_WAVE_GUARD
          vec4 clip=projectionMatrix*viewMatrix*world;
          // Use the row lengths to convert the guard to homogeneous
          // clip coordinates. This also covers an off-axis projection.
          mat4 rows=transpose(projectionMatrix);
          vec2 extent=vec2(
            length(sign(clip.x)*rows[0].xyz-rows[3].xyz),
            length(sign(clip.y)*rows[1].xyz-rows[3].xyz));
          if(any(greaterThan(abs(clip.xy)-clip.w,NACRE_WAVE_GUARD*extent))){
            gl_Position=clip;
            return;
          }
        #endif
        oceanCoordinate=world.xz;
        NacreOcean wave=nacreOcean(world.xz,time,waveShelter,waveResolution);
        #ifdef NACRE_UPWELLING
          // A pressure dome rises in the sheltered patch just ahead of
          // the crown. Its slope bends the actual storm reflections.
          openWater = smoothstep(10.,42.,waveResolution.x);
          vec2 delta=world.xz-upwelling.xy;
          float dome=upwelling.z*exp(-dot(delta,delta)/5380.);
          float r=length(delta);
          float ring=(r-42.-upwelling.w*21.)/24.;
          float pulse=smoothstep(0.,.85,upwelling.w)*(1.-smoothstep(1.3,3.6,upwelling.w));
          float washOut=pulse*exp(-ring*ring);
          breaker=washOut + dome*.019;
          // Replace the broken surface under the dome. Keep the towed
          // waves within the same vertical bound as a full storm front.
          float lift=dome/62.;
          wave.displacement.y=mix(wave.displacement.y,62.,lift);
          wave.displacement.y=mix(wave.displacement.y,43.,.40*washOut);
          wave.normal=mix(wave.normal,vec3(0.,1.,0.),lift*.65);
          wave.normal=normalize(wave.normal+vec3(delta.x,0.,delta.y)*dome/2690.);
          wave.crest+=dome*.034;
          wave.compression+=dome*.012;
        #endif
        reflectionCoordinate=reflectionMatrix*world;
        world.xyz+=wave.displacement;
        oceanNormal=wave.normal;
        waveData=vec3(wave.displacement.y,wave.crest,wave.compression);
        #ifdef NACRE_SEA_CONTACT
          wash=seaContact;
        #endif
        worldPosition=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }
    `,
    fragmentShader: `
      varying vec3 worldPosition;
      varying vec2 oceanCoordinate;
      varying vec3 oceanNormal;
      varying vec3 waveData;
      #ifdef NACRE_UPWELLING
        varying float openWater;
        varying float breaker;
      #endif
      varying vec4 reflectionCoordinate;
      uniform sampler2D rippleTexture;
      uniform sampler2D sceneReflection;
      uniform float reflectionReady;
      uniform float time;
      uniform float wetness;
      uniform float nearSurface;
      uniform sampler2D stormSky;
      uniform float skyYaw;
      uniform vec3 seaHaze;
      #ifdef NACRE_SEA_CONTACT
        varying float wash;
      #endif
      uniform vec3 trenchHaze;
      uniform float trenchDensity;
      float hash(vec2 p) {
        vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float cloudShadow(vec2 p) {
        vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
        float a=hash(i),b=hash(i+vec2(1,0)),c=hash(i+vec2(0,1)),d=hash(i+vec2(1,1));
        return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);
      }
      vec3 skyRadiance(vec3 ray) {
        #ifdef NACRE_SKY_REFLECTION
          vec2 uv=vec2(fract(atan(ray.z,ray.x)/6.28318530718+skyYaw),asin(clamp(ray.y,-1.,1.))/3.14159265359+.5);
          // A rough cone keeps the sky opening visible even when a pair of
          // ripples reflects opposite sides of the wrapped panorama.
          vec3 radiance=textureLod(stormSky,uv,3.5).rgb*.85;
          return mix(radiance,seaHaze,(1.-smoothstep(-.025,.075,ray.y))*.82);
        #else
          return mix(vec3(.040,.087,.110),vec3(.20,.29,.30),smoothstep(.05,.8,ray.y));
        #endif
      }
      vec2 windChop(vec2 p,vec2 direction,float wavelength,float height,float speed,float phase,float footprint) {
        float k=6.2831853/wavelength;
        float fade=1.-smoothstep(.65,2.6,k*footprint);
        vec2 crosswind=vec2(-direction.y,direction.x);
        float bend=dot(crosswind,p)*.024+phase;
        float angle=k*(dot(direction,p)-time*speed)+sin(bend)*.8+phase;
        return height*cos(angle)*(k*direction+.0192*cos(bend)*crosswind)*fade;
      }
      void main() {
        vec2 p=oceanCoordinate;
        vec3 view=normalize(cameraPosition-worldPosition);
        float surfaceDistance=length(cameraPosition-worldPosition);
        float footprint=max(length(dFdx(p)),length(dFdy(p)));
        vec2 wind=vec2(.94,.342);
        vec2 across=vec2(-wind.y,wind.x);
        vec2 windUV=vec2(dot(p,wind),dot(p,across));
        float detailVisibility=1.-smoothstep(5.,20.,footprint);
        // Mipmapped wind ripples carry small highlights, independently of the
        // long geometric swell. Unequal scales/drifts avoid a scrolling tile.
        vec4 rippleA=texture2D(rippleTexture,windUV/vec2(115.,185.)-vec2(time*.013,0.));
        vec4 rippleB=texture2D(rippleTexture,(windUV.yx+vec2(39.,71.))/vec2(61.,94.)+vec2(time*.008,-time*.004));
        vec2 ripples=((rippleA.rg*2.-1.)*.34+(rippleB.gr*2.-1.)*.2)*detailVisibility;
        vec2 chop=windChop(p,vec2(.94,.342),39.,.95,7.6,.7,footprint)
          +windChop(p,vec2(.99,-.141),27.,.61,6.3,2.3,footprint)
          +windChop(p,vec2(.766,.643),19.,.37,5.1,4.7,footprint)
          +windChop(p,vec2(.866,.5),14.,.19,4.4,1.1,footprint);
        #ifdef NACRE_UPWELLING
          // Wind continues to corrugate distant fronts below the geometry
          // spacing. Resolve the shorter crossed swells in the normal only.
          vec2 offshore=windChop(p,vec2(.62,.785),140.,6.1,15.,1.6,footprint)
            +windChop(p,vec2(.927,-.375),96.,3.8,13.,2.7,footprint);
          chop+=openWater*offshore;
        #endif
        vec3 baseNormal=normalize(oceanNormal);
        vec3 normal=normalize(baseNormal+vec3(wind.x*ripples.x+across.x*ripples.y-chop.x,0.,wind.y*ripples.x+across.y*ripples.y-chop.y));
        float broad=cloudShadow(p*.006-wind*time*.009);
        float patchLight=smoothstep(.22,.8,broad);
        vec3 sun=normalize(vec3(-.55,.72,.42));
        float elevation=smoothstep(-17.,15.,waveData.x);
        float crest=smoothstep(.12,.32,waveData.y);
        // B holds broken cell walls; A holds the advected density field.
        // Compression concentrates fresh aerated water along real wave
        // fronts. Its trailing lace stretches with the wind and drains.
        vec2 whitewater=texture2D(rippleTexture,(windUV-vec2(4.8,.42)*time)/vec2(56.,166.)+ripples*.031).ba;
        // Wind tears gaps between breakers. A broad gust field and the
        // forward slope determine which part of each crest actually spills.
        float gust=texture2D(rippleTexture,(windUV-vec2(time*9.,0.))/vec2(380.,540.)).a;
        float face=smoothstep(-.36,.27,dot(baseNormal.xz,wind));
        float pressure=smoothstep(.018,.087,waveData.z);
        float breaking=pressure*crest*(.46+.54*face)*(.48+.52*smoothstep(.10,.61,gust));
        float density=.52*whitewater.y+.32*rippleA.a+.16*rippleB.a;
        float film=max(whitewater.x,rippleB.b*.74);
        float cap=smoothstep(.38,.76,density+.32*breaking-.065);
        float churn=breaking*(.12+.68*cap+.39*film);
        float fringe=smoothstep(.005,.055,waveData.z)*smoothstep(.07,.20,waveData.y);
        float lace=max(rippleA.b,whitewater.x*.72);
        float residue=fringe*lace*(.07+.46*rippleB.a)*(1.-.71*breaking);
        float foamFade=(1.-smoothstep(2200.,5300.,surfaceDistance))*(1.-smoothstep(13.,48.,footprint));
        float foam=clamp((churn+residue)*foamFade,0.,.94);
        #ifdef NACRE_SEA_CONTACT
          // Spindrift tears apart at the foot of each spire and stem.
          // Keep the strands on the displaced surface and let them
          // recede between rollers, using the same wind and film as caps.
          float spill=smoothstep(.24,.86,wash+.46*(density-.5));
          float impact=spill*(.38+.72*film+.42*density)*(.72+.28*elevation);
          #ifdef NACRE_UPWELLING
            // Interference behind each rock tears the white collar into
            // streamers. Troughs expose pockets of deep, clear water.
            float eddies = density*.38 + gust*.26 + film*.18 + rippleA.a*.18;
            float churned = smoothstep(.32,.73,eddies+.11*breaking+.08*wash);
            impact=spill*(.13+churned*.61+.39*film)*(.42+.48*elevation);
          #endif
          foam=max(foam,min(.91,impact*foamFade));
          cap=max(cap,spill*.81);
        #endif
        // These branches are uniform across the draw. Only crossings need both sides.
        #ifdef NACRE_UPWELLING
          float aeration=smoothstep(.12,.78,breaker)*(.51+.64*film+.33*density);
          foam=max(foam, min(.98, aeration));
        #endif
        vec3 surface=vec3(0.);
        if(wetness<1.) {
          float facing=clamp(dot(normal,view),0.,1.);
          float grazing=pow(1.-facing,5.);
          float fresnel=.02+.98*grazing;
          vec3 skyRay=reflect(-view,normal);
          vec3 reflected=skyRadiance(skyRay);
          if(reflectionReady>.0) {
            // A small, throttled mean-plane reflection grounds nearby architecture.
            // Fade its projection edges and distance before it can dominate swells.
            vec2 reflectionUV=reflectionCoordinate.xy/max(.001,reflectionCoordinate.w)+normal.xz*.009;
            float reflectionValid=smoothstep(.025,.14,reflectionUV.x)*smoothstep(.025,.14,reflectionUV.y)
              *(1.-smoothstep(.86,.975,reflectionUV.x))*(1.-smoothstep(.86,.975,reflectionUV.y));
            float localReflection=reflectionValid*(1.-smoothstep(240.,900.,surfaceDistance))*(1.-wetness);
            vec2 mirrorUV=clamp(reflectionUV,.008,.992);
            vec2 spread=vec2(.0035,.005);
            vec3 mirror=texture2D(sceneReflection,mirrorUV).rgb*.4;
            mirror+=texture2D(sceneReflection,mirrorUV+spread).rgb*.15;
            mirror+=texture2D(sceneReflection,mirrorUV-spread).rgb*.15;
            mirror+=texture2D(sceneReflection,mirrorUV+vec2(spread.x,-spread.y)).rgb*.15;
            mirror+=texture2D(sceneReflection,mirrorUV+vec2(-spread.x,spread.y)).rgb*.15;
            reflected=mix(reflected,mirror,localReflection*.22);
          }
          // A dark trough sees the opposing flank; only sky-facing facets
          // catch the pearl break in the storm. Light passes through thin lips.
          float light=.57+.23*patchLight+.29*max(0.,dot(baseNormal,sun));
          float skyAccess=smoothstep(-.17,.13,skyRay.y)*(.42+.58*elevation);
          float backlight=smoothstep(-.15,.86,dot(-view,sun));
          vec3 deep=mix(vec3(.003,.012,.027),vec3(.008,.052,.073),elevation);
          vec3 through=vec3(.002,.146,.124)*crest*(.43+.76*backlight)*(.55+.45*facing);
          surface=mix((deep+through)*light,reflected*vec3(.78,.91,.98),(.095+fresnel*.86)*skyAccess);
          float glint=pow(clamp(dot(skyRay,sun),0.,1.),90.);
          surface+=vec3(.74,.69,.58)*glint*detailVisibility*skyAccess;
          vec3 froth=mix(vec3(.25,.43,.49),vec3(.81,.91,.98),cap)*light;
          #ifdef NACRE_UPWELLING
            froth+=vec3(.24,.59,.63)*aeration;
          #endif
          surface=mix(surface,froth,foam);
        }
        vec3 ceiling=vec3(0.);
        if(wetness>0.) {
          // Beneath the sea, resolve wind facets inside the swell's Snell
          // window. Narrow creases disappear first as the footprint widens.
          vec3 undersideNormal=-normalize(mix(baseNormal,normal,.74));
          float undersideFacing=clamp(dot(undersideNormal,view),0.,1.);
          vec3 internalRay=reflect(-view,undersideNormal);
          float reflectedDepth=smoothstep(.04,.88,max(0.,-internalRay.y));
          float broadVisibility=1.-smoothstep(.5,2.,footprint*.006);
          float broadRadiance=mix(.5,patchLight,broadVisibility);
          ceiling=mix(vec3(.014,.096,.164),vec3(.003,.021,.058),reflectedDepth);
          ceiling*=.72+.64*broadRadiance;
          float waterToAir=1.333;
          float transmissionSquare=1.-waterToAir*waterToAir*(1.-undersideFacing*undersideFacing);
          float transmittedFacing=sqrt(max(0.,transmissionSquare));
          float perpendicular=(waterToAir*undersideFacing-transmittedFacing)/max(.0001,waterToAir*undersideFacing+transmittedFacing);
          float parallel=(undersideFacing-waterToAir*transmittedFacing)/max(.0001,undersideFacing+waterToAir*transmittedFacing);
          float internalFresnel=clamp(.5*(perpendicular*perpendicular+parallel*parallel),0.,1.);
          float criticalWidth=max(.025,fwidth(transmissionSquare)*1.5);
          float transmissionWeight=(1.-internalFresnel)*smoothstep(0.,criticalWidth,transmissionSquare);
          // The explicit direction remains finite during total internal reflection;
          // those fragments have zero transmission and cannot sample the zenith.
          vec3 transmitted=waterToAir*(-view)+(waterToAir*undersideFacing-transmittedFacing)*undersideNormal;
          vec3 exitRay=normalize(transmitted);
          vec3 transmittedSky=skyRadiance(exitRay);
          float opening=pow(clamp(dot(exitRay,sun),0.,1.),28.);
          vec3 filteredSky=transmittedSky*vec3(.64,1.39,1.92)+vec3(.007,.045,.070);
          filteredSky+=vec3(2.4,2.9,3.1)*opening*detailVisibility;
          ceiling=mix(ceiling,filteredSky,transmissionWeight);
          // Entrained air backlights the thin edges of the breaking fronts
          // even outside the direct sky window. Use the same advected foam
          // field as the upper surface, with finer filaments around each cap.
          float lip=smoothstep(.08,.64,undersideFacing);
          float bubble=foam*(.12+.43*film+.45*density)+.1*lace*smoothstep(.55,.79,density)*detailVisibility;
          float flecks=smoothstep(.54,.79,density)*(.15+.85*film)*detailVisibility;
          float dapple=(.18+.82*broadRadiance)*(.08+.92*lip);
          ceiling+=vec3(.76,1.63,2.02)*(bubble+flecks*(.19+.91*foam))*dapple;
          // The optical ceiling travels through water to the camera. Absorb
          // long red/green paths before the existing scene-distance treatment;
          // a restrained in-water scatter term keeps distant troughs coherent.
          // Near crossings retain the original interface response as path→0.
          vec3 ceilingTransmission=exp(-vec3(.0060,.0030,.0021)*surfaceDistance);
          vec3 ceilingScatter=vec3(.018,.077,.102)*.5;
          ceiling=ceiling*ceilingTransmission+ceilingScatter*(1.-ceilingTransmission);
        }
        vec3 color=mix(surface,ceiling,wetness);
        float distanceFade=1.-exp(-pow(surfaceDistance*.00020,1.35));
        #ifdef NACRE_UPWELLING
          distanceFade=max(distanceFade,openWater*smoothstep(580.,3300.,surfaceDistance)*.88);
        #endif
        color=mix(color,mix(seaHaze,vec3(.018,.077,.102),wetness),distanceFade*.8);
        // A local transparency window protects craft/road while the camera crosses.
        // Deep underwater and high above the sea keep the complete far surface.
        float crossingFade=mix(smoothstep(35.,110.,distance(cameraPosition.xz,p)),1.,nearSurface);
        float opacity=mix(.975,.90,wetness)*crossingFade;
        // Discard the crossing window before writing depth. Offshore crests
        // occlude their own far slopes rather than blending through each other.
        if(opacity<.01) discard;
        gl_FragColor=vec4(color,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Match the exp2 haze on geometry beneath the sea. A different
        // far colour on the ceiling silhouettes fully fogged island roots.
        float depth=trenchDensity/max(gl_FragCoord.w,.00001);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(trenchHaze,1.)).rgb,wetness*(1.-exp(-depth*depth)));

      }
    `,
  });
  const geometries = {
    high: createNacreOceanGeometry(size, track, 'high', horizon, contacts),
    low: createNacreOceanGeometry(size, track, 'low', horizon, contacts),
  };
  const mesh = new T.Mesh(geometries.high, material);
  mesh.name = 'Nacre / ocean surface at y = ' + waterY;
  mesh.position.y = waterY;
  mesh.renderOrder = 2;
  mesh.userData.aoExclude = true;
  mesh.userData.geometries = Object.values(geometries);
  const reflection = createNacreOceanReflection(mesh, waterY);
  let disposed = false;
  mesh.userData.dispose = () => {
    if (disposed) return;
    disposed = true;
    reflection.dispose();
    rippleTexture.dispose();
  };
  let quality = 'high';
  mesh.userData.setQuality = (value) => {
    quality = value === 'low' ? 'low' : 'high';
    reflection.configure(quality);
    mesh.geometry = geometries[quality];
  };
  mesh.userData.getPresentation = () => ({
    version: NACRE_OCEAN_PROFILE.version,
    quality,
    time: material.uniforms.time.value,
    displaced: true,
    waveCount: NACRE_OCEAN_PROFILE.waves.length,
    heightBound: NACRE_WAVE_HEIGHT_BOUND,
    triangles: mesh.geometry.index.count / 3,
    highTriangles: geometries.high.index.count / 3,
    lowTriangles: geometries.low.index.count / 3,
    draws: 1,
    newTextures: 1,
    newRenderPasses: quality === 'high' ? 1 : 0,
    reflection: reflection.getPresentation(),
  });
  return mesh;
}

export function createNacreParticles(track, random) {
  const count = 1600;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const p = track.sample(random() * track.length).position;
    positions.set(
      [
        p.x + (random() - 0.5) * 280,
        Math.min(-5, p.y + (random() - 0.5) * 120),
        p.z + (random() - 0.5) * 280,
      ],
      i * 3,
    );
    phases[i] = random();
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setAttribute('phase', new T.BufferAttribute(phases, 1));
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, wetness: { value: 0 } },
    vertexShader: `
      attribute float phase;
      uniform float time;
      varying float alpha;
      void main() {
        vec3 p=position+vec3(sin(time*.07+phase*12.)*2.,sin(time*.11+phase*9.)*1.7,cos(time*.08+phase*8.)*2.);
        vec4 view=modelViewMatrix*vec4(p,1.);
        alpha=(.2+phase*.45)*(1.-smoothstep(80.,300.,-view.z));
        gl_PointSize=clamp((90.+phase*85.)/max(1.,-view.z),.5,2.2);
        gl_Position=projectionMatrix*view;
      }
    `,
    fragmentShader: `
      uniform float wetness;
      varying float alpha;
      void main() {
        float shape=1.-smoothstep(.15,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(.43,.72,.68,alpha*shape*wetness);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new T.Points(geometry, material);
  points.name = 'Nacre / drifting marine snow';
  points.userData.aoExclude = true;
  return points;
}
