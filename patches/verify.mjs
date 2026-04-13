// Numeric verification for patches/*.js
//
// These patch files export a top-level `function(inputs){...}` expression that
// Origami Studio wraps in a JavaScript Patch. For verification we strip the
// file headers, wrap in `const fn = ...`, eval it, and call it with fixtures.
//
// Run:  node patches/verify.mjs
// Pass: every assertion prints ✓. Any failure throws.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

function loadPatch(filename) {
  const src = fs.readFileSync(path.join(here, filename), "utf8");
  // Strip the leading block comment, leaving `function(inputs){...}` on its own.
  const fnSrc = src.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, "").trim();
  // Wrap as an expression so `eval` returns the function.
  return new Function(`return (${fnSrc});`)();
}

const grid     = loadPatch("grid-overlay.js");
const snap     = loadPatch("snap-math.js");
const rotation = loadPatch("rotation-snap.js");
const drag     = loadPatch("element-drag.js");

let pass = 0, fail = 0;
function assert(label, cond, detail = "") {
  if (cond) { pass++; console.log(`  ✓ ${label}`); }
  else      { fail++; console.log(`  ✗ ${label}  ${detail}`); }
}
function close(a, b, eps = 1e-9) { return Math.abs(a - b) <= eps; }

// ─── grid-overlay ───────────────────────────────────────────────────────────
console.log("grid-overlay.js");
{
  const thirds = grid({ gridType: 0 });
  const lines  = JSON.parse(thirds.lineJSON);
  const vLines = lines.filter(l => l.axis === "vertical").map(l => l.x1).sort();
  const hLines = lines.filter(l => l.axis === "horizontal").map(l => l.y1).sort();
  assert("thirds → 2 vertical + 2 horizontal", vLines.length === 2 && hLines.length === 2);
  assert("thirds vertical at 1/3, 2/3", close(vLines[0], 1/3) && close(vLines[1], 2/3));
  assert("thirds horizontal at 1/3, 2/3", close(hLines[0], 1/3) && close(hLines[1], 2/3));

  const halves = grid({ gridType: 1 });
  const hl = JSON.parse(halves.lineJSON);
  assert("halves → 1 vertical @ 0.5 + 1 horizontal @ 0.5",
    hl.length === 2 &&
    hl.some(l => l.axis === "vertical" && close(l.x1, 0.5)) &&
    hl.some(l => l.axis === "horizontal" && close(l.y1, 0.5)));

  const golden = grid({ gridType: 2 });
  const gl = JSON.parse(golden.lineJSON);
  assert("golden vertical ≈ 0.618", gl.some(l => l.axis === "vertical" && close(l.x1, 1/1.618, 1e-6)));

  const custom = grid({ gridType: 3, columns: 4, rows: 5 });
  const cl = JSON.parse(custom.lineJSON);
  const cVerts = cl.filter(l => l.axis === "vertical").length;
  const cHoris = cl.filter(l => l.axis === "horizontal").length;
  assert("custom 4×5 → 3 vertical + 4 horizontal", cVerts === 3 && cHoris === 4);

  assert("opacity passthrough", grid({ gridType: 0, opacity: 0.42 }).opacity === 0.42);
}

// ─── snap-math ──────────────────────────────────────────────────────────────
console.log("\nsnap-math.js");
{
  // Feed it a synthetic grid with a vertical line at 1/3.
  const gridJSON = JSON.stringify([{ axis: "vertical", x1: 1/3, y1: 0, x2: 1/3, y2: 1 }]);

  // 1. Far from the line → no snap.
  const r1 = snap({ rawX: 0.9, rawY: 0.9, gridJSON });
  assert("far from line → no X snap", r1.didSnapX === false);
  assert("far from line → snappedX unchanged", close(r1.snappedX, 0.9));

  // 2. Within radius (0.03) → snap.
  const r2 = snap({ rawX: 1/3 + 0.01, rawY: 0.9, gridJSON });
  assert("within 0.01 of vertical line → snaps",  r2.didSnapX === true);
  assert("snappedX == 1/3",                        close(r2.snappedX, 1/3));
  assert("snapStrength > 0.5 when close",          r2.snapStrength > 0.5);

  // 3. Exactly on the line → max strength.
  const r3 = snap({ rawX: 1/3, rawY: 0.5, gridJSON });
  assert("exactly on line → strength === 1",       close(r3.snapStrength, 1));

  // 4. Disabled.
  const r4 = snap({ rawX: 1/3, rawY: 0.5, gridJSON, snapEnabled: false });
  assert("disabled → no snap even on line",        r4.didSnapX === false && close(r4.snappedX, 1/3));

  // 5. Center snap (always-on default).
  const r5 = snap({ rawX: 0.502, rawY: 0.502, gridJSON: "[]" });
  assert("near center (0.502) → snaps to 0.5",     r5.didSnapX && close(r5.snappedX, 0.5));

  // 6. Edges off by default.
  const r6 = snap({ rawX: 0.01, rawY: 0.5, gridJSON: "[]" });
  assert("near edge → no snap when snapToEdges false", r6.didSnapX === false);
}

