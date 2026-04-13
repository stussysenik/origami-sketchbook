// prototypes/drag-snap-text/patches/drag-snap.js
//
// Instagram-story text layer: drag the text, snap to the nearest
// rule-of-thirds horizontal guide (0.333, 0.5, 0.667 of the viewport
// height), emit a 1.0 → 1.06 → 1.0 scale pulse when the layer crosses
// into a snap zone, and hold position on release.
//
// Inputs:
//   touch: {active, phase, x, y, startX, startY, deltaX, deltaY}
//
// Outputs:
//   x, y: pixel position (applied to layer.transform.x/y)
//   scale: current scale including snap pulse
//   snapped: true the frame a new snap was entered

const SNAP_GUIDES_Y = [1 / 3, 1 / 2, 2 / 3];
const SNAP_RADIUS = 0.035;    // normalized viewport units
const PULSE_PEAK = 1.06;
const PULSE_DECAY = 6;        // larger = faster return to 1.0

export default {
  evaluate({ inputs, outputs, state, viewport, dt }) {
    const touch = inputs.touch;
    if (!state.initialized) {
      state.baseX = 0;
      state.baseY = 0;
      state.snappedGuideIdx = -1;
      state.pulse = 0;
      state.initialized = true;
    }

    let dxNorm = 0;
    let dyNorm = 0;
    if (touch && touch.active && (touch.phase === 'begin' || touch.phase === 'move')) {
      dxNorm = touch.deltaX ?? 0;
      dyNorm = touch.deltaY ?? 0;
    }

    // Candidate normalized center of the layer relative to its starting center (0.5, 0.5).
    const candY = 0.5 + (state.baseY / viewport.h) + dyNorm;

    // Find the nearest rule-of-thirds guide.
    let snappedIdx = -1;
    let snappedY = candY;
    let nearest = SNAP_RADIUS + 1;
    for (let i = 0; i < SNAP_GUIDES_Y.length; i++) {
      const d = Math.abs(candY - SNAP_GUIDES_Y[i]);
      if (d < nearest) {
        nearest = d;
        if (d < SNAP_RADIUS) {
          snappedIdx = i;
          snappedY = SNAP_GUIDES_Y[i];
        }
      }
    }

    // Detect just-entered snap → pulse trigger.
    const snappedThisFrame = snappedIdx !== -1 && snappedIdx !== state.snappedGuideIdx;
    if (snappedThisFrame) {
      state.pulse = 1;
    }
    state.snappedGuideIdx = snappedIdx;

    // Decay pulse (exponential) — smooth scale ramp.
    state.pulse = Math.max(0, state.pulse - PULSE_DECAY * dt);
    const scale = 1 + (PULSE_PEAK - 1) * state.pulse;

    // Commit position on release.
    if (touch && touch.phase === 'end') {
      state.baseX += (touch.deltaX ?? 0) * viewport.w;
      state.baseY = (snappedY - 0.5) * viewport.h;  // snap persists on release
    }

    // Output pixel offsets.
    if (touch && touch.active) {
      outputs.x = state.baseX + dxNorm * viewport.w;
      outputs.y = (snappedY - 0.5) * viewport.h;
    } else {
      outputs.x = state.baseX;
      outputs.y = state.baseY;
    }
    outputs.scale = scale;
    outputs.snapped = snappedThisFrame;
  },
};
