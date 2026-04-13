// prototypes/pinch-zoom-with-clamps/patches/pinch-clamp.js
//
// Photo viewer: scale from 0.8× to 3× via pinch (or wheel-as-pinch).
// Beyond the clamps, scale softens through a sqrt curve and on release
// a spring snaps back to the valid range.
//
// Inputs:
//   pinch: {active, deltaScale}   (or use a wheel-as-pinch gesture on trackpads)
//
// Outputs:
//   scale: final clamped-and-sprung scale value

const MIN_SCALE = 0.8;
const MAX_SCALE = 3.0;
const SOFT_STIFFNESS = 0.2;

function softClamp(v, lo, hi) {
  if (v < lo) return lo - Math.sqrt(lo - v) * SOFT_STIFFNESS;
  if (v > hi) return hi + Math.sqrt(v - hi) * SOFT_STIFFNESS;
  return v;
}

export default {
  evaluate({ inputs, outputs, state, feel }) {
    if (!state.spring) {
      state.spring = feel.sharedSystem.createSpringWithBouncinessAndSpeed(5, 20);
      state.spring.setCurrentValue(1);
      state.spring.setEndValue(1);
      state.raw = 1;
    }

    const pinch = inputs.pinch;
    if (pinch && pinch.active) {
      state.raw *= Math.exp((pinch.deltaScale ?? 0) * 0.6);
      const shown = softClamp(state.raw, MIN_SCALE, MAX_SCALE);
      state.spring.setCurrentValue(shown, true);
      state.spring.setEndValue(shown);
    } else {
      // Gesture ended — snap raw back into bounds and spring there.
      if (state.raw < MIN_SCALE) state.raw = MIN_SCALE;
      if (state.raw > MAX_SCALE) state.raw = MAX_SCALE;
      state.spring.setEndValue(state.raw);
    }

    outputs.scale = state.spring.getCurrentValue();
  },
};
