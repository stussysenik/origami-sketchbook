/**
 * SNAP RESOLVER PATCH — the orchestrator
 * ─────────────────────────────────────────────────────────────────────────────
 * Purpose: Given a raw position and a flat list of snap targets (collected
 *          upstream from parent → siblings → foundation in priority order),
 *          finds the nearest target within radius and returns the snapped
 *          position, guides to highlight, and a strength score for haptic.
 *
 *          This is the parametric-snap engine's heart. It is DUMB by design:
 *          it doesn't know anything about foundations, layers, or parents.
 *          It just receives a pre-ordered target list and picks the best one.
 *          All "which target wins" logic lives in HOW the caller orders the
 *          list and filters it upstream.
 *
 *          Axis semantics:
 *            - 'line' target with axis:'x' snaps ONLY the X component
 *            - 'line' target with axis:'y' snaps ONLY the Y component
 *            - 'point' target snaps BOTH axes (wins over two lines if closer)
 *          A line-x and a line-y target can both be active at once — that's
 *          how corner-to-guide snap gets a diagonal feel.
 *
 *          Pure function — no state.
 *
 * INPUTS
 *   rawX        : Number  — Desired X in normalized canvas coords (0..1)
 *   rawY        : Number  — Desired Y
 *   targetsJSON : String  — JSON-encoded flat target list (pre-ordered by caller)
 *   radius      : Number  — Snap radius in same normalized units (default 0.03)
 *   enabled     : Boolean — Master toggle
 *
 * OUTPUTS
 *   snappedX    : Number  — X after snapping (== rawX if no snap)
 *   snappedY    : Number  — Y after snapping (== rawY if no snap)
 *   didSnap     : Boolean — True if any target was within radius
 *   strength    : Number  — 0..1, highest proximity among active snaps
 *   guidesJSON  : String  — JSON array of active target refs to highlight
 *
 * HOW TO USE WITH KAMI:
 *   Cmd+J → "prefer point targets over line targets within a tighter radius"
 *   Cmd+J → "add a magnet-strength exponent to shape the proximity curve"
 * ─────────────────────────────────────────────────────────────────────────────
 */
function(inputs) {
  var rawX    = inputs.rawX    !== undefined ? inputs.rawX    : 0.5;
  var rawY    = inputs.rawY    !== undefined ? inputs.rawY    : 0.5;
  var radius  = inputs.radius  !== undefined ? inputs.radius  : 0.03;
  var enabled = inputs.enabled !== undefined ? inputs.enabled : true;

  if (!enabled) {
    return {
      snappedX: rawX,
      snappedY: rawY,
      didSnap: false,
      strength: 0,
      guidesJSON: '[]'
    };
  }

  var targets = [];
  try { targets = JSON.parse(inputs.targetsJSON || '[]'); } catch (e) {}

  // Track the best candidate per axis for line targets, and the best
  // overall point target. Points win iff within radius AND closer than
  // the best pair of lines would be.
  var bestXDist = Infinity, bestXTarget = null;
  var bestYDist = Infinity, bestYTarget = null;
  var bestPointDist = Infinity, bestPointTarget = null;

  for (var i = 0; i < targets.length; i++) {
    var t = targets[i];
    if (!t || !t.geometry) continue;

    if (t.kind === 'line') {
      if (t.geometry.axis === 'x') {
        var dx = Math.abs(rawX - t.geometry.value);
        if (dx < bestXDist) { bestXDist = dx; bestXTarget = t; }
      } else if (t.geometry.axis === 'y') {
        var dy = Math.abs(rawY - t.geometry.value);
        if (dy < bestYDist) { bestYDist = dy; bestYTarget = t; }
      }
    } else if (t.kind === 'point') {
      var pdx = rawX - t.geometry.x;
      var pdy = rawY - t.geometry.y;
      var d = Math.sqrt(pdx * pdx + pdy * pdy);
      if (d < bestPointDist) { bestPointDist = d; bestPointTarget = t; }
    }
  }

  var snappedX = rawX;
  var snappedY = rawY;
  var didSnap = false;
  var strength = 0;
  var activeGuides = [];

  // A point target that's within radius beats independent x/y line snaps —
  // it pulls both axes at once. Otherwise let the best line on each axis
  // snap independently (corner + edge-alignment simultaneously).
  if (bestPointTarget && bestPointDist <= radius) {
    snappedX = bestPointTarget.geometry.x;
    snappedY = bestPointTarget.geometry.y;
    didSnap = true;
    strength = 1 - (bestPointDist / radius);
    activeGuides.push(bestPointTarget);
  } else {
    if (bestXTarget && bestXDist <= radius) {
      snappedX = bestXTarget.geometry.value;
      didSnap = true;
      strength = Math.max(strength, 1 - (bestXDist / radius));
      activeGuides.push(bestXTarget);
    }
    if (bestYTarget && bestYDist <= radius) {
      snappedY = bestYTarget.geometry.value;
      didSnap = true;
      strength = Math.max(strength, 1 - (bestYDist / radius));
      activeGuides.push(bestYTarget);
    }
  }

  return {
    snappedX:   snappedX,
    snappedY:   snappedY,
    didSnap:    didSnap,
    strength:   strength,
    guidesJSON: JSON.stringify(activeGuides)
  };
}
