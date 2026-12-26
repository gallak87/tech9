import { getVehiclePace, STEERING_ASSIST } from '../physics/index.js';
import { vehicleHandling } from '../ships/catalog.js';
import { sweptVectorContacts } from '../pickups/simulation.js';
import { previewCourse } from './ai-course.js';
import { distanceAhead, sprintRunoutControl } from './course.js';
import { onRoad, planRacecraft, signedGap } from './racecraft.js';

export const DRIVER_PROFILES = Object.freeze({
  easy: {
    cornerLoad: 48,
    pace: 0.12,
    boostCurvature: 0.0046,
    boostReserve: 40,
    boostFloor: 16,
    cornerLine: 0,
    trafficPreview: 0.55,
    laneCommit: 0.65,
    followingTime: 0.74,
    hazardLead: 0,
  },
  medium: {
    cornerLoad: 80,
    pace: 0.16,
    boostCurvature: 0.008,
    boostReserve: 14,
    boostFloor: 0,
    cornerLine: 0.6,
    trafficPreview: 0.9,
    laneCommit: 0.85,
    followingTime: 0.71,
    hazardLead: 0,
  },
  hard: {
    cornerLoad: 110,
    pace: 0.21,
    boostCurvature: 0.012,
    boostReserve: 12,
    boostFloor: 0,
    cornerLine: 1.2,
    trafficPreview: 1.25,
    laneCommit: 1.05,
    followingTime: 0.68,
    passAcceleration: 12,
    vectorApproach: 1.1,
    hazardLead: 0.9,
    brakingPreview: 1.2,
    flightBoost: true,
  },
});
export const REORIENT = Object.freeze({ belowSpeed: 14, heading: Math.PI / 3 });

