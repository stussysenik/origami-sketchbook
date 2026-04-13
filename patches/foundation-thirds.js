/**
 * FOUNDATION — RULE OF THIRDS PATCH
 * ─────────────────────────────────────────────────────────────────────────────
 * Purpose: Generates guide lines and snap targets for a rule-of-thirds
 *          foundation. Splits the canvas at 1/3 and 2/3 on both axes —
 *          the classic photography grid. Same interface as
 *          foundation-golden.js, so it's drop-in swappable via DI.
 *
 *          Pure function — no state.
 *
 * INPUTS
 *   width      : Number  — Canvas width (unit-free)
 *   height     : Number  — Canvas height
 *   showCenter : Boolean — Include canvas center crosshair
 *
 * OUTPUTS
 *   guidesJSON  : String — JSON array of renderable guides
 *   targetsJSON : String — JSON array of snap targets for the resolver
 *
 * HOW TO USE WITH KAMI:
 *   Cmd+J → "add the 4 power-point intersections as explicit point targets"
 * ─────────────────────────────────────────────────────────────────────────────
 */
function(inputs) {
  var showCenter = inputs.showCenter || false;

  var A = 1 / 3;
  var B = 2 / 3;

  var guides = [
    { kind: 'line', axis: 'vertical',   x1: A, y1: 0, x2: A, y2: 1, key: 'v-third-1' },
    { kind: 'line', axis: 'vertical',   x1: B, y1: 0, x2: B, y2: 1, key: 'v-third-2' },
    { kind: 'line', axis: 'horizontal', x1: 0, y1: A, x2: 1, y2: A, key: 'h-third-1' },
    { kind: 'line', axis: 'horizontal', x1: 0, y1: B, x2: 1, y2: B, key: 'h-third-2' }
  ];

  if (showCenter) {
    guides.push({ kind: 'line', axis: 'center-v', x1: 0.5, y1: 0,   x2: 0.5, y2: 1,   key: 'v-center' });
    guides.push({ kind: 'line', axis: 'center-h', x1: 0,   y1: 0.5, x2: 1,   y2: 0.5, key: 'h-center' });
  }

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

  // Bonus: the 4 power points (third-line intersections) as explicit
  // point targets. These give the "photography focal point" feel on drop.
  targets.push({ kind: 'point', geometry: { x: A, y: A }, priority: 1, ownerId: 'foundation', role: 'power-tl' });
  targets.push({ kind: 'point', geometry: { x: B, y: A }, priority: 1, ownerId: 'foundation', role: 'power-tr' });
  targets.push({ kind: 'point', geometry: { x: A, y: B }, priority: 1, ownerId: 'foundation', role: 'power-bl' });
  targets.push({ kind: 'point', geometry: { x: B, y: B }, priority: 1, ownerId: 'foundation', role: 'power-br' });

  return {
    guidesJSON:  JSON.stringify(guides),
    targetsJSON: JSON.stringify(targets)
  };
}
