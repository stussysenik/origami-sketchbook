/**
 * GRID OVERLAY PATCH
 * ─────────────────────────────────────────────────────────────────────────────
 * Purpose: Calculates grid line positions for the story canvas overlay.
 *          Outputs normalized positions (0–1) so Origami layers can scale
 *          to any canvas size without changes.
 *
 * INPUTS
 *   gridType   : Number  — 0 = Rule of Thirds  1 = Halves  2 = Golden Ratio  3 = Custom
 *   columns    : Number  — Custom column count (used when gridType = 3)
 *   rows       : Number  — Custom row count    (used when gridType = 3)
 *   opacity    : Number  — Grid line opacity 0–1
 *   showCenter : Boolean — Show center crosshair
 *
 * OUTPUTS
 *   gridJSON   : String  — JSON array of { x, width, y, height } rects for each cell
 *   lineJSON   : String  — JSON array of { x1, y1, x2, y2 } for each guide line
 *   colCount   : Number  — Resolved column count
 *   rowCount   : Number  — Resolved row count
 *   opacity    : Number  — Pass-through for layer connections
 *
 * HOW TO USE WITH KAMI:
 *   Select this JavaScript Patch in Origami Studio.
 *   Hit Cmd+J → describe a change (e.g. "add a 4-column magazine grid").
 *   Kami will generate the updated function body.
 * ─────────────────────────────────────────────────────────────────────────────
 */
function(inputs) {
  var type       = inputs.gridType   || 0;
  var customCols = inputs.columns    || 3;
  var customRows = inputs.rows       || 3;
  var opacity    = inputs.opacity    !== undefined ? inputs.opacity : 0.25;
  var showCenter = inputs.showCenter || false;

  // Resolve columns / rows for each grid type
  var GOLDEN = 1.618;
  var cols, rows, colRatios, rowRatios;

  if (type === 0) {          // Rule of Thirds
    cols = 3; rows = 3;
    colRatios = [1/3, 2/3];
    rowRatios = [1/3, 2/3];

  } else if (type === 1) {   // Halves
    cols = 2; rows = 2;
    colRatios = [0.5];
    rowRatios = [0.5];

  } else if (type === 2) {   // Golden Ratio (vertical split at 1/φ)
    cols = 2; rows = 2;
    colRatios = [1 / GOLDEN];
    rowRatios = [1 / GOLDEN];

  } else {                   // Custom
    cols = Math.max(1, Math.min(customCols, 12));
    rows = Math.max(1, Math.min(customRows, 12));
    colRatios = [];
    rowRatios = [];
    for (var c = 1; c < cols; c++) colRatios.push(c / cols);
    for (var r = 1; r < rows; r++) rowRatios.push(r / rows);
  }

  // Build guide lines (normalized 0–1 coordinates)
  var lines = [];

  colRatios.forEach(function(x) {
    lines.push({ x1: x, y1: 0, x2: x, y2: 1, axis: "vertical" });
  });
  rowRatios.forEach(function(y) {
    lines.push({ x1: 0, y1: y, x2: 1, y2: y, axis: "horizontal" });
  });

  if (showCenter) {
    lines.push({ x1: 0.5, y1: 0, x2: 0.5, y2: 1, axis: "center-v", isCenterLine: true });
    lines.push({ x1: 0,   y1: 0.5, x2: 1, y2: 0.5, axis: "center-h", isCenterLine: true });
  }

  // Build cell rects
  var allColEdges = [0].concat(colRatios).concat([1]);
  var allRowEdges = [0].concat(rowRatios).concat([1]);
  var cells = [];

  for (var row = 0; row < allRowEdges.length - 1; row++) {
    for (var col = 0; col < allColEdges.length - 1; col++) {
      cells.push({
        x:      allColEdges[col],
        y:      allRowEdges[row],
        width:  allColEdges[col + 1] - allColEdges[col],
        height: allRowEdges[row + 1] - allRowEdges[row],
        index:  row * (allColEdges.length - 1) + col
      });
    }
  }

  return {
    lineJSON:  JSON.stringify(lines),
    gridJSON:  JSON.stringify(cells),
    colCount:  cols,
    rowCount:  rows,
    opacity:   opacity
  };
}
