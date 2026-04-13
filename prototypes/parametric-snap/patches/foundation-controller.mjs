// Foundation controller — reads three tap gestures and outputs the current
// foundation type string ('golden' | 'thirds' | 'halves'). Edge-triggered on
// each tap's `at` timestamp so a single tap event is only consumed once.
//
// The runtime's tap handler (runtime.js ~L330) emits:
//   { type: 'tap', active: false, phase: 'tap', x, y, at: performance.now() }
// on the pointerup frame, then reverts to { phase: 'idle' } on the next
// rAF tick. Because evaluate() can run on both frames, we guard with both
// `phase === 'tap'` and a per-button `at` dedup — a fresh timestamp means
// a new tap, not a stale one.
//
// Output: outputs.foundationType — wired to every scene-snap patch's
// inputs.foundationType so all draggable layers share the same foundation.

export default {
  evaluate({ inputs, outputs, state }) {
    if (!state.initialized) {
      state.foundationType = 'golden';
      state.lastGoldenAt = 0;
      state.lastThirdsAt = 0;
      state.lastHalvesAt = 0;
      state.initialized = true;
    }

    const g = inputs.goldenTap;
    const t = inputs.thirdsTap;
    const h = inputs.halvesTap;

    if (g && g.phase === 'tap' && typeof g.at === 'number' && g.at !== state.lastGoldenAt) {
      state.foundationType = 'golden';
      state.lastGoldenAt = g.at;
    }
    if (t && t.phase === 'tap' && typeof t.at === 'number' && t.at !== state.lastThirdsAt) {
      state.foundationType = 'thirds';
      state.lastThirdsAt = t.at;
    }
    if (h && h.phase === 'tap' && typeof h.at === 'number' && h.at !== state.lastHalvesAt) {
      state.foundationType = 'halves';
      state.lastHalvesAt = h.at;
    }

    outputs.foundationType = state.foundationType;
  },
};
