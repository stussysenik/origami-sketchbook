/**
 * FOUNDATION — HALVES PATCH
 * ─────────────────────────────────────────────────────────────────────────────
 * Purpose: Generates guide lines and snap targets for a halves foundation.
 *          Single split at 0.5 on each axis — the simplest possible
 *          foundation. Useful for minimalist centered compositions.
 *          Same interface as foundation-golden.js for DI swap-ability.
 *
 *          Pure function — no state.
 *
 * INPUTS
 *   width      : Number  — Canvas width (unit-free)
 *   height     : Number  — Canvas height
 *   showCenter : Boolean — (redundant here — center IS the halves split)
 *
 * OUTPUTS
 *   guidesJSON  : String — JSON array of renderable guides
 *   targetsJSON : String — JSON array of snap targets for the resolver
 *
 * HOW TO USE WITH KAMI:
 *   Cmd+J → "add a vesica piscis overlay through the two axis midpoints"
 * ─────────────────────────────────────────────────────────────────────────────
 */
function(inputs) {
  var guides = [
    { kind: 'line', axis: 'vertical',   x1: 0.5, y1: 0,   x2: 0.5, y2: 1,   key: 'v-half' },
    { kind: 'line', axis: 'horizontal', x1: 0,   y1: 0.5, x2: 1,   y2: 0.5, key: 'h-half' }
  ];

  var targets = [
    { kind: 'line',  geometry: { axis: 'x', value: 0.5 }, priority: 1, ownerId: 'foundation', role: 'v-half' },
    { kind: 'line',  geometry: { axis: 'y', value: 0.5 }, priority: 1, ownerId: 'foundation', role: 'h-half' },
    { kind: 'point', geometry: { x: 0.5, y: 0.5 },        priority: 1, ownerId: 'foundation', role: 'center' }
  ];

  return {
    guidesJSON:  JSON.stringify(guides),
    targetsJSON: JSON.stringify(targets)
  };
}
