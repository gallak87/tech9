import { MathUtils, Spherical, Vector3 } from 'three';

// Keep the same chassis and lens. Move on an arc around it, so even from
// an aft view the camera never cuts through the ship on its way to the seat.
export function createGarageCamera(camera, controls, fitHull, rearView) {
  const target = controls.target;
  let saved,
    transition,
    cabin,
    mode,
    lift = 0;
  const heading = () =>
    new Spherical().setFromVector3(camera.position.clone().sub(target));
  const pose = () => ({ target: target.clone(), orbit: heading(), lift });

  function framing() {
    controls.minAzimuthAngle = mode ? -1.15 : -Infinity;
    controls.maxAzimuthAngle = mode ? 1.15 : Infinity;
    controls.minPolarAngle = mode ? 0.48 : Math.PI / 3;
    controls.maxPolarAngle = mode ? 1.21 : Math.acos(rearView.y);
  }
  function fitSeat(reset = false) {
    const { group } = cabin.driver;
    const wide = mode === 'suit';
    const orbit = heading();
    if (reset) {
      orbit.theta = (saved.orbit.theta < 0 ? -1 : 1) * (wide ? 0.46 : 0.66);
      orbit.phi = wide ? 0.68 : 1.13;
    }
    const rise = MathUtils.smoothstep(orbit.phi, 0.68, 1.13);
    const span = MathUtils.lerp(0.51, 0.325, rise);
    const scale = group.scale.x;
    orbit.radius =
      (scale * Math.max(span, (span + 0.068) / camera.aspect)) /
      Math.tan(MathUtils.degToRad(camera.fov / 2));
    target.copy(group.position);
    target.y -= scale * MathUtils.lerp(0.17, 0.079, rise);
    target.z += scale * MathUtils.lerp(0.25, 0.045, rise);
    camera.position.setFromSpherical(orbit).add(target);
    camera.lookAt(target);
  }

  function apply({ orbit, target: focus, lift: amount }) {
    target.copy(focus);
    camera.position.setFromSpherical(orbit).add(target);
    camera.lookAt(target);
    lift = amount;
    cabin.canopy.setOpen(lift);
  }
  function finish() {
    if (!transition) return;
    apply(transition.to);
    transition = null;
    controls.enabled = true;
    controls.update();
  }
  function show(next, reducedMotion, returnDirection) {
    if (mode === next) return;
    const from = pose();
    if (!mode && !transition) saved = from;
    const duration = next && mode ? 360 : next ? 1050 : 870;
    mode = next;
    framing();
    if (mode) fitSeat(true);
    else {
      target.copy(saved.target);
      if (returnDirection) camera.position.copy(returnDirection).add(target);
      else camera.position.setFromSpherical(saved.orbit).add(target);
      fitHull();
    }
    const to = pose();
    to.lift = mode ? 1 : 0;
    transition = { from, to, duration, start: performance.now() };
    controls.enabled = false;
    if (reducedMotion) finish();
    else apply(from);
  }
  function step(time) {
    if (!transition) return false;
    const { from, to, start, duration } = transition;
    const t = MathUtils.clamp((time - start) / duration, 0, 1);
    if (t === 1) {
      finish();
      return false;
    }
    // Lift the canopy before approaching the glass. Let it settle last
    // on the way out. Interpolate distance logarithmically for even zoom.
    const open = mode
      ? MathUtils.smootherstep(t, 0, 0.62)
      : MathUtils.smootherstep(t, 0.38, 1);
    const blend = MathUtils.smootherstep(t, mode ? 0.13 : 0, mode ? 1 : 0.9);
    const a = from.orbit,
      b = to.orbit;
    const delta = Math.atan2(
      Math.sin(b.theta - a.theta),
      Math.cos(b.theta - a.theta),
    );
    apply({
      target: new Vector3().lerpVectors(from.target, to.target, blend),
      orbit: new Spherical(
        a.radius * (b.radius / a.radius) ** blend,
        MathUtils.lerp(a.phi, b.phi, blend),
        a.theta + delta * blend,
      ),
      lift: MathUtils.lerp(from.lift, to.lift, open),
    });
    return true;
  }
  return {
    attach(ship) {
      cabin = ship;
      mode = null;
      transition = saved = null;
      lift = 0;
      framing();
    },
    get inspecting() {
      return !!mode;
    },
    show,
    step,
    finish,
    fitSeat,
  };
}
