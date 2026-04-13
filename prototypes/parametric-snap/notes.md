# parametric-snap (P2)

The P2 variant of the parametric snap engine. Where `feel-snap` bakes the
golden-ratio foundation into the patch graph, this prototype exposes the
dependency-injection surface in the UI: three on-screen buttons swap the
active foundation at runtime, and the same two draggable text layers pick
up new snap targets on the very next frame.

## What it proves

- The shared engine's `createSceneSnapPatch` already accepts a live
  `inputs.foundationType` string and uses it to look up a foundation fn in
  the `Foundations` dict. No code changes to the patch itself.
- A tiny controller patch (`foundation-controller.mjs`) reads three tap
  gestures and writes a string output. Wiring fans that output into every
  scene-snap patch's `inputs.foundationType`. That's the whole DI surface.
- Multiple draggable layers can share the same foundation source of truth
  via fan-out wiring (one `from`, N `to`s).

## How to drive it

1. Load `/?sketch=parametric-snap`.
2. Drag the two text cards around. By default they snap to the golden
   phi grid (0.382 / 0.618 verticals and horizontals).
3. Tap `THIRDS` — subsequent drags snap to 1/3 and 2/3 lines, plus the
   four "power point" corner targets.
4. Tap `HALVES` — drags snap to the 0.5 / 0.5 center cross and the exact
   center point.
5. Tap `GOLDEN` to return to phi.

Trackpad horizontal wheel still rotates a focused layer and snaps to
cardinals (0 / 90 / 180 / 270), same as feel-snap.

## Architecture

```
tapGolden ─┐
tapThirds ─┼─> foundation-ctl ──outputs.foundationType──┬─> snap-title.inputs.foundationType
tapHalves ─┘                                            └─> snap-subtitle.inputs.foundationType

panTitle    ─> snap-title.inputs.touch        ─> titleText.transform.{x,y}
panSubtitle ─> snap-subtitle.inputs.touch     ─> subtitleText.transform.{x,y}
rotTitle    ─> rot-title.inputs.rotate        ─> titleText.transform.rotation
rotSubtitle ─> rot-subtitle.inputs.rotate     ─> subtitleText.transform.rotation
```

The controller is topologically upstream of the two snap patches, so the
runtime's toposort places it earlier in the evaluate order. Wiring
propagation happens after all patches evaluate on a given frame, which
means the snap patches see a newly-tapped foundation one frame later —
imperceptible in practice.

## Tap dedup

`foundation-controller.mjs` is edge-triggered on each tap's `at`
timestamp. The runtime's tap handler emits `{ phase: 'tap', at }` on the
pointerup frame and reverts to `{ phase: 'idle' }` on the next rAF tick.
Tracking `state.lastGoldenAt` etc. ensures a single tap event is consumed
exactly once, even if evaluate reads the same object on consecutive
frames.

## Known limitations (deferred P2 stretch goals)

- **No live foundation label.** Layer text is set at build time and the
  runtime doesn't support writing back to `layer.spec.text` from a patch.
  The hint label at the top is static ("tap a button below to swap
  foundation"). Users infer the active foundation from the snap behavior.
  A future `text-binding` extension to the runtime could solve this.
- **Guides stay golden.** The four visible phi guide rects don't change
  when the foundation swaps — only the invisible snap targets do. The
  point of P2 is demonstrating the DI swap, not the visual guide swap.
  Adding dynamic guide visibility would require per-frame layer style
  mutation, which the runtime doesn't currently support.
- **No aspect-ratio foundations.** Every foundation fn runs on the full
  viewport. A future variant could accept an aspect-ratio parameter and
  offset the guide space.
- **No active-state button highlighting.** The GOLDEN button is styled
  accent and the other two muted at boot, but they don't re-style when
  tapped (same layer-style-mutation limitation).
