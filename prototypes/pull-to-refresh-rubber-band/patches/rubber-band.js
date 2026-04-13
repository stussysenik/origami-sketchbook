// prototypes/pull-to-refresh-rubber-band/patches/rubber-band.js
//
// iOS Mail-style pull-to-refresh: finger drags past the top edge, the
// content slides down with rubber-band dampening (log-curve, not
// linear), and on release a spring snaps it back to y=0 with a
// satisfying overshoot-to-rest.
//
// Inputs:
//   touch: {active, phase, deltaY}  (pan gesture)
//
// Outputs:
//   y: pixel offset from resting position

const PULL_STIFFNESS = 0.55;   // lower = more elastic
const MAX_PULL_NORMAL = 0.4;   // cap at ~40% viewport height

export default {
  evaluate({ inputs, outputs, state, viewport, dt, feel }) {
    const touch = inputs.touch;

    if (!state.spring) {
      state.spring = feel.sharedSystem.createSpringWithBouncinessAndSpeed(8, 14);
      state.spring.setCurrentValue(0);
      state.spring.setEndValue(0);
      state.driving = false;
    }

    if (touch && touch.active && (touch.phase === 'begin' || touch.phase === 'move')) {
      // Dampened drag: raw delta bent through a log curve so far pulls
      // feel progressively heavier. Only pulls DOWN (positive deltaY)
      // are treated as refresh gestures.
      const raw = Math.max(0, touch.deltaY ?? 0);
      const dampened = Math.min(
        MAX_PULL_NORMAL,
        Math.log1p(raw * 6) * PULL_STIFFNESS,
      );
      state.spring.setCurrentValue(dampened * viewport.h, true);
      state.spring.setEndValue(dampened * viewport.h);
      state.driving = true;
    } else if (touch && touch.phase === 'end') {
      // Release → spring home.
      state.spring.setEndValue(0);
      state.driving = false;
    }

    outputs.y = state.spring.getCurrentValue();
    outputs.active = state.driving;
  },
};
