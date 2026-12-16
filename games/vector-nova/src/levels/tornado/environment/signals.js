import { MathUtils } from 'three';

// The train clock runs through grid and countdown, including before audio
// unlock. Keep the nearest rendered emitters with the owning circuit.
export const freightPositions = new WeakMap();

// A rear storm front and another across the eastern horizon. The curtains
// occupy world space so that a driver looking through the turn sees parallax.
export const storms = [
  { x: -1430, z: -1840, dx: 1850, dz: -1230 },
  { x: 5140, z: 2170, dx: -500, dz: 1790 },
  { x: -1800, z: 2260, dx: -540, dz: -1280 },
];

export function lightningStations({ landmarks }) {
  return {
    freight: 100,
    silo: 2050,
    highline: landmarks.highline + 55,
    ridge: landmarks.esses + 420,
    underpass: landmarks.underpass + 65,
  };
}

export const damageStation = (track) => track.landmarks.highline - 65;

export function createStormPhase(track) {
  const highline = track.jumps.find((j) => j.id === 'highline');
  const lip = track.sample(highline.takeoff);
  const bearing = lip.tangent.clone().setY(0).normalize();

  // Race progress stays at the lip until touchdown. Follow the rendered ship
  // across the gap so the lightning and torn roof keep moving during flight.
  function weatherStation(frame, distance) {
    const motion = frame.motion?.motion ?? frame.motion;
    const p = frame.ship?.group?.position;
    if (!p || motion?.flight?.id !== highline.id) return distance;
    const forward =
      (p.x - lip.position.x) * bearing.x + (p.z - lip.position.z) * bearing.z;
    const { takeoff, landingStart, landingEnd, gap } = highline;
    if (forward < gap)
      return MathUtils.lerp(takeoff, landingStart, Math.max(0, forward / gap));
    return Math.min(landingEnd, landingStart + forward - gap);
  }

  return (frame, distance, lap) => {
    const d = MathUtils.clamp(weatherStation(frame, distance), 0, track.length);
    const run = Math.max(0, lap - 1) * track.length + d;
    // Cross the field to the right of Highline. Keep the funnel in sight
    // from the launch on both laps and its debris outside the landing.
    const progress = Math.min(1, run / (2 * track.length));
    const x = 1430 + 100 * progress,
      z = 843 - 183 * progress;
    return { d, run, x, z };
  };
}