export function driverProfile(track, difficulty) {
  const profile = DRIVER_PROFILES[difficulty];
  const cornerLoad = track.aiCornerLoad?.[difficulty];
  return cornerLoad === undefined ? profile : { ...profile, cornerLoad };
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function equipmentControl(opponent, control, nearby) {
  const equipment =
    !opponent.finish &&
    opponent.runtime?.rivalEquipmentInput?.(opponent.state, control, nearby);
  return equipment ? { ...control, ...equipment } : control;
}

// A driver, not a route-position animation: inputs pass through the same
// magnetic physics and independent automatic-device simulation as the player.
export function controlsFor(
  opponent,
  track,
  devices,
  nearby,
  difficulty,
  time,
  guide = null,
  profile = driverProfile(track, difficulty),
) {
  const state = opponent.state;
  const persistent = time !== undefined;
  if (track.closed === false && opponent.finish) {
    if (persistent) opponent.driverPlan = null;
    return sprintRunoutControl(track, state);
  }
  const pose = opponent.runtime?.pose(1);
  if (pose?.grounded === false) {
    if (persistent) opponent.driverPlan = null;
    // Long downhill receivers have room to spend reserve in flight. Short
    // technical transfers keep the authored ballistic arrival instead.
    const jump = track.jumps?.find(
      (entry) => Math.abs(entry.takeoff - state.distance) < 1,
    );
    let boost =
      profile.flightBoost === true &&
      track.closed === false &&
      jump?.landingEnd - jump?.landingStart >= 600 &&
      state.energy >
        (state.boosting ? profile.boostFloor : profile.boostReserve);
    const flightBoost = track.aiFlightBoost?.(state, jump, {
      runtime: opponent.runtime,
      defaultBoost: boost,
      allowBoost: profile.flightBoost === true,
    });
    if (typeof flightBoost === 'boolean') boost = flightBoost;
    return equipmentControl(
      opponent,
      { throttle: 1, brake: 0, steer: 0, boost, airbrake: false },
      nearby,
    );
  }
  const airbrake =
    track.aiAirbrake?.(state, opponent.specification, pose) ?? false;
  track = track.forSurface?.(pose?.surfaceId) ?? track;
  const handling = vehicleHandling(state);
  const coursePace = getVehiclePace(state.shipId, track.pace, handling);
  const speedProfile = coursePace ?? handling;
  // The older Hard-only override also adjusts launch targets. Pace-aware
  // drivers use the resolved cruise multiplier for corners alone.
  const speedScale =
    difficulty === 'hard' && !track.aiScaleWithPace
      ? (track.aiHardSpeedScale ?? 1)
      : 1;
  const course = previewCourse(
    track,
    state,
    handling,
    speedProfile,
    profile,
    speedScale,
  );
  const { frame, curvature, cornerSpeed, jump, jumpAhead, launchSpeed } =
    course;
  const laneSpeedLimit = Number.isFinite(track.aiLaneSpeedLimit)
    ? clamp(track.aiLaneSpeedLimit, 4, 30)
    : 9;
  const longitudinalPeriod = track.closed === false ? 0 : track.length;
  // Spend only this driver's reserve. Scale the boost decision with
  // lateral acceleration so a fast bend doesn't waste boost on braking.
  let wantsBoost =
    curvature * course.speedRatio ** 2 < profile.boostCurvature &&
    state.speed > 35 &&
    state.speed < cornerSpeed - 3 &&
    state.energy > (state.boosting ? profile.boostFloor : profile.boostReserve);
  const pace = opponent.specification.pace + profile.pace;
  let targetSpeed = Math.min(
    wantsBoost ? speedProfile.boostSpeed : speedProfile.cruiseSpeed * pace,
    cornerSpeed,
  );
  // Braking is for a corner or traffic, not for throwing away earned strip
  // momentum merely because it exceeds the driver's preferred cruise pace.
  let brakeSpeed = cornerSpeed;
  let reference = opponent.specification.lane + course.lineOffset;
  // Pickups and deployed equipment influence the preferred line. Route safety
  // and occupied space still decide whether the driver can move to it.
  const upcoming = devices.find((device) => {
    const ahead = distanceAhead(track, state.distance, device.distance);
    if (ahead < 0 || ahead >= 150 * course.speedRatio) return false;
    if (device.type === 'aegis') return true;
    return nearby.some((other) => {
      if (other === state) return false;
      const gap = other.distance - state.distance;
      if (device.type === 'repulsor') return Math.abs(gap) < 50;
      if (device.type === 'arc') return gap > 12 && gap < 320;
      if (device.type === 'ion') return gap < -8 && gap > -400;
      return false;
    });
  });
  if (upcoming) reference = upcoming.lateral;
  if (profile.vectorApproach) {
    // Reserve a reachable approach to a strip before fighting for a pickup
    // lane, and stay through its exit. The same traffic and route rules apply.
    const reach = Math.max(100, state.speed * profile.vectorApproach);
    const strip = devices.find((device) => {
      if (device.type !== 'vector') return false;
      const gap = signedGap(
        state.distance,
        device.distance,
        longitudinalPeriod,
      );
      if (gap < -device.length / 2 || gap > reach) return false;
      const lateral = Math.abs(
        signedGap(state.lateral, device.lateral, course.period),
      );
      const travel = Math.max(0, lateral - device.width / 2 + 1);
      const seconds = (gap + device.length / 2) / Math.max(30, state.speed);
      return travel <= seconds * laneSpeedLimit;
    });
    if (strip) reference = strip.lateral;
  }
  const combatLane = opponent.runtime?.avoidance?.();
  if (Number.isFinite(combatLane)) reference = combatLane;
  if (jump) {
    // Arrive settled at the authored speed and centerline. Optional takeoffs
    // stay ordinary road choices and moving receivers can later aim the hull.
    targetSpeed = brakeSpeed = course.approachSpeed;
    wantsBoost =
      state.energy > 3 && state.speed < Math.min(launchSpeed, targetSpeed) - 1;
  }
  const hazardPlan = opponent.runtime?.aiHazardPlan?.(state, {
    laneSpeedLimit,
    braking: handling.braking,
    turn: handling.turn,
    difficulty,
    hazardLead: profile.hazardLead,
  });
  const hazardLane = Number.isFinite(hazardPlan?.lane) ? hazardPlan.lane : null;
  const hazardSpeed = hazardPlan?.speedLimit;
  if (Number.isFinite(hazardSpeed) && hazardSpeed > 0) {
    targetSpeed = Math.min(targetSpeed, hazardSpeed);
    brakeSpeed = Math.min(brakeSpeed, hazardSpeed);
    wantsBoost = wantsBoost && state.speed < hazardSpeed - 3;
  }

  let trafficLimited = false;
  let targetLane;
  if (jump && jumpAhead <= Math.max(95, jump.launchAlignment ?? 0)) {
    targetLane = onRoad(0, course);
    if (persistent) opponent.driverPlan = null;
  } else if (guide) {
    targetLane = onRoad(guide.lane, course);
    targetSpeed = brakeSpeed = guide.speed;
    wantsBoost = guide.boost;
    trafficLimited = true;
    opponent.driverPlan = null;
  } else {
    const traffic = planRacecraft(
      state,
      nearby,
      course,
      {
        longitudinalPeriod,
        reference,
        fixedLane: jump ? 0 : hazardLane,
        laneSpeed: laneSpeedLimit,
        desiredSpeed: targetSpeed,
        preview: profile.trafficPreview,
        commit: profile.laneCommit,
        headway: profile.followingTime,
        passAcceleration: state.speed > 45 ? profile.passAcceleration : 0,
      },
      opponent.prev?.resetCount === state.resetCount
        ? opponent.driverPlan
        : null,
      time ?? 0,
    );
    targetLane = traffic.lane;
    if (persistent) opponent.driverPlan = traffic.plan;
    // A following driver may shed excess approach speed before a transfer,
    // while retaining enough pace to reach the receiving deck.
    const trafficSpeed = Math.max(launchSpeed ?? 0, traffic.speedLimit);
    trafficLimited = trafficSpeed < brakeSpeed;
    brakeSpeed = Math.min(brakeSpeed, trafficSpeed);
    targetSpeed = Math.min(targetSpeed, trafficSpeed);
    wantsBoost = wantsBoost && state.speed < trafficSpeed - 3;
  }
  const speed = Math.max(18, state.speed);
  const sidewaysLoad =
    -frame.curvature * speed * speed * 0.75 - 9.81 * frame.right.y;
  const targetSideways = clamp(
    signedGap(state.lateral, targetLane, course.period) * 1.5,
    -laneSpeedLimit,
    laneSpeedLimit,
  );
  let desiredHeading = clamp(
    Math.asin(
      clamp(
        (targetSideways - sidewaysLoad / (7.2 * handling.grip)) / speed,
        -0.4,
        0.4,
      ),
    ),
    -0.24,
    0.24,
  );
  if (Number.isFinite(jump?.launchAlignment) && jump.launchAlignment > 0) {
    // A long declared flight needs a settled launch vector more than one final
    // lane correction. Ease out centering over the first third of the straight,
    // then use grounded steering to cancel residual launch-side velocity.
    const blend = clamp(
      (jump.launchAlignment - jumpAhead) / (jump.launchAlignment * 0.35),
      0,
      1,
    );
    const weight = blend * blend * (3 - 2 * blend);
    const aligned = Math.asin(
      clamp((-state.lateralSpeed * 0.15) / speed, -0.2, 0.2),
    );
    desiredHeading += (aligned - desiredHeading) * weight;
  }
  const launchTarget =
    jump &&
    track.aiLaunchTarget?.(state, jump, {
      runtime: opponent.runtime,
      allowBoost: profile.flightBoost === true,
    });
  if (
    launchTarget &&
    ['x', 'y', 'z'].every((axis) => Number.isFinite(launchTarget[axis]))
  ) {
    const x = launchTarget.x - frame.position.x,
      y = launchTarget.y - frame.position.y,
      z = launchTarget.z - frame.position.z;
    const along =
      x * frame.tangent.x + y * frame.tangent.y + z * frame.tangent.z;
    const across = x * frame.right.x + y * frame.right.y + z * frame.right.z;
    // A moving receiver may need a deliberate intercept heading at the lip.
    // This is ordinary steering through the same driver and magnetic solver.
    if (along > 1) desiredHeading = clamp(Math.atan2(across, along), -0.5, 0.5);
  }
  const authority = (1 - STEERING_ASSIST) * 1.5 * handling.turn;
  const feedforward = (-frame.curvature * state.speed) / (1.5 * handling.turn);
  const headingError = Math.atan2(
    Math.sin(desiredHeading - state.heading),
    Math.cos(desiredHeading - state.heading),
  );
  const steer = clamp(feedforward - (headingError * 4.4) / authority, -1, 1);
  // Use the same swept hull/strip contact as device physics, including the
  // next tick's leading-edge entry. Braking here would cancel the catapult.
  const onVector =
    sweptVectorContacts(
      state,
      { ...state, distance: state.distance + Math.max(2, state.speed / 120) },
      devices.filter((device) => device.type === 'vector'),
      track.length,
      track.closed !== false,
    ).length > 0;
  // A physical spin can leave the nose pressing into a wall. Let the yaw
  // thrusters turn the hull away before feeding forward thrust into contact.
  const reorient =
    Math.abs(state.speed) < REORIENT.belowSpeed &&
    Math.abs(headingError) > REORIENT.heading;
  return equipmentControl(
    opponent,
    {
      throttle: reorient
        ? 0
        : onVector ||
            state.speed <= targetSpeed + 3 ||
            (state.speed > speedProfile.cruiseSpeed + 3 &&
              state.speed <= brakeSpeed + 3)
          ? 1
          : 0.35,
      brake:
        onVector || reorient
          ? 0
          : clamp(
              (state.speed - brakeSpeed - (jump ? 1 : trafficLimited ? 2 : 8)) /
                28,
              0,
              0.65,
            ),
      steer,
      boost: wantsBoost && !onVector && !reorient,
      airbrake,
    },
    nearby,
  );
}

export function getRacerControl(
  state,
  track,
  {
    lane = 0,
    pace = 1,
    nearby = [],
    difficulty = 'easy',
    devices = [],
    runtime = null,
  } = {},
) {
  return controlsFor(
    { state, specification: { lane, pace }, runtime },
    track,
    devices,
    nearby,
    difficulty,
  );
}
