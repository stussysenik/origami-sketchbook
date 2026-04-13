/**
 * FOUNDATION — GOLDEN RATIO PATCH
 * ─────────────────────────────────────────────────────────────────────────────
 * Purpose: Generates guide lines and snap targets for a golden-ratio
 *          foundation on any aspect ratio. Canvas coordinates are normalized
 *          0–1 on both axes; the φ split lands at 1/φ ≈ 0.382 and
 *          (1 − 1/φ) ≈ 0.618 on each axis. This is the v1 default foundation
 *          for Instagram Story design.
 *
 *          Pure function — given the same inputs, returns the same outputs.
 *          Used by the SnapResolver as one of three priority-ordered
 *          target sources (parent → siblings → foundation).
 *
 * INPUTS
 *   width      : Number  — Canvas width (unit-free; runtime rescales)
 *   height     : Number  — Canvas height
 *   showCenter : Boolean — Include canvas center crosshair as extra guides
 *
 * OUTPUTS
 *   guidesJSON  : String — JSON array of renderable guides
 *                          [{ kind: 'line', axis, x1, y1, x2, y2, key }]
 *   targetsJSON : String — JSON array of snap targets for the resolver
 *                          [{ kind: 'line', geometry: { axis, value },
 *                             priority, ownerId: 'foundation' }]
 *
 * HOW TO USE WITH KAMI:
 *   Cmd+J → "add a golden spiral overlay at the primary φ intersection"
 *   Cmd+J → "expose a custom phi input so the user can dial the ratio"
 * ─────────────────────────────────────────────────────────────────────────────
 */
function(inputs) {
  var showCenter = inputs.showCenter || false;

  var PHI = 1.6180339887;
  var A = 1 / PHI;        // ≈ 0.382
  var B = 1 - A;          // ≈ 0.618

  var guides = [
    { kind: 'line', axis: 'vertical',   x1: A,   y1: 0,   x2: A,   y2: 1, key: 'v-phi-1' },
    { kind: 'line', axis: 'vertical',   x1: B,   y1: 0,   x2: B,   y2: 1, key: 'v-phi-2' },
    { kind: 'line', axis: 'horizontal', x1: 0,   y1: A,   x2: 1,   y2: A, key: 'h-phi-1' },
    { kind: 'line', axis: 'horizontal', x1: 0,   y1: B,   x2: 1,   y2: B, key: 'h-phi-2' }
  ];

  if (showCenter) {
    guides.push({ kind: 'line', axis: 'center-v', x1: 0.5, y1: 0,   x2: 0.5, y2: 1,   key: 'v-center' });
    guides.push({ kind: 'line', axis: 'center-h', x1: 0,   y1: 0.5, x2: 1,   y2: 0.5, key: 'h-center' });
  }

  // Snap targets are the same geometry as lines, but flattened to
  // { axis, value } so the resolver can treat them uniformly alongside
  // layer edges from bbox-targets.
  var targets = [];
  guides.forEach(function(g) {
    if (g.axis === 'vertical' || g.axis === 'center-v') {
      targets.push({
        kind: 'line',
        geometry: { axis: 'x', value: g.x1 },
        priority: 1,
        ownerId: 'foundation',
        role: g.key
      });
    } else if (g.axis === 'horizontal' || g.axis === 'center-h') {
      targets.push({
        kind: 'line',
        geometry: { axis: 'y', value: g.y1 },
        priority: 1,
        ownerId: 'foundation',
        role: g.key
      });
    }
  });

  return {
    guidesJSON:  JSON.stringify(guides),
    targetsJSON: JSON.stringify(targets)
  };
}
