/**
 * ROTATION SNAP PATCH
 * ─────────────────────────────────────────────────────────────────────────────
 * Purpose: Takes a raw rotation angle and snaps it to the nearest allowed
 *          rotation step. Default steps are 0°, 45°, 90°, 135°, 180°, etc.
 *          Outputs the snapped angle plus a "snap burst" value (0→1→0) that
 *          drives a haptic or visual pop in Origami.
 *
 * INPUTS
 *   rawAngle    : Number  — Raw drag rotation in degrees (-180 to 180)
 *   snapStep    : Number  — Snap increment in degrees (default 45)
 *   snapRadius  : Number  — Snap threshold in degrees (default 8)
 *   snapEnabled : Boolean — Master snap toggle
 *   freeRotate  : Boolean — When true: free-rotate, ignore snap (hold modifier key)
 *
 * OUTPUTS
 *   snappedAngle : Number  — Final rotation in degrees
 *   didSnap      : Boolean — Whether rotation snapped this frame
 *   snapBurst    : Number  — 0–1 pulse signal when snap triggers (connect to haptic)
 *   nearestStep  : Number  — The step we snapped to (for UI label: "90°")
 *   snapDelta    : Number  — Distance from snap point (for pull-back animation)
 *
 * HOW TO USE WITH KAMI:
 *   Cmd+J → "also snap to 30° steps when two-finger gesture is detected"
 * ─────────────────────────────────────────────────────────────────────────────
 */
function(inputs) {
  var rawAngle    = inputs.rawAngle    !== undefined ? inputs.rawAngle    : 0;
  var snapStep    = inputs.snapStep    !== undefined ? inputs.snapStep    : 45;
  var snapRadius  = inputs.snapRadius  !== undefined ? inputs.snapRadius  : 8;
  var snapEnabled = inputs.snapEnabled !== undefined ? inputs.snapEnabled : true;
  var freeRotate  = inputs.freeRotate  || false;

  // Normalise angle to 0–360
  var normalised = ((rawAngle % 360) + 360) % 360;

  if (!snapEnabled || freeRotate) {
    return {
      snappedAngle: rawAngle,
      didSnap:      false,
      snapBurst:    0,
      nearestStep:  Math.round(rawAngle / snapStep) * snapStep,
      snapDelta:    0
    };
  }

  // Find nearest step
  var nearest  = Math.round(normalised / snapStep) * snapStep;
  var delta    = normalised - nearest;
  var absDelta = Math.abs(delta);
  var snapped  = absDelta <= snapRadius;

  // snapBurst: a quick 0→1→0 pulse when we first land on a snap point.
  // Origami's Pop animation can pick this up as a trigger for haptics.
  var burst = snapped ? (1 - absDelta / snapRadius) : 0;

  // Convert nearest back to signed degrees matching rawAngle range
  var snappedAngle = snapped ? nearest : normalised;
  // Re-apply original sign convention (keep range -180 to 180)
  if (snappedAngle > 180) snappedAngle -= 360;

  return {
    snappedAngle: snapped ? snappedAngle : rawAngle,
    didSnap:      snapped,
    snapBurst:    burst,
    nearestStep:  nearest > 180 ? nearest - 360 : nearest,
    snapDelta:    delta
  };
}
