// prototypes/haptic-rotation-lock/patches/rotation-lock.js
//
// Two-finger rotate. Raw continuous angle is tracked in degrees; on
// each frame we find the nearest allowed lock (0, 45, 90, 135, 180,
// -45, -90, -135, -180) and, when we cross into a lock's capture
// radius, emit a 1.0 → 1.08 → 1.0 scale pulse (the "haptic" in the
// sketch name — visual haptic for screens that don't have Taptic).
//
// Inputs:
//   rotate: {active, deltaRad}   (from wheel or rotate gesture)
//
// Outputs:
//   angle: final rotation in degrees
//   scale: current scale including lock pulse
//   lockedTo: the step we're currently snapped to (null if free)

const LOCK_STEPS_DEG = [-180, -135, -90, -45, 0, 45, 90, 135, 180];
const CAPTURE_RADIUS_DEG = 9;
const PULSE_PEAK = 1.08;
const PULSE_DECAY = 7;

export default {
  evaluate({ inputs, outputs, state, dt }) {
    if (!state.initialized) {
      state.raw = 0;
      state.snappedIdx = 4;  // index of 0
      state.pulse = 0;
      state.initialized = true;
    }

    const rotate = inputs.rotate;
    if (rotate && rotate.active) {
      state.raw += (rotate.deltaRad ?? 0) * (180 / Math.PI);
      // Wrap to [-180, 180].
      while (state.raw > 180) state.raw -= 360;
      while (state.raw < -180) state.raw += 360;
    }

    // Find nearest lock.
    let nearestIdx = state.snappedIdx;
    let nearestDist = Infinity;
    for (let i = 0; i < LOCK_STEPS_DEG.length; i++) {
      const d = Math.abs(state.raw - LOCK_STEPS_DEG[i]);
      if (d < nearestDist) {
        nearestDist = d;
        nearestIdx = i;
      }
    }

    let effectiveAngle = state.raw;
    let lockedTo = null;
    if (nearestDist < CAPTURE_RADIUS_DEG) {
      effectiveAngle = LOCK_STEPS_DEG[nearestIdx];
      lockedTo = effectiveAngle;
      if (nearestIdx !== state.snappedIdx) {
        state.pulse = 1;
        state.snappedIdx = nearestIdx;
      }
    } else {
      state.snappedIdx = -1;
    }

    state.pulse = Math.max(0, state.pulse - PULSE_DECAY * dt);
    const scale = 1 + (PULSE_PEAK - 1) * state.pulse;

    outputs.angle = effectiveAngle;
    outputs.scale = scale;
    outputs.lockedTo = lockedTo;
  },
};
