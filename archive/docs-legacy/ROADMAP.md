# ROADMAP

From "the `.origami` file won't open" → a verified, demoable prototype
interaction → a justified port to Glyph (Swift/Flutter). Each milestone has a
pass/fail check — no milestone counts as done without its evidence.

> See `TECHSTACK.md` for what every tool is and isn't.
> See `WORKFLOW.md` for the Kami iteration loop.

---

## Plan at a glance

```mermaid
mindmap
  root((Glyph<br/>Prototype))
    M0 Unblock open
      Rename JSON spec
      Create real .origami via Studio → Save
      Paste patches/*.js into JS Patches
      Wire connections from spec
    M1 First verified interaction
      Drag text layer
      Snap to grid line
      Haptic + green indicator
      Release locks in place
    M2 Feel iteration via Kami
      Grid toggle cycling
      Magnet tuning
      Rotation snap burst
      GIF placeholder parity
    M3 Two-element composition
      Text + GIF same grid line
      60s open-to-export path
      Artist + brand usability run
    M4 Port gate
      Mapping table exhausted
      3 users say "oh that's nice"
      Begin Glyph/ios-native port
    Deferred
      Local backend wiring
      Python AI refine
      Ruby sticker service
      Lua layout module
```

---

## Root-cause summary: why the current `.origami` won't open

- `file story_builder.origami` → `JSON data` (14 KB, hand-authored schema).
- Origami Studio's document format is proprietary binary/plist, produced
  **only** by the app itself via File → Save. It has no JSON import path.
- Therefore: no text edit to this file can make it openable. It's a design
  spec pretending to be a prototype. The fix is to stop trying to text-author
  the format and author the prototype inside Origami Studio itself, using the
  JSON file as a specification of *what to build*.
- Evidence: `/Users/s3nik/Desktop/origami` (the archived Quartz Composer
  plugin) uses NSArchive, not JSON — and it's unrelated to Origami Studio
  anyway. No schema match exists anywhere for the current file.

---

## M0 — Unblock "document could not be opened"

**Goal:** a real `story_builder.origami` that Origami Studio actually opens.

**Steps:**
1. **Rename the spec.** Move the current JSON out of the `.origami` namespace
   so Finder stops routing it to Origami Studio:
   `story_builder.origami` → `story_builder.spec.json`.
   *(Proposed move — confirm before I run it.)*
2. **Open Origami Studio** → New Document → iPhone 15 Pro → dark canvas
   (background `#0d0d0d`). Save as `story_builder.origami` in this folder.
3. **Build the layer tree from the spec** — `rootLayer.layers` in
   `story_builder.spec.json` is an ordered list of every rectangle, group,
   and text layer with exact coordinates. Mirror it in Origami's layer
   panel.
4. **Add the JavaScript Patches** — for each entry in `spec.patches` with
   `class: JavaScript`, drop a JS Patch and paste the **full, commented body**
   from the matching `patches/*.js` file (not the minified `settings.script`
   in the spec).
5. **Wire the connections** — the `spec.connections` array is a literal
   from→to list. Recreate each in the patch graph.
6. **Save.** File → Save. That save produces the real binary document.

**Exit criteria (M0 done when):**
- [ ] Double-clicking `story_builder.origami` opens it without error.
- [ ] The canvas shows: dark background, grid overlay, "YOUR STATEMENT" text
      layer, toolbar row at the bottom.
- [ ] The four JS patches (Grid Overlay, Snap Math, Rotation Snap, Element
      Drag) exist in the patch graph and are wired per the spec.

**Risk / watch-out:** resist the temptation to write a JSON-to-`.origami`
converter. Origami Studio's format is undocumented and versioned with the app.
The manual one-time build *is* the shortest path.

---

## M1 — First verified interaction (drag-snap-lock)

**Goal:** one end-to-end interaction that *feels right* and can be demoed.

**The interaction:** drag the "YOUR STATEMENT" text layer, see the vertical
snap indicator flash green when within ~12pt of a grid line, feel a haptic,
release → the layer locks on the line.

**Verification steps I can run for you now (no GUI needed):**
- [ ] `patches/*.js` are valid JavaScript (lint pass)
- [ ] `patches/*.js` coordinate math is correct (numeric unit test on
      `snap-math.js` and `element-drag.js` — pure functions, easy to test)
- [ ] Kami app builds from `/Users/s3nik/Desktop/kami/Kami.xcodeproj`
      (only if you want to confirm the copilot works)

