/**
 * SNAP MATH PATCH
 * ─────────────────────────────────────────────────────────────────────────────
 * Purpose: Takes a raw element position and snaps it to the nearest grid point,
 *          guide line, canvas edge, or center. Returns the snapped position plus
 *          visual feedback values (how close we are, which axis snapped).
 *
 * INPUTS
 *   rawX       : Number  — Element center X (normalized 0–1)
 *   rawY       : Number  — Element center Y (normalized 0–1)
 *   gridJSON   : String  — Grid line JSON from grid-overlay patch
 *   snapRadius : Number  — Snap threshold (normalized, default 0.03 ≈ ~12pt on iPhone)
 *   snapEnabled: Boolean — Master snap toggle
 *   snapToEdges: Boolean — Also snap to canvas edges
 *   snapToCenter: Boolean — Also snap to canvas center
 *
 * OUTPUTS
 *   snappedX       : Number  — Final X after snap
 *   snappedY       : Number  — Final Y after snap
 *   didSnapX       : Boolean — Whether X axis snapped
 *   didSnapY       : Boolean — Whether Y axis snapped
 *   snapStrength   : Number  — 0–1 proximity to snap point (for haptic feedback)
 *   snapIndicatorX : Number  — X position of the snap guide to highlight
 *   snapIndicatorY : Number  — Y position of the snap guide to highlight
 *
 * HOW TO USE WITH KAMI:
 *   Select this patch → Cmd+J → e.g. "also snap to element edges for collision alignment"
 * ─────────────────────────────────────────────────────────────────────────────
 */
function(inputs) {
  var rawX        = inputs.rawX        !== undefined ? inputs.rawX        : 0.5;
  var rawY        = inputs.rawY        !== undefined ? inputs.rawY        : 0.5;
  var snapRadius  = inputs.snapRadius  !== undefined ? inputs.snapRadius  : 0.03;
  var snapEnabled = inputs.snapEnabled !== undefined ? inputs.snapEnabled : true;
  var snapEdges   = inputs.snapToEdges   || false;
  var snapCenter  = inputs.snapToCenter  || true;

  // Parse grid lines from the grid-overlay patch
  var gridLines = [];
  try { gridLines = JSON.parse(inputs.gridJSON || "[]"); } catch(e) {}

  // Build the list of snap targets on each axis
  var snapTargetsX = [];
  var snapTargetsY = [];

  gridLines.forEach(function(line) {
    if (line.axis === "vertical"  || line.axis === "center-v") snapTargetsX.push(line.x1);
    if (line.axis === "horizontal"|| line.axis === "center-h") snapTargetsY.push(line.y1);
  });

  if (snapEdges) {
    snapTargetsX.push(0, 1);
    snapTargetsY.push(0, 1);
  }
  if (snapCenter) {
    snapTargetsX.push(0.5);
    snapTargetsY.push(0.5);
  }

  // Find closest snap point on each axis
  function findSnap(value, targets, radius) {
    var best = null;
    var bestDist = Infinity;
    targets.forEach(function(t) {
      var d = Math.abs(value - t);
      if (d < bestDist) { bestDist = d; best = t; }
    });
    if (best !== null && bestDist <= radius) {
      return { snapped: best, dist: bestDist, strength: 1 - (bestDist / radius) };
    }
    return { snapped: value, dist: null, strength: 0 };
  }

  var resultX = snapEnabled ? findSnap(rawX, snapTargetsX, snapRadius) : { snapped: rawX, dist: null, strength: 0 };
  var resultY = snapEnabled ? findSnap(rawY, snapTargetsY, snapRadius) : { snapped: rawY, dist: null, strength: 0 };

  var strength = Math.max(resultX.strength, resultY.strength);

  return {
    snappedX:       resultX.snapped,
    snappedY:       resultY.snapped,
    didSnapX:       resultX.dist !== null,
    didSnapY:       resultY.dist !== null,
    snapStrength:   strength,
    snapIndicatorX: resultX.dist !== null ? resultX.snapped : -1,
    snapIndicatorY: resultY.dist !== null ? resultY.snapped : -1
  };
}
