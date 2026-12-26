import { createDeviceLayout } from '../../pickups/layout.js';

export function createDevices(track) {
  const plan = [];
  function add(id, type, distance, lateral, width, length, label) {
    const start = distance - length / 2 - 8,
      end = distance + length / 2 + 8;
    if (start < 0 || end > track.length) return;
    if (track.jumps.some((j) => end >= j.takeoff && start <= j.recovery))
      return;
    if (
      (track.waveZones ?? []).some(
        (z) =>
          z.start < end &&
          z.end > start &&
          (!z.branchIds ||
            z.branchIds.includes(track.branchAt(distance, lateral).id)),
      )
    )
      return;
    for (const s of [start, distance, end])
      for (const x of [lateral - width / 2, lateral, lateral + width / 2])
        if ((track.surfaceCoverage?.(s, x) ?? 1) <= 0) return;
    const device = { id, type, distance, lateral, width, length, label };
    if (type === 'vector' && length >= 200) device.lowChevronSpacing = 32;
    plan.push(device);
  }
  add('ravel-opening-vector', 'vector', 350, 0, 14, 70, 'Sail departure');
  const braid = track.braid;
  if (braid) {
    const span = braid.end - braid.start;
    // The longer ribbon earns sustained thrust without spending manual reserve.
    add(
      'ravel-outer-long-vector',
      'vector',
      braid.start + span * 0.52,
      100,
      24,
      600,
      'Outer ribbon sustained Vector',
    );
    add(
      'ravel-inner-vector',
      'vector',
      braid.start + span * 0.46,
      -100,
      18,
      60,
      'Inner ribbon short Vector',
    );
    add(
      'ravel-outer-aegis',
      'aegis',
      braid.start + span * 0.67,
      100,
      14,
      8,
      'Outer ribbon protection',
    );
  }
  // Fixed strips under the last stable metres of cloth before each launch.
  for (const jump of track.mandatoryJumps) {
    add(
      'ravel-' + jump.id + '-vector',
      'vector',
      jump.takeoff - 76,
      0,
      16,
      86,
      jump.label,
    );
  }
  add('ravel-keel-aegis', 'aegis', 3990, 0, 12, 8, 'Keel Over');
  add('ravel-crown-aegis', 'aegis', 12620, 0, 12, 8, 'Spindle wall');
  add('ravel-home-vector', 'vector', 13950, -15, 18, 95, 'Home dive');
  add('ravel-lift-vector', 'vector', 2280, 14, 18, 100, 'Climb assist');
  // Optional combat choices stay off the central guides, on static support.
  // Inner Ion sits on the quiet ribbon, clear of the middle sail's waves;
  // the longer outer sail keeps its uninterrupted sustained Vector reward.
  for (const [id, type, distance, lateral, label] of [
    ['ravel-saddle-aegis', 'aegis', 3390, 12, 'Tension saddle counterplay'],
    ['ravel-saddle-arc', 'arc', 3740, -12, 'Tension saddle Arc lane'],
    ['ravel-fan-aegis', 'aegis', 7410, -12, 'Braided fan counterplay'],
    ['ravel-fan-repulsor', 'repulsor', 7740, 12, 'Braided fan Repulsor lane'],
    ['ravel-inner-combat-aegis', 'aegis', 8490, -88, 'Inner sail counterplay'],
    ['ravel-inner-ion', 'ion', 8850, -112, 'Inner sail Ion lane'],
  ])
    add(id, type, distance, lateral, 8, type === 'aegis' ? 8 : 10, label);
  return createDeviceLayout(
    track,
    plan.sort((a, b) => a.distance - b.distance),
  );
}