// ─── rotation-snap ──────────────────────────────────────────────────────────
console.log("\nrotation-snap.js");
{
  const r1 = rotation({ rawAngle: 88 });
  assert("88° → snaps to 90°",                     r1.didSnap && close(r1.snappedAngle, 90));
  assert("88° burst > 0",                          r1.snapBurst > 0);

  const r2 = rotation({ rawAngle: 0 });
  assert("0° → snaps to 0° (burst max)",           r2.didSnap && close(r2.snappedAngle, 0) && close(r2.snapBurst, 1));

  const r3 = rotation({ rawAngle: 67 });
  assert("67° → outside radius → no snap",         r3.didSnap === false);

  const r4 = rotation({ rawAngle: 135 });
  assert("135° → snaps to 135°",                   r4.didSnap && (close(r4.snappedAngle, 135) || close(r4.snappedAngle, -225 + 360)));

  const r5 = rotation({ rawAngle: 42, snapEnabled: false });
  assert("disabled → raw passthrough",             r5.didSnap === false && close(r5.snappedAngle, 42));

  const r6 = rotation({ rawAngle: -92 });
  assert("-92° → snaps (near -90°/270°)",          r6.didSnap);
}

// ─── element-drag ───────────────────────────────────────────────────────────
console.log("\nelement-drag.js");
{
  // Not dragging, no snap → position is just the clamped touch.
  const r1 = drag({ touchX: 0.5, touchY: 0.5, isDragging: false });
  assert("center input → finalX 0.5",              close(r1.finalX, 0.5));
  assert("not dragging → dragOpacity 1.0",         close(r1.dragOpacity, 1.0));

  // Dragging → opacity drops, scale bumps.
  const r2 = drag({ touchX: 0.5, touchY: 0.5, isDragging: true });
  assert("dragging → dragOpacity 0.75",            close(r2.dragOpacity, 0.75));
  assert("dragging → scaleBoost 1.05",             close(r2.scaleBoost, 1.05));

  // Clamping: touch at 0.02 with element halfWidth 0.1 → clamp to 0.1
  const r3 = drag({ touchX: 0.02, touchY: 0.5, elementW: 0.2 });
  assert("over-left touch clamped to halfW (0.1)", close(r3.finalX, 0.1));

  // Magnet blend: didSnapX true, snapStrength 1 → finalX equals snappedX
  const r4 = drag({ touchX: 0.34, touchY: 0.5, didSnapX: true, snappedX: 1/3, snapStrength: 1, isDragging: true });
  // With MAGNET_EASE = 0.6 and strength 1, finalX = clamp + (snap - clamp) * 0.6
  const expected4 = 0.34 + (1/3 - 0.34) * 1 * 0.6;
  assert("drag with strong snap → magnet blend 0.6", close(r4.finalX, expected4, 1e-9));

  // Release fully locks.
  const r5 = drag({ touchX: 0.34, touchY: 0.5, didSnapX: true, snappedX: 1/3, snapStrength: 1, isDragging: false, justReleased: true });
  assert("release with snap → finalX == snappedX",  close(r5.finalX, 1/3));

  // showSnapLine gated on dragging AND strength > 0.3
  const r6 = drag({ touchX: 0.5, isDragging: true, snapStrength: 0.5 });
  const r7 = drag({ touchX: 0.5, isDragging: true, snapStrength: 0.1 });
  assert("strong snap while dragging → showSnapLine true",  r6.showSnapLine === true);
  assert("weak snap while dragging → showSnapLine false",   r7.showSnapLine === false);
}

// ─── integration: grid → snap → drag pipeline ──────────────────────────────
console.log("\nintegration: grid → snap-math → element-drag");
{
  const g = grid({ gridType: 0 });           // Rule of Thirds
  const s = snap({                            // drag to a point near the left third
    rawX: 1/3 + 0.008,
    rawY: 0.5,
    gridJSON: g.lineJSON,
    snapRadius: 0.03,
  });
  const d = drag({
    touchX: 1/3 + 0.008,
    touchY: 0.5,
    snappedX: s.snappedX,
    snappedY: s.snappedY,
    didSnapX: s.didSnapX,
    didSnapY: s.didSnapY,
    snapStrength: s.snapStrength,
    isDragging: true,
  });
  assert("pipeline: snaps to 1/3 vertical line",   s.didSnapX && close(s.snappedX, 1/3));
  assert("pipeline: magnet pulls finalX toward 1/3", d.finalX < 1/3 + 0.008 && d.finalX > 1/3);
  assert("pipeline: snap line shown during drag",   d.showSnapLine === true);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
