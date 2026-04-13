# Glyph Prototype Workflow
## Origami + Kami → Swift

---

## WHERE TO WRITE CODE

```
PHASE 1 — PROTOTYPE (you are here)
~/Desktop/origami-playground/
├── story_builder.origami      ← open this in Origami Studio
├── patches/                   ← JS patch source files (Kami edits these)
│   ├── grid-overlay.js        ← grid line calculation
│   ├── snap-math.js           ← snap-to-grid logic
│   ├── rotation-snap.js       ← 90°/45° rotation locking
│   └── element-drag.js        ← drag with magnet snap feel
└── WORKFLOW.md                ← you're reading it

PHASE 2 — PRODUCTION (when prototype feels right)
~/Desktop/instagram-story-builder/ios-native/Glyph/
├── (SwiftUI)                  ← app shell, toolbar, font picker, GIF browser
└── (UIKit / Objective-C)      ← the canvas: gestures, snap math, CALayer
```

**Rule**: nothing goes in the Glyph folder until the interaction feel is
validated in Origami. Origami is cheap. UIKit code is expensive.

---

## THE KAMI LOOP (how to iterate on a patch)

1. Open `story_builder.origami` in Origami Studio
2. Find a JavaScript Patch in the patch graph (e.g. "Snap Math")
3. Hit **Cmd+J** → Kami overlay appears over that patch
4. Describe what you want to change in plain English, e.g.:
   - *"also snap to element edges for collision alignment"*
   - *"add rubber-band bounce when dragged outside canvas bounds"*
   - *"make the magnet pull faster when within 5pt"*
5. Kami streams the updated JS back — review, save
6. Copy the updated function body back into the matching file in `patches/`
   (keeps the well-commented source in sync with what's in the .origami)

---

## WHAT TO PROTOTYPE FIRST (priority order)

### 1. Grid Toggle Feel
- Tap the blue "Grid" button → cycles through Thirds → Halves → Golden → Custom
- Watch the lines reposition on canvas
- **Validate**: does switching feel instant and satisfying?
- **Kami prompt if broken**: *"Grid lines should animate position change with a
  spring (tension 200, friction 20) when gridType changes"*

### 2. Snap Magnet Pull
- Drag the "YOUR STATEMENT" text toward a grid line
- Within ~12pt it should pull toward the line (green flash, haptic)
- **Validate**: does it feel like a designer tool or like a toy?
- **Kami prompt to tune**: *"increase snap radius to 0.04 and make the pull
  feel more gradual — ease-in curve instead of linear"*

### 3. Rotation Lock
- Two-finger rotate the text element
- Should snap to 0°, 45°, 90°, 135°
- **Validate**: can you quickly slam to 90° without fighting the snap?
- **Kami prompt**: *"add a brief scale pulse (1.0 → 1.08 → 1.0) when rotation
  snaps to confirm the lock"*

### 4. GIF Placeholder
- Tap "GIF" button → GIF placeholder appears, becomes draggable
- Same snap system applies to GIF element
- **Validate**: can you align a GIF and a text block to the same grid line?

---

## QUESTIONS TO ANSWER IN ORIGAMI (before writing Swift)

- [ ] What grid types feel most useful? (Thirds probably wins, but test Golden)
- [ ] Should the grid always show, or only while dragging?
- [ ] How aggressive should snap be? (tune `snapRadius` in snap-math.js)
- [ ] Should rotation snap be always-on or hold-to-activate?
- [ ] Does the magnet feel too strong? Too weak?
- [ ] Do users need to see which grid line they snapped to?

Answer these in Origami where iteration is free.
Don't answer them in Swift where iteration is expensive.

---

## PORTING TO SWIFT (Phase 2 trigger)

**Move to Glyph when**:
- The grid snap feel is validated and tuned
- You can drag a text block + a GIF and align both to a grid line in one gesture
- Rotation snap to 90° feels natural
- You've shown it to 3+ people and their first reaction is "oh that's nice"

**What maps to Swift**:

| Origami Patch          | Swift equivalent                              |
|------------------------|-----------------------------------------------|
| `grid-overlay.js`      | `GridOverlayView.swift` (CAShapeLayer lines)  |
| `snap-math.js`         | `SnapCalculator.swift` (pure value type)      |
| `rotation-snap.js`     | `RotationSnapHandler.swift`                   |
| `element-drag.js`      | `DraggableElementView.swift` (UIPanGestureRecognizer + UIRotationGestureRecognizer) |
| Haptic patch           | `UIImpactFeedbackGenerator` (UIKit)           |
| Grid toggle counter    | `@State var gridType: GridType` (SwiftUI)     |

The JS patch logic is intentionally written with normalized (0–1) coordinates
so the Swift port is a straight translation — swap `inputs.x` for a CGFloat
parameter and you're done.

---

## ADDING NEW PATCHES WITH KAMI

When you need a new interaction not covered by existing patches:

1. Create a new `.js` file in `patches/` with the header comment block format
   (see existing files — inputs, outputs, purpose, Kami prompt examples)
2. Add an empty JavaScript Patch in Origami Studio
3. Open it with Kami → paste your description from the header
4. Kami generates the function body → paste into both Origami and the `.js` file
5. Wire the new patch into the connection graph

Good candidates for next patches:
- `font-picker.js` — cycle through font families on double-tap
- `color-picker.js` — text color from a preset palette
- `image-import.js` — bring in a photo from camera roll as a layer
- `export-preview.js` — render canvas to PNG, show share sheet

---

## TARGETS: ARTISTS + BRAND COMMUNICATORS

The prototype must answer two use cases before we build:

**Artist**: *"I want to post a statement. Big type, one image, looks deliberate."*
→ Grid keeps it composed. Snap keeps it aligned. Done in 30 seconds.

**Brand communicator**: *"I need to put our visual identity on this story."*
→ Grid gives consistent margins. Custom fonts match brand. GIFs add motion.

Both users should be able to get from open → export in under 60 seconds
in the Origami prototype. If it takes longer, the interactions need work.
