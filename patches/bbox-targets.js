/**
 * BBOX TARGETS PATCH — layer SnapTargetProvider, v1 default
 * ─────────────────────────────────────────────────────────────────────────────
 * Purpose: Given a layer's axis-aligned bounding box (center + size), produces
 *          the snap targets that box contributes to the composite. Every
 *          rectangular layer uses this by default; circular / path layers
 *          swap in a different SnapTargetProvider without touching the
 *          snap resolver.
 *
 *          Targets emitted per layer:
 *            - 3 vertical lines   (left edge, center-x, right edge)
 *            - 3 horizontal lines (top edge, center-y, bottom edge)
 *            - 4 corner points
 *            - 1 center point
 *          Total: 11 targets, tagged with the layer's id as ownerId so the
 *          resolver can filter by lineage.
 *
 *          Pure function — no state.
 *
 * INPUTS
 *   id      : String — Layer id (becomes ownerId on each emitted target)
 *   x       : Number — bbox center x (normalized 0..1)
 *   y       : Number — bbox center y
 *   w       : Number — bbox width  (normalized)
 *   h       : Number — bbox height (normalized)
 *
 * OUTPUTS
 *   targetsJSON : String — JSON array of { kind, geometry, priority, ownerId, role }
 *
 * HOW TO USE WITH KAMI:
 *   Cmd+J → "also emit diagonals from corner to corner as line targets"
 *   Cmd+J → "add margin inset targets at 8% for safe-area layouts"
 * ─────────────────────────────────────────────────────────────────────────────
 */
function(inputs) {
  var id = inputs.id || 'layer';
  var x  = inputs.x  !== undefined ? inputs.x  : 0.5;
  var y  = inputs.y  !== undefined ? inputs.y  : 0.5;
  var w  = inputs.w  !== undefined ? inputs.w  : 0.2;
  var h  = inputs.h  !== undefined ? inputs.h  : 0.1;

  var halfW = w / 2;
  var halfH = h / 2;

  var L  = x - halfW;
  var R  = x + halfW;
  var T  = y - halfH;
  var B  = y + halfH;
  var CX = x;
  var CY = y;

  var targets = [
    // Vertical line targets
    { kind: 'line',  geometry: { axis: 'x', value: L  }, priority: 2, ownerId: id, role: 'left-edge' },
    { kind: 'line',  geometry: { axis: 'x', value: CX }, priority: 2, ownerId: id, role: 'center-x'  },
    { kind: 'line',  geometry: { axis: 'x', value: R  }, priority: 2, ownerId: id, role: 'right-edge'},

    // Horizontal line targets
    { kind: 'line',  geometry: { axis: 'y', value: T  }, priority: 2, ownerId: id, role: 'top-edge'   },
    { kind: 'line',  geometry: { axis: 'y', value: CY }, priority: 2, ownerId: id, role: 'center-y'   },
    { kind: 'line',  geometry: { axis: 'y', value: B  }, priority: 2, ownerId: id, role: 'bottom-edge'},

    // Corner + center point targets
    { kind: 'point', geometry: { x: L,  y: T  }, priority: 2, ownerId: id, role: 'tl-corner' },
    { kind: 'point', geometry: { x: R,  y: T  }, priority: 2, ownerId: id, role: 'tr-corner' },
    { kind: 'point', geometry: { x: L,  y: B  }, priority: 2, ownerId: id, role: 'bl-corner' },
    { kind: 'point', geometry: { x: R,  y: B  }, priority: 2, ownerId: id, role: 'br-corner' },
    { kind: 'point', geometry: { x: CX, y: CY }, priority: 2, ownerId: id, role: 'center'    }
  ];

  return { targetsJSON: JSON.stringify(targets) };
}