**Verification steps only you can run (GUI):**
- [ ] M0 checklist passes
- [ ] Viewer window → drag the text → snap indicator appears
- [ ] Release → layer sits exactly on the grid line
- [ ] Haptic fires on snap entry

**Exit criteria (M1 done when):** you can reproduce the demo in under 10s
from a cold Origami Studio launch.

---

## M2 — Feel iteration via Kami

For each patch, there's a Kami prompt already written in the file header.
Use this milestone to burn through a small, ordered list of adjustments:

1. **Grid toggle** (`patches/grid-overlay.js`)
   - Tap "Grid" button → cycles Thirds → Halves → Golden → Custom
   - Kami prompt to test: *"animate line reposition with a spring (tension
     200, friction 20) when gridType changes"*
2. **Snap feel** (`patches/snap-math.js`, `patches/element-drag.js`)
   - Tune `snapRadius` live. Target: pull begins ~14pt, lock ~6pt.
   - Kami prompt: *"make the pull feel more gradual — ease-in instead of
     linear blend"*
3. **Rotation snap** (`patches/rotation-snap.js`)
   - Two-finger rotate → snaps to 0/45/90/135 with a burst
   - Kami prompt: *"add a 1.0 → 1.08 → 1.0 scale pulse on snap entry"*
4. **GIF placeholder**
   - Set `element_gif_01.opacity` to 1 → ensure same snap graph applies

**Exit criteria:** all four questions in `WORKFLOW.md` "QUESTIONS TO ANSWER
IN ORIGAMI" are answered — not theoretically, but *in Origami, on the canvas*.

---

## M3 — Two-element composition (the 60-second test)

**Target users** (from `WORKFLOW.md`):
- **Artist**: "I want to post a statement. Big type, one image, looks
  deliberate." — done in 30 seconds.
- **Brand communicator**: "Our visual identity on this story." — consistent
  margins, brand font, GIF motion.

**Exit criteria:**
- [ ] A text block and a GIF placeholder can be aligned to the same grid
      line in one gesture each
- [ ] Open → export shareable preview in ≤ 60 seconds
- [ ] 3 people shown → first reaction is "oh that's nice" (per the port gate
      in `WORKFLOW.md`)

---

## M4 — Port gate → Glyph (Phase 2)

When M3 is green, unlock the port to
`/Users/s3nik/Desktop/instagram-story-builder/ios-native/Glyph/`.

The mapping is mechanical thanks to normalized coordinates:

| Patch (`patches/*.js`) | Swift target |
|------------------------|--------------|
| `grid-overlay.js`      | `GridOverlayView.swift` (CAShapeLayer lines) |
| `snap-math.js`         | `SnapCalculator.swift` (pure value type)     |
| `rotation-snap.js`     | `RotationSnapHandler.swift`                  |
| `element-drag.js`      | `DraggableElementView.swift` (UIPanGestureRecognizer + UIRotationGestureRecognizer) |
| Haptic patch           | `UIImpactFeedbackGenerator`                  |
| Grid toggle counter    | `@State var gridType: GridType` (SwiftUI)    |

**Exit criteria:** `snap-math.js` and `rotation-snap.js` have Swift twins
with matching unit tests driven by the same numeric fixtures.

---

## Deferred (explicitly *not* Phase 1)

- Wiring the Go/Python/Ruby/Lua backend. Nothing in M0–M3 needs it.
  Reintroduce only when a specific JS patch demonstrably can't do the work
  locally (e.g. real AI text refinement, SVG sticker generation).
- Porting to Flutter. `instagram-story-builder/flutter/` exists but the
  SwiftUI/UIKit path is the primary target per `WORKFLOW.md`.
- Any "runtime" for `story_builder.spec.json`. It's a spec, not code.

---

## Open questions (answer before starting M0)

1. **Rename confirmation**: OK to rename the broken JSON to
   `story_builder.spec.json`? This stops Finder from handing it to Origami
   Studio and failing.
2. **Build-out responsibility**: do you want to assemble the real
   `.origami` in Origami Studio yourself, or should I write a step-by-step
   click-script + screenshot plan you can follow in one sitting?
3. **Kami build**: want me to verify `/Users/s3nik/Desktop/kami` builds
   under the current Xcode before M2, so the Cmd+J loop is known-working?

---

## Next concrete step (staff-engineer trail)

Rename the broken JSON to `story_builder.spec.json`, then spend 15 minutes
assembling the real document inside Origami Studio using the spec as a
layer-by-layer, patch-by-patch checklist. That one session clears M0 and
makes everything downstream (Kami loop, verified interaction, Swift port)
actually possible. Everything else in this roadmap is blocked on it.
