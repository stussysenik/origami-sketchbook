/**
 * ROTATION CARDINAL SNAP PATCH
 * ─────────────────────────────────────────────────────────────────────────────
 * Purpose: Snaps a rotation angle to the nearest cardinal (0°, 90°, 180°, 270°)
 *          if within threshold. Ported 1:1 from Glyph iOS
 *          AlignmentEngine.swift:124-170 so the JS prototype and the Swift
 *          target have identical semantics and haptic cadence.
 *
 *          Pure function — no state. Safe to call every frame during a
 *          rotation gesture.
 *
 * INPUTS
 *   angleDeg  : Number — Rotation in degrees (positive or negative, any range)
 *   threshold : Number — Snap threshold in degrees (default 5)
 *
 * OUTPUTS
 *   snapped   : Number  — Snapped angle normalized to [0, 360), or the raw
 *                         angle (normalized) if no snap occurred
 *   didSnap   : Boolean — True when within threshold of any cardinal
 *
 * HOW TO USE WITH KAMI:
 *   Cmd+J → "also snap to 45°/135° diagonals with a wider threshold"
 *   Cmd+J → "add a haptic tick input that fires once per cardinal crossing"
 * ─────────────────────────────────────────────────────────────────────────────
 */
function(inputs) {
  var angleDeg  = inputs.angleDeg  !== undefined ? inputs.angleDeg  : 0;
  var threshold = inputs.threshold !== undefined ? inputs.threshold : 5;

  function norm(a) {
    var x = a % 360;
    if (x < 0) x += 360;
    return x;
  }

  // Include ±equivalents so snapping works regardless of rotation direction
  // (matches AlignmentEngine.swift:127 exactly).
  var cardinals = [0, 90, 180, 270, -90, -180, -270, 360, -360];

  for (var i = 0; i < cardinals.length; i++) {
    var c = cardinals[i];
    if (Math.abs(angleDeg - c) <= threshold) {
      return {
        snapped: norm(c),
        didSnap: true
      };
    }
  }

  return {
    snapped: norm(angleDeg),
    didSnap: false
  };
}
