import { MathUtils, Vector2, Vector3 } from 'three';

// Use actual velocity on every course. Ease in off the line, then lengthen
// streaks linearly through 700 km/h. The soft tail leaves room for fast dives.
export function racingBlurStrength({
  speed = 0,
  boost = 0,
  catapulting = false,
}) {
  const kmh = Math.max(0, speed * 3.6);
  const ramp = MathUtils.smoothstep(kmh, 0, 260);
  const drive = Math.min(kmh, 700) * 0.0004;
  const overspeed = 0.08 * -Math.expm1(-Math.max(0, kmh - 700) / 200);
  // Neither boost nor a Vector strip should flatten the high-speed curve.
  const surge = catapulting ? 0.045 : 0.025 * MathUtils.clamp(boost, 0, 1);
  return ramp * (drive + surge) + overspeed;
}

// Peripheral world streaking, with a clear road aim and a tracked sharp craft.
// One existing postprocess slot, no motion history or additional render target.
export const racingLens = {
  uniforms: {
    tDiffuse: { value: null },
    strength: { value: 0 },
    pressure: { value: 0 },
    time: { value: 0 },
    craftCenter: { value: new Vector2(0.5, 0.25) },
    craftRadius: { value: 0.1 },
  },
  vertexShader: `
    varying vec2 racingUv;
    void main() {
      racingUv=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float strength;
    uniform float pressure;
    uniform float time;
    uniform vec2 craftCenter;
    uniform float craftRadius;
    #ifdef RACING_SUBJECTS
      uniform vec4 subjects[RACING_SUBJECTS];
      uniform int subjectCount;
      uniform float aspect;
    #endif
    varying vec2 racingUv;
    void main() {
      vec2 radial=racingUv-vec2(.5,.52);
      float edge=smoothstep(.13,.48,length(radial*vec2(1.15,1.)));
      vec2 hullMetric=vec2(1.,.82);
      float fromCraft=length((racingUv-craftCenter)*hullMetric);
      float craft=smoothstep(craftRadius,craftRadius+.13,fromCraft);
      // Bring the bottom corners in first, then widen the rush at race speed.
      float foreground=1.-smoothstep(.30,.66,racingUv.y);
      float shoulder=smoothstep(.27,.50,abs(radial.x))*.63;
      float spread=smoothstep(.026,.09,strength);
      float sector=mix(mix(.22,1.,max(foreground,shoulder)),1.,spread);
      vec2 stride=radial*strength*edge*craft*sector;
      #ifdef RACING_SUBJECTS
        // Nearby vehicles travelling with the pilot have much less
        // relative motion than the scenery. Feather into the full streak.
        float focus=0.;
        for(int i=0;i<RACING_SUBJECTS;i++) {
          if(i>=subjectCount)break;
          vec4 spot=subjects[i];
          vec2 delta=(racingUv-spot.xy)*vec2(aspect,1.);
          float falloff=smoothstep(.48,1.55,length(delta)/spot.z);
          focus=max(focus,(1.-falloff)*spot.w);
        }
        stride*=1.-.82*focus;
      #endif
      // A long tap near the silhouette must not collect the craft's image.
      stride*=min(1.,max(0.,fromCraft-craftRadius)/max(length(stride*hullMetric),.00001));
      if(dot(stride,stride)<.00000001) {
        gl_FragColor=texture2D(tDiffuse,racingUv);
        return;
      }
      vec4 streak=vec4(0.);
      // Spatially stagger taps instead of repeating hard silhouettes at fixed
      // offsets. A fixed screen-space phase avoids temporal noise/shimmer.
      vec3 noise=fract(vec3(gl_FragCoord.xyx)*.1031);
      noise+=dot(noise,noise.yzx+33.33);
      float jitter=fract((noise.x+noise.y)*noise.z);
      // Shorter strides need fewer taps. Fade in each extra tap as the
      // sample budget grows to keep the transition smooth.
      float samples=mix(12.,24.,smoothstep(.026,.14,strength));
      float weights=0.;
      for(int i=0;i<24;i++) {
        float share=clamp(samples-float(i),0.,1.);
        if(share<=0.) break;
        float amount=min((float(i)+.5+(jitter-.5)*.65)/samples,1.);
        float weight=(1.-amount*.65)*share;
        streak+=texture2D(tDiffuse,clamp(racingUv-stride*amount,vec2(0.),vec2(1.)))*weight;
        weights+=weight;
      }
      streak/=weights;
      // Sparse pressure filaments skim the very edge, never the racing line.
      float angle=atan(radial.y,radial.x);
      float strand=pow(abs(sin(angle*23.+sin(angle*7.)*1.7)),96.);
      float travel=fract(length(radial)*2.8-time*(1.8+pressure)+sin(angle*13.));
      float dash=smoothstep(.18,.45,travel)*(1.-smoothstep(.45,.8,travel));
      float rim=smoothstep(.37,.62,length(radial*vec2(1.1,1.)));
      streak.rgb+=vec3(.19,.43,.7)*strand*dash*rim*pressure*.22*craft;
      gl_FragColor=streak;
    }`,
};

// Opt in only on courses with moving subjects. A short list of projected
// centres keeps the existing blur pass, with no extra texture or draw.
export function trackRacingSubjects(
  pass,
  { positions, radius, fadeStart = 86, fadeEnd = 135 },
) {
  const capacity = 8;
  const centres = new Float32Array(capacity * 4);
  const point = new Vector3();
  pass.material.defines.RACING_SUBJECTS = capacity;
  const { uniforms } = pass;
  uniforms.subjects = { value: centres };
  uniforms.subjectCount = { value: 0 };
  uniforms.aspect = { value: 1 };
  return (camera) => {
    camera.updateMatrixWorld();
    uniforms.aspect.value = camera.aspect;
    let count = 0;
    for (const centre of positions() ?? []) {
      point.copy(centre).applyMatrix4(camera.matrixWorldInverse);
      const depth = -point.z;
      if (depth < 6 || depth >= fadeEnd) continue;
      point.applyMatrix4(camera.projectionMatrix);
      const size = Math.min(
        0.32,
        (camera.projectionMatrix.elements[5] * radius) / (2 * depth),
      );
      if (
        Math.abs(point.x) > 1 + (3.1 * size) / camera.aspect ||
        Math.abs(point.y) > 1 + 3.1 * size
      )
        continue;
      const i = count++ * 4;
      centres[i] = point.x * 0.5 + 0.5;
      centres[i + 1] = point.y * 0.5 + 0.5;
      centres[i + 2] = size;
      centres[i + 3] = 1 - MathUtils.smoothstep(depth, fadeStart, fadeEnd);
      if (count === capacity) break;
    }
    uniforms.subjectCount.value = count;
  };
}
