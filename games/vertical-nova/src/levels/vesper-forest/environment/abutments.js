import { createWoodGeometry } from '@worldkit/environment/living-forest';
import { framePoint } from '../../../track/frames.js';

// As the deck rolls onto its side the pilot can see from the dirt right
// up to the ribs. Split each supporting root into the two adjacent bays.
// Follow the road frames at the ends so each finger grows into the sill.
export function graftShoulder({
  track,
  s,
  side,
  crown,
  elbow,
  bow,
  neck,
  routeClearance,
  rootPieces,
}) {
  const point = (offset, x, y) =>
    framePoint(track.sample(s + offset), x * side, y);
  function graft(path, radii, seed, segments = 16) {
    const wood = createWoodGeometry(path, radii, {
      segments,
      sides: 10,
      lobes: 4,
      fluting: 0.29,
      seed,
    });
    if (routeClearance.intersectsGeometry(wood)) wood.dispose();
    else rootPieces.push(wood);
  }
  for (const direction of [-1, 1]) {
    const span = direction * (49 + 14 * Math.sin(s * side + direction));
    const tip = point(span, 11, -5.2);
    const knee = point(span * 0.38, 23, -14);
    const heel = point(span * 0.73, 18, -8.3);
    // Thick fork splits below the bend. A second fine root clasps the
    // fork from behind and threads between the transverse timber ribs.
    graft(
      [elbow, crown.clone().lerp(knee, 0.42), knee, heel, tip],
      [5.8, 7.1, 5.7, 3.4, 1.8],
      s + span,
    );
    graft(
      [neck, point(span * 0.21, 12, -9), point(span * 0.6, 12, -7), tip],
      [4, 3.7, 3, 1.4],
      s - span,
    );
    const twist = elbow
      .clone()
      .lerp(bow, 0.37)
      .addScaledVector(track.sample(s).tangent, 9 * direction);
    graft(
      [bow, twist, elbow.clone().lerp(knee, 0.4), heel],
      [6.8, 5, 3.7, 1.5],
      s * 2 + span,
      21,
    );
  }
}
