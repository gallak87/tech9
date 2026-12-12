import * as T from 'three';
import { saffronSandExposure, sandContact } from './track/sand.js';

// Route-aware shelter uses the actual interior interval, including banked deck.
// Absolute simulation time/seeded positions follow the weather reference's
// world-space layering; no static X/Z field or extra animation loop is used.
export function sampleSaffronAtmosphere(track, state = {}, contact) {
  const d =
    (((state.distance ?? 0) % track.length) + track.length) % track.length;
  const time = state.time ?? 0;
  const interior =
    T.MathUtils.smoothstep(
      d,
      track.landmarks.skullStart + 8,
      track.landmarks.skullStart + 40,
    ) *
    (1 -
      T.MathUtils.smoothstep(
        d,
        track.landmarks.skullEnd - 40,
        track.landmarks.skullEnd - 8,
      ));
  const sand =
    contact ?? saffronSandExposure(track, d, state.lateral ?? 0, time);
  const falls = [
    track.landmarks.sandfall - 40,
    track.landmarks.sandfall + 80,
    track.landmarks.skullStart + 60,
    track.landmarks.skullEnd - 80,
  ];
  const sandfall =
    Math.max(...falls.map((s) => Math.exp(-(((d - s) / 36) ** 2)))) * 0.45;
  return {
    shelter: interior,
    sand,
    sandfall,
    exposure:
      (1 - interior * 0.96) * Math.min(1, 0.12 + sand * 0.65 + sandfall),
  };
}

export function createSaffronDust(track, resources) {
  const geometry = resources.geometry(new T.BufferGeometry());
  const seed = new Float32Array(480 * 3);
  for (let i = 0; i < seed.length; i++)
    seed[i] = (((Math.sin(i * 78.233 + 19.37) * 43758.54) % 1) + 1) % 1;
  geometry.setAttribute('position', new T.BufferAttribute(seed, 3));
  const material = resources.material(
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { clock: { value: 0 }, strength: { value: 0 } },
      vertexShader: `uniform float clock; uniform float strength; varying float alpha;
      void main(){vec3 p=(position-.5)*vec3(150.,38.,190.);
        p.x=mod(p.x+clock*7.+75.,150.)-75.;p.y+=sin(position.z*30.+clock*.6)*1.5;
        vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(700./max(1.,-v.z),1.,2.6);
        alpha=strength*.25*smoothstep(1.,10.,-v.z);}`,
      fragmentShader: `varying float alpha;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.85,.68,.42,alpha*(1.-smoothstep(.1,1.,r)));}`,
    }),
  );
  const group = new T.Points(geometry, material);
  group.name = 'Saffron / sheltered world-space blowing grains';
  group.frustumCulled = false;
  let presentation = {};
  return {
    group,
    update({ state, camera, settings = {}, mode, time = 0, motion }) {
      const contact = sandContact(motion);
      presentation = sampleSaffronAtmosphere(track, state, contact);
      group.visible = !settings.reducedMotion && mode === 'racing';
      if (camera) group.position.copy(camera.position);
      geometry.setDrawRange(0, settings.quality === 'low' ? 160 : 480);
      material.uniforms.clock.value = time;
      material.uniforms.strength.value = presentation.exposure;
    },
    getPresentation: () => ({ ...presentation }),
  };
}

// The pilot sees the bow wave break across the two lower flanks of the
// canopy. Keep the sightline, instruments and centre of the glass clear.
function drawCanopyDust(ctx, w, h, time, strength, settings) {
  const reduced = settings.reducedMotion;
  const count = settings.quality === 'low' ? 56 : 104;
  const radius = Math.min(w * 0.29, h * 0.37);
  ctx.save();
  for (const side of [-1, 1]) {
    const x = side < 0 ? 0 : w;
    const y = h * 0.51;
    const veil = ctx.createRadialGradient(x, y, 0, x, y, radius);
    veil.addColorStop(0, '#ffc269bd');
    veil.addColorStop(0.52, '#dd8a3270');
    veil.addColorStop(1, '#be732900');
    ctx.globalAlpha = strength * (reduced ? 0.65 : 1);
    ctx.fillStyle = veil;
    ctx.fillRect(x, 0, -side * radius, h);
  }
  if (!reduced) {
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const seed = (i * 0.61803) % 1;
      const age = (i * 0.732 + time * (2 + seed)) % 1;
      const x = w * (0.5 + side * (0.19 + 0.12 * seed + 0.28 * age));
      const slope = 0.24 - ((i * 0.41421) % 1) * 0.77;
      const y = h * (0.5 + slope * (0.16 + 0.5 * age));
      const length = w * (0.002 + 0.017 * age * age);
      ctx.globalAlpha = strength * Math.min(0.89, 5 * age);
      ctx.strokeStyle = i % 3 ? '#ffdf9d' : '#683408b0';
      ctx.lineWidth = ((0.7 + 2.1 * seed * age) * h) / 900;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + side * length, y + length * slope);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function createSaffronScreenDust(track, host) {
  const canvas = host.ownerDocument.createElement('canvas');
  canvas.dataset.saffronDust = '';
  // Inserted between #world and #interface, so the HUD always draws on top.
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  });
  host.append(canvas);
  const ctx = canvas.getContext('2d');
  let last = -Infinity,
    spraying = false,
    visible = false;
  return {
    update({ state, settings = {}, mode, cockpit, motion }) {
      // The live host has only absolutely positioned children and can have
      // zero layout height. Match the laid-out overlay to the world canvas.
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        last = -Infinity;
      }
      const time = state?.time ?? 0;
      const contact = sandContact(motion);
      const canopy = Boolean(cockpit && contact && mode === 'racing');
      if (
        mode === 'racing' &&
        spraying === canopy &&
        time >= last &&
        time - last < 1 / 24
      )
        return;
      last = mode === 'racing' ? time : -Infinity;
      spraying = canopy;
      if (visible) ctx.clearRect(0, 0, w, h);
      visible = false;
      if (mode !== 'racing') return;
      const a = sampleSaffronAtmosphere(track, state, contact);
      const strength =
        Math.min(1, a.sand * 0.75 + a.sandfall) * (1 - a.shelter);
      if (strength < 0.01) return;
      visible = true;
      if (canopy) {
        const power =
          0.54 + 0.46 * T.MathUtils.smoothstep(Math.abs(state.speed), 0, 55);
        drawCanopyDust(ctx, w, h, time, contact * power, settings);
      }
      if (settings.reducedMotion) return;
      ctx.strokeStyle = `rgba(225,190,126,${strength * 0.28})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 32; i++) {
        const side = i % 2;
        const x = side
          ? w * (0.92 + 0.08 * ((i * 0.37 + time * 0.15) % 1))
          : w * (0.08 * ((i * 0.37 + time * 0.15) % 1));
        const y = h * ((i * 0.618 + time * 0.09) % 1);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (side ? 7 : -7), y + 3);
        ctx.stroke();
      }
    },
    reset() {
      last = -Infinity;
      visible = spraying = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
    dispose() {
      canvas.remove();
    },
  };
}
