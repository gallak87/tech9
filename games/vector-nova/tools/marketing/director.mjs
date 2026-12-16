// Serialized into the disposable recording tab by Playwright. All cue times
// are seconds on the MediaRecorder clock, including the handles on the take.
export function installDirector({ ramp, orbit }) {
  const take = window.__VN_MARKETING_RECORDING;
  if (ramp) {
    // Overcrank the actual simulation. A slow hit gets a new rendered view
    // every frame, while the Web Audio transients keep their original pitch.
    const [start, end, speed, ease] = ramp;
    if (!(
      start >= 0 &&
      end - start >= 2 * ease &&
      ease > 0 &&
      speed > 0 &&
      speed < 1
    ))
      throw new Error('Invalid speed ramp');
    const frame = window.requestAnimationFrame.bind(window);
    // Integral of a linear fade from 0 to 1 over `ease` seconds.
    const integral = (s) =>
      s < 0 ? 0 : s < ease ? (s * s) / (2 * ease) : s - ease / 2;
    window.requestAnimationFrame = (callback) =>
      frame((now) => {
        const t = (now - take.startedAt) / 1000;
        const lag =
          (1 - speed) * (integral(t - start) - integral(t - end + ease));
        callback(now - lag * 1000);
      });
  }
  if (!orbit) return;
  // Each key is [wall seconds, azimuth from tail in degrees, radius, height,
  // aim ahead, vertical FOV]. Shoot the live, interpolated hull from a boom.
  const { scene, camera, renderer } = window.__VN.getScene();
  const render = renderer.render.bind(renderer);
  const eye = camera.position.clone();
  const direction = camera.quaternion.clone();
  const up = camera.up.clone();
  const hull = eye.clone();
  const rotation = direction.clone();
  renderer.render = (world, lens) => {
    if (world !== scene || lens !== camera) return render(world, lens);
    const t = (performance.now() - take.startedAt) / 1000;
    const next = orbit.findIndex(([at]) => at > t);
    const index = next < 0 ? orbit.length - 1 : Math.max(1, next);
    const a = orbit[index - 1],
      b = orbit[index];
    const u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
    const [, angle, radius, rise, lead, fov] = a.map(
      (n, i) => n + (b[i] - n) * u * u * (3 - 2 * u),
    );
    const yaw = (angle * Math.PI) / 180;
    const { ship } = window.__VN.getSnapshot();
    hull.fromArray(ship.position);
    rotation.fromArray(ship.quaternion);
    const field = camera.fov;
    eye.copy(camera.position);
    direction.copy(camera.quaternion);
    up.copy(camera.up);
    camera.position
      .set(radius * Math.sin(yaw), rise, -radius * Math.cos(yaw))
      .applyQuaternion(rotation)
      .add(hull);
    camera.up.set(0, 1, 0).applyQuaternion(rotation);
    camera.lookAt(
      hull.clone().set(0, 0.35, lead).applyQuaternion(rotation).add(hull),
    );
    camera.fov = fov;
    camera.updateProjectionMatrix();
    try {
      return render(world, lens);
    } finally {
      camera.position.copy(eye);
      camera.quaternion.copy(direction);
      camera.up.copy(up);
      camera.fov = field;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
  };
}
