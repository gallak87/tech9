import * as T from 'three';
import { createFieldEffects } from './field-effects.js';
import { equipmentById } from '../progression/catalog.js';

const clamp = T.MathUtils.clamp;
const tails = { jump: 0.58, injector: 1.15, lance: 0.34 };
const noSlots = [];

// Shared by the race and studio: effects stay in the craft's local frame and
// sample the equipment clock, so pause, replay and isolated auditions agree.
export function createEquipmentEffects(airframe, { fieldParent } = {}) {
  const group = new T.Group();
  group.name = 'Player equipment effects';
  // The parent supplies the transform. World pose is only needed for
  // resolving which facet took a hit.
  airframe.add(group);
  const geometries = new Set();
  const materials = new Set();
  const ownGeometry = (geometry) => (geometries.add(geometry), geometry);
  const ownMaterial = (material) => (materials.add(material), material);
  function branch(name) {
    const node = new T.Group();
    node.name = name;
    node.visible = false;
    group.add(node);
    return node;
  }
  function basic(color, opacity = 0) {
    return ownMaterial(
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: T.AdditiveBlending,
        toneMapped: false,
        side: T.DoubleSide,
      }),
    );
  }
  function flowMaterial(color, kind) {
    return ownMaterial(
      new T.ShaderMaterial({
        name: `Equipment / ${kind}`,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        toneMapped: false,
        uniforms: {
          color: { value: new T.Color(color) },
          strength: { value: 0 },
          time: { value: 0 },
          motion: { value: 1 },
        },
        vertexShader: `varying vec2 vUv;
        void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 vUv;
        uniform vec3 color; uniform float strength,time,motion;
        void main(){
          ${
            kind === 'conduit'
              ? `
            float packet=pow(max(0.,sin(vUv.x*17.-time*13.)),10.);
            float a=(.14+packet*.86*motion)*sin(vUv.x*3.14159);
          `
              : kind === 'airflow'
                ? `
            float edge=pow(max(0.,1.-abs(vUv.x-.5)*2.),1.8);
            float along=smoothstep(0.,.12,vUv.y)*(1.-smoothstep(.65,1.,vUv.y));
            float stream=.6+.4*pow(max(0.,sin(vUv.y*28.-time*16.)),6.)*motion;
            float a=edge*along*stream;
          `
                : `
            float edge=exp(-pow((vUv.x-.5)*4.8,2.));
            float along=smoothstep(0.,.045,vUv.y)*(1.-smoothstep(.08,1.,vUv.y));
            float a=edge*along*(.9+.1*sin(vUv.y*20.-time*18.)*motion);
          `
          }
          a*=strength;
          if(a<.004)discard;
          gl_FragColor=vec4(color*1.35,min(a,.82));
        }`,
      }),
    );
  }
  function mesh(parent, geometry, material, name) {
    const node = new T.Mesh(geometry, material);
    node.name = name;
    node.userData.aoExclude = node.userData.reflectionExclude = true;
    parent.add(node);
    return node;
  }
  // Crossed soft sheets give a compact plume without a solid conical shell.
  // Both taper away from the underside mounting point along local -Y.
  const jetGeometry = ownGeometry(new T.BufferGeometry());
  jetGeometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        -0.42, 0, 0, 0.42, 0, 0, -0.06, -1, 0, 0.06, -1, 0, 0, 0, -0.42, 0, 0,
        0.42, 0, -1, -0.06, 0, -1, 0.06,
      ],
      3,
    ),
  );
  jetGeometry.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      [0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1],
      2,
    ),
  );
  jetGeometry.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6]);
  const jump = branch('Jump Drive / underside impulse jets');
  const jumpMaterial = flowMaterial(0x76d9ff, 'impulse');
  const jumpJets = [-1, 1].flatMap((x) =>
    [-1, 1].map((z) => {
      const jet = mesh(
        jump,
        jetGeometry,
        jumpMaterial,
        'Jump / downward thrust',
      );
      jet.position.set(x * (z > 0 ? 0.65 : 1.05), -0.03, z * 1.5);
      return jet;
    }),
  );

  const injector = branch('Reserve Injector / inward energy conduits');
  const injectorMaterial = flowMaterial(0xa7f4bc, 'conduit');
  for (const side of [-1, 1]) {
    for (const lane of [0, 1]) {
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(side * (1.55 + lane * 0.12), 0.55, 0.2 - lane * 0.9),
        new T.Vector3(side * 1.42, 0.72, -0.7 - lane * 0.4),
        new T.Vector3(side * 1.25, 0.68, -1.9),
        new T.Vector3(side * 1.08, 0.58, -3.25),
      ]);
      mesh(
        injector,
        ownGeometry(new T.TubeGeometry(curve, 16, 0.075, 4, false)),
        injectorMaterial,
        'Injector / reservoir-to-engine feed',
      );
    }
  }

  const slipstream = branch('Slipstream Drive / trailing airflow');
  const slipMaterial = flowMaterial(0xa6d3ff, 'airflow');
  slipMaterial.forceSinglePass = true;
  const slipRibbons = [];
  for (const side of [-1, 1]) {
    for (const lane of [0, 1]) {
      const vertices = [],
        uvs = [],
        indices = [];
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(side * (2.6 + lane * 0.5), 0.3 + lane * 0.6, 4.2),
        new T.Vector3(side * (3.6 + lane * 0.6), 0.55 + lane * 0.6, -2),
        new T.Vector3(side * (3.1 + lane * 0.4), 0.4 + lane * 0.4, -8),
        new T.Vector3(side * 2.6, 0.3, -16),
      ]);
      for (let i = 0; i <= 20; i++) {
        const at = i / 20,
          point = curve.getPoint(at);
        const width = 0.18 + Math.sin(at * Math.PI) * 0.22;
        for (const edge of [-1, 1]) {
          vertices.push(point.x + edge * width, point.y, point.z);
          uvs.push((edge + 1) / 2, at);
        }
        if (i < 20) {
          const a = i * 2;
          indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const geometry = ownGeometry(new T.BufferGeometry());
      geometry.setAttribute(
        'position',
        new T.Float32BufferAttribute(vertices, 3),
      );
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      geometry.setIndex(indices);
      slipRibbons.push(
        mesh(slipstream, geometry, slipMaterial, 'Slipstream / aft ribbon'),
      );
    }
  }

  const fields = createFieldEffects(fieldParent ?? group);

  const lance = branch('Lance / rail recoil');
  const railMaterial = basic(0xff7124);
  const railCore = basic(0xffefba);
  const spine = new T.CatmullRomCurve3([
    new T.Vector3(1.62, 0.22, 0.9),
    new T.Vector3(1.18, 0.26, 2.45),
    new T.Vector3(0.68, 0.02, 3.2),
    new T.Vector3(0.45, -0.15, 4.64),
  ]);
  const channel = ownGeometry(new T.TubeGeometry(spine, 12, 0.175, 5, false));
  const filament = ownGeometry(new T.TubeGeometry(spine, 12, 0.07, 5, false));
  for (const side of [-1, 1]) {
    mesh(lance, channel, railMaterial, 'Lance / copper winding').scale.x = side;
    mesh(lance, filament, railCore, 'Lance / arc filament').scale.x = side;
  }
  const activation = new Map();
  let key = '',
    previous = [],
    lastTime = -Infinity;
  let disposed = false;
  function reset() {
    key = '';
    previous = [];
    lastTime = -Infinity;
    fields.reset();
    activation.clear();
    group.visible = false;
    for (const node of group.children) node.visible = false;
  }
  reset();
  return {
    group,
    reset,
    update({
      equipment,
      time = equipment?.time ?? 0,
      pose,
      mode,
      suspended = false,
      visible = !suspended &&
        ['racing', 'countdown', 'paused'].includes(mode) &&
        !!pose,
      reducedMotion = false,
      settings = {},
      events = [],
    } = {}) {
      if (disposed) return;
      // Rival frames carry scalar timers and activation events instead of
      // cloning the inventory and its HUD data for each ship every frame.
      const slots = equipment?.slots ?? noSlots;
      const next = slots.length
        ? slots.map((slot) => slot?.id ?? '').join(',')
        : '';
      if (key !== next || time < lastTime) {
        reset();
        key = next;
      }
      const low = settings.quality === 'low';
      const reduced = settings.reducedMotion ?? reducedMotion;
      for (const [i, slot] of slots.entries()) {
        if (!slot) continue;
        if (slot.remaining > (previous[i] ?? 0) + 0.5) {
          const item = equipmentById(slot.id);
          // Reconstruct an existing activation after restore instead of
          // drawing a fresh blast from a mid-cooldown snapshot.
          activation.set(
            slot.id,
            time -
              Math.max(0, (item?.cooldown ?? slot.remaining) - slot.remaining),
          );
        }
        previous[i] = slot.remaining;
      }
      for (const event of events) {
        if (event.type === 'equipment-activate')
          activation.set(event.payload?.kind, event.payload?.time ?? time);
      }
      lastTime = time;
      group.visible = visible;
      const age = (kind) => time - (activation.get(kind) ?? -Infinity);
      const pulse = (kind) => clamp(1 - age(kind) / tails[kind], 0, 1);
      const active = (kind) =>
        slots.find((slot) => slot?.id === kind)?.active ?? 0;
      const tune = (material, strength) => {
        material.uniforms.strength.value = strength * (reduced ? 0.58 : 1);
        material.uniforms.time.value = reduced ? 0 : time;
        material.uniforms.motion.value = reduced ? 0 : 1;
      };
      const jumpPulse = pulse('jump');
      jump.visible = jumpPulse > 0;
      tune(jumpMaterial, jumpPulse * 0.8);
      jumpJets.forEach((jet, i) => {
        jet.visible = !low || i % 2 === 0;
        jet.scale.set(
          0.8 + jumpPulse * 0.25,
          (reduced ? 1.15 : 3.4) * Math.sqrt(jumpPulse),
          0.8 + jumpPulse * 0.25,
        );
      });
      const injectorPulse = pulse('injector');
      injector.visible = injectorPulse > 0;
      tune(injectorMaterial, Math.sin(injectorPulse * Math.PI) * 0.8);
      injector.children.forEach((node, i) => {
        node.visible = !low || i % 2 === 0;
      });
      const slip = equipment?.slipstreamRemaining ?? active('slipstream');
      slipstream.visible = slip > 0;
      tune(
        slipMaterial,
        Math.min(1, slip / 0.3, 0.25 + age('slipstream') / 0.25) * 0.46,
      );
      slipRibbons.forEach((node, i) => {
        node.visible = !low || i % 2 === 0;
      });
      const thrusters = slots.find((slot) => slot?.id === 'thrusters');
      fields.update({
        time,
        pose,
        low,
        reduced,
        events,
        shieldRemaining:
          equipment?.shieldRemaining ??
          (equipment?.shield ? active('deflector') : 0),
        thrustersRemaining: equipment?.thrustersRemaining ?? thrusters?.active,
        thrustersDirection:
          equipment?.thrustersDirection ?? thrusters?.direction,
      });
      const lancePulse = pulse('lance');
      lance.visible = lancePulse > 0;
      const recoil = reduced ? 0 : Math.sin(Math.PI * lancePulse ** 4);
      lance.position.z = -0.84 * recoil;
      lance.scale.x = 1 + 0.25 * recoil;
      railMaterial.opacity = lancePulse ** 2 * (reduced ? 0.3 : 0.65);
      railCore.opacity = lancePulse * (reduced ? 0.42 : 0.9);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      fields.dispose();
      group.removeFromParent();
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
    },
  };
}
