// prototypes/card-swipe-edge-spring/patches/edge-spring.js
//
// Three cards laid out horizontally. Panning moves a scroll offset
// measured in card-index units. Past the left (< 0) or right (> N-1)
// boundary, the offset is rubber-banded through a square-root curve,
// and on release a spring snaps back into bounds.
//
// Inputs:
//   touch: {active, phase, deltaX}  (pan gesture on root)
//   cardCount: int (default 3)
//
// Outputs:
//   offset: the committed scroll offset in card-index units (e.g. 0.5 = halfway between card 0 and 1)

const CARD_COUNT = 3;
const OVERDRAG_STIFFNESS = 0.45;

function rubberBand(delta) {
  // iOS rubber-band curve: resistance = 1 / (1 + |delta| * k)
  const sign = delta < 0 ? -1 : 1;
  return sign * Math.sqrt(Math.abs(delta)) * OVERDRAG_STIFFNESS;
}

export default {
  evaluate({ inputs, outputs, state, viewport, feel }) {
    if (!state.spring) {
      state.spring = feel.sharedSystem.createSpringWithBouncinessAndSpeed(6, 16);
      state.spring.setCurrentValue(0);
      state.spring.setEndValue(0);
      state.committed = 0;
    }

    const touch = inputs.touch;
    const n = (inputs.cardCount ?? CARD_COUNT) - 1;

    let offset = state.committed;

    if (touch && touch.active && (touch.phase === 'begin' || touch.phase === 'move')) {
      // Convert horizontal pan to card-index delta.
      const dIdx = -(touch.deltaX ?? 0) * 2.2;  // sensitivity
      const raw = state.committed + dIdx;

      if (raw < 0) {
        offset = rubberBand(raw);
      } else if (raw > n) {
        offset = n + rubberBand(raw - n);
      } else {
        offset = raw;
      }
      state.spring.setCurrentValue(offset, true);
      state.spring.setEndValue(offset);
    } else if (touch && touch.phase === 'end') {
      // Commit: snap to nearest integer, spring target.
      const dIdx = -(touch.deltaX ?? 0) * 2.2;
      const raw = state.committed + dIdx;
      let target = Math.round(raw);
      if (target < 0) target = 0;
      if (target > n) target = n;
      state.committed = target;
      state.spring.setEndValue(target);
    }

    outputs.offset = state.spring.getCurrentValue();
    outputs.committedIndex = state.committed;
  },
};
