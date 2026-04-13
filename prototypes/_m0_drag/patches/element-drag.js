// prototypes/_m0_drag/patches/element-drag.js
//
// Drags a layer 1:1 with a pan gesture. On release, the layer stays
// wherever the pointer left it. Spring-back is intentionally out of
// scope for M0 — this patch proves the gesture→patch→layer pipeline
// end-to-end; M2 sketches layer snap-back on top.
//
// Inputs (wired from a pan gesture):
//   inputs.touch: {
//     active: bool, phase: "idle"|"begin"|"move"|"end",
//     x, y: normalized [0..1] pointer position,
//     deltaX, deltaY: normalized delta from gesture start
//   }
//
// Outputs (wired to layer transform):
//   outputs.x, outputs.y: pixel deltas to apply to the layer's base
//   position (the runtime denormalizes and writes to the transform
//   string via LayerHookup).

export default {
  evaluate({ inputs, outputs, state, viewport }) {
    const touch = inputs.touch;
    if (!state.initialized) {
      state.baseX = 0;
      state.baseY = 0;
      state.initialized = true;
    }
    if (touch && touch.active && (touch.phase === 'begin' || touch.phase === 'move')) {
      // Live drag: delta is in normalized units, convert to px then add to base.
      outputs.x = state.baseX + (touch.deltaX ?? 0) * viewport.w;
      outputs.y = state.baseY + (touch.deltaY ?? 0) * viewport.h;
    } else if (touch && touch.phase === 'end') {
      // Commit: the committed delta becomes the new base; outputs hold at that.
      state.baseX = state.baseX + (touch.deltaX ?? 0) * viewport.w;
      state.baseY = state.baseY + (touch.deltaY ?? 0) * viewport.h;
      outputs.x = state.baseX;
      outputs.y = state.baseY;
    } else {
      // Idle: hold at committed base.
      outputs.x = state.baseX;
      outputs.y = state.baseY;
    }
  },
};
