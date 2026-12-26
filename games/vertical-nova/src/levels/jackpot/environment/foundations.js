import * as T from 'three';

// The promenade is a real floor beneath the elevated course. Each concrete
// spine and the light pylons flanking a catch deck have the same transforms
// in the renderer and in the physical jump queries.
export function foundations(track) {
  const solids = [];
  function place(id, kind, position, quaternion, width, height, depth) {
    const matrix = new T.Matrix4().compose(
      position,
      quaternion,
      new T.Vector3(width, height, depth),
    );
    solids.push({ id, kind, matrix });
    return matrix;
  }
  let n = 0;
  for (const { start, end } of track.supportedRanges) {
    const count = Math.ceil((end - start) / 57);
    for (let i = 0; i < count; i++) {
      const s = start + ((i + 0.5) / count) * (end - start);
      const { position, up, tangent } = track.sample(s);
      if (up.y < 0.52) continue;
      const high = position.clone().addScaledVector(up, -3.65);
      const q = new T.Quaternion().setFromAxisAngle(
        new T.Vector3(0, 1, 0),
        Math.atan2(tangent.x, tangent.z),
      );
      // The column stands upright. Cut its top parallel to the girder
      // so even the low shoulder of a bank clears the entire capital.
      const across = new T.Vector3(8, 0, 0).applyQuaternion(q);
      const along = new T.Vector3(0, 0, 5).applyQuaternion(q);
      const dx = -across.dot(up) / up.y,
        dz = -along.dot(up) / up.y;
      const buried = 0.8 * (Math.abs(dx) + Math.abs(dz));
      const h = high.y + buried;
      high.y -= h / 2;
      const pier = place('pier-' + n++, 'pier', high, q, 8, h, 5);
      pier.elements[1] = dx;
      pier.elements[9] = dz;
    }
  }
  for (const j of track.jumps) {
    // The receiver sits on a twin-legged trestle. Reuse each placement
    // for the collision world so an undershoot meets the visible frame.
    const landing = track.sample(j.landingStart + 5);
    const span = landing.position.clone();
    span.y -= 6.51;
    place('lintel-' + n++, 'lintel', span, landing.quaternion, 42, 6, 9);
    for (const side of [-1, 1]) {
      const foot = span.clone().addScaledVector(landing.right, side * 14.75);
      foot.y = (span.y - 2.79) * 0.5;
      place(
        'buttress-' + n++,
        'buttress',
        foot,
        landing.quaternion,
        6.4,
        foot.y * 2,
        8,
      );
    }
    for (const [distance, label, height] of [
      [j.takeoff - 8, 'exit', 13],
      [j.landingStart + 5, 'catch', 21],
      [j.landingStart + 72, 'catch', 16],
      [j.landingStart + 138, 'catch', 12],
    ]) {
      const f = track.sample(distance);
      for (const side of [-1, 1]) {
        const center = f.position
          .clone()
          .addScaledVector(f.right, side * 24)
          .addScaledVector(f.up, height / 2 - 3.2);
        place(label + '-' + n++, label, center, f.quaternion, 3.8, height, 4);
      }
    }
  }
  return solids;
}
