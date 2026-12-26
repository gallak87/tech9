import * as T from 'three';
import { speedCue } from '../presentation/speed.js';
import { createSafeFrame } from './safe-frame.js';
import { createPilotView } from './cockpit.js';
import { createPilotMotion } from './pilot-motion.js';
import { chase, createChaseView, jumpOffset } from './chase-profile.js';
import { createChaseMotion } from './chase-motion.js';
import { createCrashView } from './crash-view.js';
export function createCameraRig(camera, options = {}, subjectBounds = null) {
  const {
    preserveFlightView = false,
    portraitAspect = 0,
    maxPortraitScale = 1.5,
    chaseUsesSurface = true,
    chaseInertia = chase.inertia,
    safeFrame,
    safeFrameInset = 0,
    flightViewScale = 1,
    flightChaseBlend = 0,
  } = options;
  const chaseView = createChaseView(options);
  const flightScale = jumpOffset(1, flightViewScale);
  const fitSubject =
    safeFrame === undefined ? null : createSafeFrame(safeFrame, subjectBounds);
  // An opted-in soft aim boundary starts the damped correction before the
  // unchanged hard visibility boundary needs an immediate final adjustment.
  const fitGoal =
    !fitSubject || !safeFrameInset
      ? fitSubject
      : createSafeFrame((aspect) => {
          const frame =
            typeof safeFrame === 'function' ? safeFrame(aspect) : safeFrame;
          return {
            left: frame.left + safeFrameInset,
            right: frame.right - safeFrameInset,
            bottom: frame.bottom + safeFrameInset,
            top: frame.top - safeFrameInset,
          };
        }, subjectBounds);
  const chaseMotion = chaseInertia ? createChaseMotion() : null;
  const pilotMotion = createPilotMotion();
  const pilotView = createPilotView(camera, pilotMotion.offset);
  let initialized = false;
  const previousAnchor = new T.Vector3();
  const previousFrame = new T.Quaternion();
  const previousCraftAnchor = new T.Vector3();
  let previousWorldMotion = false;
  let previousSurface = false;
  let flightView = null;
  let landingView = null;
  let crashView = null;
  const transport = new T.Quaternion();
  const desiredRotation = new T.Quaternion();
  const currentRotation = new T.Quaternion();
  const lookMatrix = new T.Matrix4();
  const offset = new T.Vector3();
  const localUp = new T.Vector3(0, 1, 0);
  const cleanPosition = new T.Vector3();
  const cleanRotation = new T.Quaternion();
  const feedbackRotation = new T.Quaternion();
  const feedbackEuler = new T.Euler();
  let feedbackApplied = false;
  return {
    pilotOffset: pilotMotion.offset,
    reset() {
      chaseMotion?.reset();
      pilotMotion.reset();
      initialized = false;
      flightView = null;
      landingView = null;
      crashView = null;
      feedbackApplied = false;
    },
    update(
      track,
      state,
      dt,
      {
        mode = 'chase',
        reducedMotion = false,
        worldPose = null,
        roadFrame = null,
        catapulting = false,
        subject = null,
        cameraOrbit = null,
        paused = false,
        onGrid = false,
        gridReveal = 0,
        finish = 0,
        feedback = null,
      } = {},
    ) {
      if (paused && initialized) return;
      if (mode !== 'chase' || reducedMotion) chaseMotion?.reset();
      if (mode === 'cockpit') {
        if (reducedMotion) pilotMotion.reset();
        else pilotMotion.update(state, roadFrame, worldPose, catapulting);
        pilotView(subject, state, feedback, reducedMotion);
        initialized = true;
        return;
      }
      if (feedbackApplied) {
        camera.position.copy(cleanPosition);
        camera.quaternion.copy(cleanRotation);
        feedbackApplied = false;
      }
      track = track?.forSurface?.(worldPose?.surfaceId) ?? track;
      const worldMotion = !!worldPose && !worldPose.grounded;
      if (worldMotion) chaseMotion?.reset();
      const viewQuaternion = worldPose?.viewQuaternion ?? worldPose?.quaternion;
      // A track may expose a surface solely to narrow the legal lane.
      // Keep the same reference for transport and aim across those bounds.
      const useSurface = mode !== 'chase' || chaseUsesSurface;
      const surface =
        !worldMotion &&
        useSurface &&
        track.sampleSurface?.(state.distance, state.lateral);
      const f = worldMotion
        ? {
            position: worldPose.position.clone(),
            quaternion: viewQuaternion,
            right: new T.Vector3(1, 0, 0).applyQuaternion(viewQuaternion),
            up: new T.Vector3(0, 1, 0).applyQuaternion(viewQuaternion),
            tangent: new T.Vector3(0, 0, 1).applyQuaternion(viewQuaternion),
          }
        : surface || track.sample(state.distance);
      const craftAnchor = worldPose
        ? worldPose.position
        : f.position
            .clone()
            .addScaledVector(f.right, surface ? 0 : state.lateral)
            .addScaledVector(f.up, 0.72);
      const changedSource = initialized && worldMotion !== previousWorldMotion;
      const changedSurface = initialized && !!surface !== previousSurface;
      const leavingCrash = !!crashView && !worldPose?.recovering;
      if (mode === 'chase' && worldMotion && worldPose.recovering) {
        if (!crashView) {
          crashView = createCrashView(camera);
          flightView = null;
          landingView = null;
        } else crashView.update(craftAnchor, dt);
        previousAnchor.copy(f.position);
        previousFrame.copy(f.quaternion);
        previousCraftAnchor.copy(craftAnchor);
        previousWorldMotion = worldMotion;
        previousSurface = !!surface;
        initialized = true;
        return;
      }
      if (
        mode === 'chase' &&
        (leavingCrash || (preserveFlightView && changedSource))
      ) {
        const inverse = f.quaternion.clone().invert();
        const carriedView = {
          offset: camera.position
            .clone()
            .sub(previousCraftAnchor)
            .applyQuaternion(inverse),
          rotation: inverse.clone().multiply(camera.quaternion),
          elapsed: 0,
          duration: leavingCrash ? 0.65 : 0.16,
        };
        flightView = worldMotion ? carriedView : null;
        landingView = worldMotion ? null : carriedView;
      } else if (landingView) {
        landingView.elapsed += dt;
      }
      crashView = null;
      if (mode !== 'chase') {
        flightView = null;
        landingView = null;
      }
      const p = f.position
        .clone()
        .addScaledVector(f.right, worldMotion || surface ? 0 : state.lateral)
        .addScaledVector(f.up, 1.15);
      let target, eye, back;
      let aimUp = f.up;
      const speedBack = state.speed * 0.025 * chase.pull;
      if (mode === 'inspection') return;
      if (mode === 'vista') {
        eye = f.position
          .clone()
          .addScaledVector(f.right, 42)
          .addScaledVector(f.up, 23)
          .addScaledVector(f.tangent, -46);
        target = p;
      } else if (worldMotion) {
        if (flightView) flightView.elapsed += dt;
        eye = flightView
          ? flightView.offset
              .clone()
              .multiplyScalar(
                T.MathUtils.lerp(
                  1,
                  flightScale,
                  T.MathUtils.smoothstep(flightView.elapsed, 0.05, 0.8),
                ),
              )
              .applyQuaternion(f.quaternion)
              .add(craftAnchor)
          : chaseView.flight(track, state, f, speedBack);
        target = p.clone().addScaledVector(f.tangent, 22);
        if (flightView && flightChaseBlend > 0) {
          const blend =
            T.MathUtils.clamp(flightChaseBlend, 0, 1) *
            T.MathUtils.smoothstep(flightView.elapsed, 0.25, 1.25);
          eye.lerp(chaseView.flight(track, state, f, speedBack), blend);
        }
      } else {
        // A cylindrical surface uses lateral arclength, not a world-right
        // offset. Follow the same circumference on the look-ahead/back samples;
        // the authored transition blends ordinary road composition into it.
        const aimFrame = (distance, lateralScale) => {
          const running =
            useSurface && track.sampleSurface?.(distance, state.lateral);
          if (running) {
            const scale = T.MathUtils.lerp(
              lateralScale,
              1,
              running.viewBlend ?? 1,
            );
            return scale === 1
              ? running
              : track.sampleSurface(distance, state.lateral * scale);
          }
          const frame = track.sample(distance);
          return {
            ...frame,
            position: frame.position
              .clone()
              .addScaledVector(frame.right, state.lateral * lateralScale),
          };
        };
        const load = mode === 'chase' && !reducedMotion ? chaseMotion : null;
        if (load) {
          load.update(state, f, worldPose?.surfaceId);
          aimUp = load.up(f);
        }
        const surge = load?.setback ?? 0;
        const view = chaseView.road(
          track,
          state,
          speedBack + (surge > 0 ? surge * chase.pull : surge),
          reducedMotion ? 0 : T.MathUtils.clamp(finish, 0, 1) * chase.pull,
        );
        const ahead = aimFrame(
          state.distance + view.ahead + state.speed * 0.18,
          0.25,
        );
        back = aimFrame(view.station, 0.83);
        eye = back.position.clone().addScaledVector(back.up, view.height);
        if (load) eye.addScaledVector(back.right, load.sideways);
        target = p
          .clone()
          .lerp(ahead.position.clone().addScaledVector(ahead.up, 1.6), 0.55);
        if (view.aim) {
          const receiving = track.sample(view.jump.landingStart + 20);
          target.lerp(
            receiving.position.clone().addScaledVector(receiving.up, 2),
            view.aim,
          );
        }
        if (onGrid) {
          // Racing normally looks toward the road centre. During the lights
          // keep both the eye and its aim in the player's lane, even when
          // the road curves immediately ahead of or behind the grid.
          eye.addScaledVector(
            f.right,
            offset.subVectors(craftAnchor, eye).dot(f.right),
          );
          target.addScaledVector(
            f.right,
            offset.subVectors(craftAnchor, target).dot(f.right),
          );
        }
      }
      // Preserve the incoming composition at takeoff. Opted-in circuits may
      // gradually return toward forward flight chase. A
      // craft-centred flight goal would still recenter an off-centre road view
      // even after fixing its frame origin. Relatching returns that carried view
      // to ordinary road composition gradually, without a source-change step.
      let landingBlend = 1;
      if (landingView) {
        const t = T.MathUtils.clamp(
          landingView.elapsed / landingView.duration,
          0,
          1,
        );
        landingBlend = t * t * (3 - 2 * t);
        eye = landingView.offset
          .clone()
          .applyQuaternion(f.quaternion)
          .add(craftAnchor)
          .lerp(eye, landingBlend);
      }
      // Carry both position and orientation through the continuous road frame.
      // Translation alone leaves the eye lagging inside a steep crest/pullout;
      // blending up vectors can collapse when the road turns upside down.
      if (initialized && mode === 'chase') {
        if (
          changedSurface ||
          leavingCrash ||
          (preserveFlightView && changedSource)
        ) {
          // Road frames are anchored on the centerline, flight frames on the
          // craft itself. Compare craft anchors at the handoff: subtracting one
          // frame origin from the other injects the entire lane offset sideways.
          // Road yaw and craft yaw also differ; let the ordinary aim smoothing
          // absorb that source change instead of rotating the camera instantly.
          camera.position.add(
            offset.copy(craftAnchor).sub(previousCraftAnchor),
          );
        } else {
          transport.copy(f.quaternion).multiply(previousFrame.clone().invert());
          offset
            .copy(camera.position)
            .sub(previousAnchor)
            .applyQuaternion(transport);
          camera.position.copy(f.position).add(offset);
          camera.quaternion.premultiply(transport);
        }
      }
      previousAnchor.copy(f.position);
      previousFrame.copy(f.quaternion);
      previousCraftAnchor.copy(craftAnchor);
      previousWorldMotion = worldMotion;
      previousSurface = !!surface;
      const k = initialized ? 1 - Math.exp(-dt * 12) : 1;
      camera.position.lerp(eye, k);
      if (back) {
        const clearance = offset
          .copy(camera.position)
          .sub(back.position)
          .dot(back.up);
        if (clearance < 3)
          camera.position.addScaledVector(back.up, 3 - clearance);
      }
      lookMatrix.lookAt(camera.position, target, aimUp);
      desiredRotation.setFromRotationMatrix(lookMatrix);
      if (flightView) {
        const blend =
          T.MathUtils.clamp(flightChaseBlend, 0, 1) *
          T.MathUtils.smoothstep(flightView.elapsed, 0.25, 1.25);
        desiredRotation
          .copy(f.quaternion)
          .multiply(flightView.rotation)
          .slerp(new T.Quaternion().setFromRotationMatrix(lookMatrix), blend);
      } else if (landingView) {
        desiredRotation.copy(
          f.quaternion
            .clone()
            .multiply(landingView.rotation)
            .slerp(desiredRotation, landingBlend),
        );
        if (landingBlend === 1) landingView = null;
      }
      const baseFov =
        61 +
        (reducedMotion ? 0 : speedCue(state.speed) * 7 + (feedback?.fov ?? 0));
      // A level can opt into more vertical room in narrow portrait viewports.
      const portraitScale =
        portraitAspect > 0
          ? Math.min(
              maxPortraitScale,
              Math.max(1, portraitAspect / camera.aspect),
            )
          : 1;
      const fov =
        portraitScale === 1
          ? baseFov
          : T.MathUtils.radToDeg(
              2 *
                Math.atan(
                  Math.tan(T.MathUtils.degToRad(baseFov / 2)) * portraitScale,
                ),
            );
      camera.fov +=
        (fov - camera.fov) * (initialized ? 1 - Math.exp(-dt * 4) : 1);
      camera.updateProjectionMatrix();
      const framing = fitSubject && subject && mode === 'chase' && !worldMotion;
      if (framing) {
        // Damp toward an aim that already fits the ship. Correcting only the
        // output makes damping undo the fit on every frame; coupled pitch/yaw
        // then oscillate with frame time, even when the ship is stationary.
        currentRotation.copy(camera.quaternion);
        camera.quaternion.copy(desiredRotation);
        fitGoal(camera, subject);
        desiredRotation.copy(camera.quaternion);
        camera.quaternion.copy(currentRotation);
      }
      camera.quaternion.slerp(desiredRotation, k);
      // Moving subjects can cross the boundary before the damped aim catches up.
      if (framing) fitSubject(camera, subject);
      if (gridReveal > 0 && mode === 'chase' && !reducedMotion) {
        // Apex descends straight behind the ship. Keep the rig's damping
        // independent of the dolly.
        cleanPosition.copy(camera.position);
        cleanRotation.copy(camera.quaternion);
        const dolly = gridReveal * chase.pull;
        camera.position
          .addScaledVector(f.tangent, -15 * dolly)
          .addScaledVector(f.up, 9 * dolly);
        offset.copy(craftAnchor).addScaledVector(f.tangent, 10);
        lookMatrix.lookAt(camera.position, offset, f.up);
        camera.quaternion.slerp(
          desiredRotation.setFromRotationMatrix(lookMatrix),
          gridReveal,
        );
        feedbackApplied = true;
      } else if (
        !reducedMotion &&
        (cameraOrbit || (feedback && mode === 'chase'))
      ) {
        cleanPosition.copy(camera.position);
        cleanRotation.copy(camera.quaternion);
        if (feedback && mode === 'chase') {
          camera.position.add(
            offset.fromArray(feedback.position).applyQuaternion(cleanRotation),
          );
          feedbackEuler.set(...feedback.rotation);
          camera.quaternion.multiply(
            feedbackRotation.setFromEuler(feedbackEuler),
          );
        }
        if (cameraOrbit) {
          // Rotate both the eye and its aim around the craft in the banked
          // frame. Never feed this turn back into the next chase update.
          const pivot = subject?.position ?? craftAnchor;
          offset.set(1, 0, 0).applyQuaternion(camera.quaternion);
          feedbackRotation
            .setFromAxisAngle(f.up, cameraOrbit.yaw)
            .multiply(
              desiredRotation.setFromAxisAngle(offset, -cameraOrbit.pitch),
            );
          camera.position
            .sub(pivot)
            .applyQuaternion(feedbackRotation)
            .add(pivot);
          camera.quaternion.premultiply(feedbackRotation);
          if (framing) fitSubject(camera, subject);
        }
        feedbackApplied = true;
      }
      camera.up.copy(localUp).applyQuaternion(camera.quaternion);
      initialized = true;
    },
  };
}
