# template-snap (P3)

The third prototype in the parametric snap-engine series. Where `feel-snap`
tests the raw physics of dragging two anonymous blocks onto phi lines, and
`parametric-snap` exposes the foundation/radius knobs, **template-snap** asks
a different question:

> What does the snap engine feel like when the starting composition is
> already good, and your job is simply to nudge the pieces?

It is a curated Instagram Story starter: a brand mark at the top, a big
italic display headline anchored on the top-left phi intersection, a soft
supporting subtitle under it, and a warm gold pill-shaped CTA low on the
canvas. Drag any of the four text layers and they snap to:

- the golden-ratio foundation guides (0.382 / 0.618 vertical and horizontal)
- every sibling's bbox edges, centers, and corners
- their own current committed position (via spec + base accumulator)

Rotation snaps to cardinals (0°, 90°, 180°, 270°) at a 5° threshold.

## Layout rationale

Each layer lives on a specific compositional anchor so that a naive
re-arrangement can't help but land on another strong point:

| Layer        | Position (x, y) | Why it lives there                                                                                    |
|--------------|-----------------|-------------------------------------------------------------------------------------------------------|
| `brandText`  | (0.50, 0.10)    | Centered "masthead" — the brand mark reads first, low visual weight, muted gold.                      |
| `titleText`  | (0.382, 0.382)  | Top-left phi intersection. The classic photographic focal point (same as rule-of-thirds NW power pt). |
| `subtitleText` | (0.618, 0.55) | Offset diagonal from the title — right-aligned on the right phi column so the eye completes a Z.       |
| `ctaText`    | (0.50, 0.85)    | Low + centered. Thumbs-to-screen friendly on a Story, and visually grounded beneath all the copy.      |

The golden guides are drawn as 0.2% wide / 95% tall gold rectangles with
`nonSnap: true` so they stay fixed and don't contribute bbox targets.

## How to drive it

- **Drag**: press and move any text layer. Guides light up conceptually as
  the scene-snap patch pulls the position onto foundation lines and sibling
  edges within the 2.5% snap radius.
- **Rotate**: hover the layer and scroll horizontally on a trackpad. The
  rotation cardinal-snap patch catches at 0°/90°/180°/270° ±5°.
- **Release**: the snapped offset commits as the new base. Next drag starts
  from there.

## What this prototype proves

Snap mechanics are most satisfying when the user starts from a layout that
is already good. The user isn't composing from zero; they're editing a
pre-built template. Every move either:

1. lands on a foundation guide (the whole scene realigns), or
2. lands on a sibling edge (layers visually touch / share a baseline), or
3. lands back on the committed base position (soft hold).

This prototype also exercises **4 simultaneous draggable layers** — the
first time the engine's per-layer factory pattern is stressed with more
than two participants. Each draggable layer has its own scene-snap patch
instance AND its own rotation-snap patch instance, for 8 patches total.

## Known limitations (out of scope)

- No live text editing — `text` field is fixed in `sketch.json`.
- No color picker, palette swap, or background image.
- No undo / redo.
- No multi-select or group drag.
- No alignment preview lines (the guides are static; active snap targets
  are not highlighted in this prototype).

These belong to downstream editor surfaces, not the snap-engine proof.
