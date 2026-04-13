/**
 * ELEMENT DRAG PATCH
 * ─────────────────────────────────────────────────────────────────────────────
 * Purpose: Converts raw drag touch data into a final element position, taking
 *          snap feedback from snap-math.js into account. Handles the "magnet"
 *          feel — slow pull toward snap then pop-lock — and outputs a locked
 *          position once the user releases.
 *
 * INPUTS
 *   touchX      : Number  — Raw touch X (normalized 0–1)
 *   touchY      : Number  — Raw touch Y (normalized 0–1)
 *   isDragging  : Boolean — True while finger is on screen
 *   justReleased: Boolean — True on the frame the finger lifts
 *   snappedX    : Number  — Snap-math output X
 *   snappedY    : Number  — Snap-math output Y
 *   didSnapX    : Boolean — Snap-math X axis snapped
 *   didSnapY    : Boolean — Snap-math Y axis snapped
 *   snapStrength: Number  — 0–1 proximity weight from snap-math
 *   elementW    : Number  — Element width (normalized, for bounds clamping)
 *   elementH    : Number  — Element height (normalized)
 *
 * OUTPUTS
 *   finalX      : Number  — Element center X to use for layer position
 *   finalY      : Number  — Element center Y to use for layer position
 *   isLocked    : Boolean — True when element is snapped and released
 *   dragOpacity : Number  — 0.7 while dragging, 1.0 when dropped (for visual feedback)
 *   scaleBoost  : Number  — Slight scale-up (1.05) while dragging, 1.0 when locked
 *   showSnapLine: Boolean — Whether to show snap guide highlights
 *
 * HOW TO USE WITH KAMI:
 *   Cmd+J → "add momentum so the element coasts slightly after release"
 *   Cmd+J → "add a rubber-band effect when dragged outside canvas bounds"
 * ─────────────────────────────────────────────────────────────────────────────
 */
function(inputs) {
  var touchX       = inputs.touchX       !== undefined ? inputs.touchX       : 0.5;
  var touchY       = inputs.touchY       !== undefined ? inputs.touchY       : 0.5;
  var isDragging   = inputs.isDragging   || false;
  var justReleased = inputs.justReleased || false;
  var snappedX     = inputs.snappedX     !== undefined ? inputs.snappedX     : touchX;
  var snappedY     = inputs.snappedY     !== undefined ? inputs.snappedY     : touchY;
  var didSnapX     = inputs.didSnapX     || false;
  var didSnapY     = inputs.didSnapY     || false;
  var snapStrength = inputs.snapStrength !== undefined ? inputs.snapStrength : 0;
  var elementW     = inputs.elementW     !== undefined ? inputs.elementW     : 0.2;
  var elementH     = inputs.elementH     !== undefined ? inputs.elementH     : 0.1;

  // Clamp so element center never goes outside canvas
  var halfW = elementW / 2;
  var halfH = elementH / 2;
  var clampedX = Math.max(halfW, Math.min(1 - halfW, touchX));
  var clampedY = Math.max(halfH, Math.min(1 - halfH, touchY));

  // Blend between raw clamped position and snap position based on proximity
  // snapStrength = 1 → fully snapped, 0 → raw touch position
  var MAGNET_EASE = 0.6; // how aggressively it pulls (0 = instant, 1 = no pull)
  var blendX = didSnapX ? snappedX : clampedX;
  var blendY = didSnapY ? snappedY : clampedY;

  // Interpolate with magnet ease
  var finalX = clampedX + (blendX - clampedX) * snapStrength * MAGNET_EASE;
  var finalY = clampedY + (blendY - clampedY) * snapStrength * MAGNET_EASE;

  // When released, snap fully if we were close
  if (justReleased) {
    finalX = didSnapX ? snappedX : clampedX;
    finalY = didSnapY ? snappedY : clampedY;
  }

  // Visual feedback values
  var dragOpacity  = isDragging ? 0.75 : 1.0;
  var scaleBoost   = isDragging ? 1.05 : 1.0;
  var isLocked     = !isDragging && (didSnapX || didSnapY);
  var showSnapLine = isDragging && snapStrength > 0.3;

  return {
    finalX:      finalX,
    finalY:      finalY,
    isLocked:    isLocked,
    dragOpacity: dragOpacity,
    scaleBoost:  scaleBoost,
    showSnapLine: showSnapLine
  };
}
