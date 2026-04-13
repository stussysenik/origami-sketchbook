# feel-snap — P1 of the Parametric Snap Engine

**Goal:** Nail the *feel* of composite-boundary snap on a golden-ratio
foundation. This is the hardcoded-config prototype — one aspect, one
foundation, two draggable layers — so all energy goes into the feel.

## What this proves

1. **Foundation guides work** — the two phi vertical lines and two phi
   horizontal lines are rendered as thin static layers and participate as
   snap targets from `goldenRatioFoundation()`.
2. **Composite-boundary snap** — each of the two text layers exposes bbox
   targets (11 per layer: 6 lines + 5 points) via `bboxTargets()`. While
   you drag one, the snap resolver pulls toward:
   - the foundation's phi guides
   - the *other* draggable layer's edges, corners, and center
   - the static guide rects are excluded (they carry `nonSnap: true`)
3. **Rotation cardinals** — trackpad rotate snaps each layer to
   0°/90°/180°/270° with the same math ported from
   `AlignmentEngine.swift:124-170`.
4. **Parametric + DI is not exposed in the UI yet.** The engine lives in
   `prototypes/_parametric-engine/engine-core.mjs` and is consumed via
   factory functions. P2 (parametric-snap) exposes foundation/aspect
   switching; P3 (template-snap) adds a curated starter tree. This
   prototype is the *feel* lane.

## Layout

- Four static golden guide rects (phi verticals + phi horizontals)
- `titleText` — draggable, starts above center
- `subtitleText` — draggable, starts below center

## How to drive it

- **Drag:** click-and-drag either text layer. Feel the layer pull toward
  the phi guides and the other layer's edges/corners as you approach.
- **Rotate:** hover over a layer, use trackpad horizontal wheel (or two
  finger rotate on a Magic Trackpad) — the angle accumulates and snaps
  to the nearest cardinal within 5°.

## Coordinate notes

All positions, sizes, and the snap radius are normalized 0..1 over the
viewport. The runtime denormalizes before calling feel.updateLayers —
see the comment block at the top of `engine-core.mjs`.

The scene-snap patch outputs `xPosition` / `yPosition` as *deltas* from
each layer's `spec.x` / `spec.y`. During a drag the delta is
`committed_base + live_gesture_delta`; on release the delta is committed
into state and held until the next drag.
