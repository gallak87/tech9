import { framePoint } from '../../../track/frames.js';

export function createPracticalFixtures(track) {
  const fixtures = [];
  const tunnel = track.sections.find(({ id }) => id === 'tunnel');
  for (
    let distance = 24, index = 0;
    distance < track.length;
    distance += 72, index += 1
  ) {
    if (distance > tunnel.start - 15 && distance < tunnel.end + 15) continue;
    // The longer drop carries a boosted ship past the first lamp at arm
    // height. Leave the landing to the low rail fixtures and edge beacons.
    if (
      track.jumps.some(
        ({ takeoff, landingEnd }) =>
          distance > takeoff - 3 && distance < landingEnd,
      )
    )
      continue;
    const side = index % 2 ? -1 : 1;
    const frame = track.sample(distance);
    fixtures.push({
      kind: 'street',
      distance,
      side,
      position: framePoint(frame, side * 12.22, 8.36),
      target: framePoint(frame, side * 3, 0, 4),
      intensity: 380,
      color: 0xffd2a0,
    });
  }
  // A low light between street lamps grazes the aggregate even where
  // the road rolls upside down. All sources share the same three slots.
  for (
    let distance = 1428, index = 0;
    distance <= 4224;
    distance += 72, index++
  ) {
    if (track.isGap(distance - 2) || track.isGap(distance + 2)) continue;
    const side = index % 2 ? 1 : -1;
    const frame = track.sample(distance);
    fixtures.push({
      kind: 'rail',
      distance,
      side,
      position: framePoint(frame, side * 14.16, 1.32),
      target: framePoint(frame, side * 9, 0, 2),
      intensity: 122,
      color: 0xffbc71,
    });
  }
  for (
    let distance = tunnel.start, index = 0;
    distance <= tunnel.end;
    distance += 24, index += 1
  ) {
    const side = index % 2 ? -1 : 1;
    const frame = track.sample(distance);
    fixtures.push({
      kind: 'tunnel',
      distance,
      side,
      position: framePoint(frame, side * 10.4, 13.51),
      target: framePoint(frame, side * 7.2, 0.3),
      intensity: 560,
      color: 0xffd4a6,
    });
  }
  return fixtures.sort((a, b) => a.distance - b.distance);
}
