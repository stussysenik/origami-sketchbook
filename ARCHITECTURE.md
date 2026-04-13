# Architecture

How the sketchbook actually works — the mental model behind the runtime,
the dataflow patch graph, the sketch folder format, and the
currently-shipping parametric snap engine.

This is the *how* and *why*. For *what we use*, see
[`TECHSTACK.md`](./TECHSTACK.md). For the durable north star, see
[`VISION.md`](./VISION.md).

## Table of contents

- [The two halves: platform vs content](#the-two-halves-platform-vs-content)
- [Frame loop — what happens on every tick](#frame-loop--what-happens-on-every-tick)
- [The sketch folder — one prototype on disk](#the-sketch-folder--one-prototype-on-disk)
- [The patch dataflow graph](#the-patch-dataflow-graph)
- [Coordinate system in detail](#coordinate-system-in-detail)
- [Gestures — how input reaches patches](#gestures--how-input-reaches-patches)
- [The parametric snap engine](#the-parametric-snap-engine)
  - [The idea](#the-idea)
  - [Architecture of the engine](#architecture-of-the-engine)
  - [Code layout on disk](#code-layout-on-disk)
  - [The three prototype shells](#the-three-prototype-shells)
- [Swift port path](#swift-port-path)

---

## The two halves: platform vs content

The sketchbook is two things, cleanly separated:

```
┌──────────────────────────────┐    ┌──────────────────────────────┐
│  PLATFORM                    │    │  CONTENT                     │
│                              │    │                              │
│  runtime/*                   │    │  prototypes/<name>/          │
│  patches/* (Kami canonical)  │    │    ├─ sketch.json            │
│  backend/go/mcp/*            │    │    ├─ patches/*.mjs          │
│                              │    │    ├─ notes.md               │
│  General-purpose. Stable.    │    │    └─ history/  (gitignored) │
│  Never knows about any       │    │                              │
│  specific sketch.            │    │  Specific to one interaction │
└──────────────────────────────┘    └──────────────────────────────┘
```

The platform is a reusable interpreter. Sketches are data it interprets.
You author sketches by writing files in `prototypes/<name>/`, never by
modifying the platform.

## Frame loop — what happens on every tick

Every `requestAnimationFrame`, `runtime/runtime.js` does four steps in
order:

```
1. feel.sharedSystem.loop(dt)
   └─ advance spring physics

2. for each patch in topological order:
     patch.impl.evaluate({
       inputs,    ← read-only, populated from wiring (last frame)
       outputs,   ← writeable, where the patch writes its result
       state,     ← persistent per-patch memory (survives frames)
       layers,    ← read-only dict: {layerId: {spec, xPosition, …}}
       viewport,  ← { w: innerWidth, h: innerHeight }
       dt, now,
       feel,      ← shared math lib (springs, clamps, easings)
     })

3. propagateWiring()
   └─ walk every wire in sketch.json, copy value from source output
      to destination input or layer transform field

4. feel.updateLayers(denormalize(layers))
   └─ apply translate3d to every DOM element
```

Key properties:

- **Topological order** — if patch B reads from patch A, A evaluates
  first. Computed from the wiring graph at load time.
- **Wiring propagates AFTER evaluation** — which means patches see
  *last frame's* outputs on their inputs. There is one frame of latency
  between source and sink (~16ms), usually imperceptible for human
  gestures.
- **Layers are read-only during evaluation** — patches can't mutate them
  directly. They output position deltas and the runtime applies them.

## The sketch folder — one prototype on disk

Every prototype has the same shape:

```
prototypes/my-sketch/
├── sketch.json       ← declarative: layers, patches, wiring, gestures
├── patches/          ← runtime-format ES module patches
│   ├── snap-foo.mjs
│   └── snap-bar.mjs
├── notes.md          ← annotations: what you tried, what's next
└── history/          ← auto-snapshots on mutation, gitignored
```

`sketch.json` is the entire declarative surface. It looks like:

```jsonc
{
  "schema": "origami-sketch/v1",                  // required
  "name": "my-sketch",
  "goal": "one sentence describing the point",
  "createdAt": "2026-04-13T00:00:00Z",

  "layers": [
    {
      "id": "myLayer",
      "type": "text",                              // or "rect" | "image"
      "x": 0.5, "y": 0.5,                          // normalized 0..1
      "w": 0.2, "h": 0.1,                          // normalized 0..1
      "text": "hello",                             // text layers only
      "style": { "color": "#fff" },                // raw CSS
      "nonSnap": true                              // opt out of snap targets
    }
  ],

  "patches": [
    { "id": "my-patch", "source_file": "my-patch.mjs" }
  ],

  "gestures": [
    { "id": "pan1", "type": "pan", "target": "myLayer" }
  ],

  "wiring": [
    // gesture → patch input
    { "from": "pan1", "to": "my-patch.inputs.touch" },
    // patch output → layer transform
    { "from": "my-patch.outputs.x", "to": "myLayer.transform.x" },
    // patch output → another patch input (fan-out allowed)
    { "from": "ctrl.outputs.kind", "to": "snap-a.inputs.kind" },
    { "from": "ctrl.outputs.kind", "to": "snap-b.inputs.kind" }
  ]
}
```

## The patch dataflow graph

Each runtime patch is an ES module with this exact shape:

```js
// prototypes/my-sketch/patches/my-patch.mjs
export default {
  evaluate({ inputs, outputs, state, layers, viewport, dt, now, feel }) {
    // 1. Initialize state on first call
    if (!state.initialized) {
      state.someCounter = 0;
      state.initialized = true;
    }

    // 2. Read from inputs (last frame's wired values)
    const touch = inputs.touch;
    if (!touch || !touch.active) return;

    // 3. Compute, optionally mutating state for memory
    state.someCounter += 1;

    // 4. Write to outputs — these become wiring sources NEXT frame
    outputs.x = touch.deltaX;
    outputs.y = touch.deltaY;
  },
};
```

### Why the dataflow model (instead of callbacks / hooks / reactivity)

1. **Determinism.** Given the same inputs and state, a patch always
   produces the same outputs. No ordering bugs, no stale closures, no
   hidden subscriptions.
2. **Hot-reload clean.** Replace a patch file, the runtime re-imports
   it, the state object persists. You're tuning live without reloading
   the page.
3. **Ports 1:1 to Swift.** A pure `evaluate()` function is trivial to
   translate to a Swift `static func`. No runtime coupling to port.
4. **Inspectable.** `sketch.json` IS the entire graph. Want to know why
   a layer moves? Read the wiring.

### Patch state lifecycle

- `state` is an `Object.create(null)` created once per patch instance at
  load time
- It persists across frames and across sketch.json hot reloads (within
  a session)
- It is **not** persisted to disk — that's what `history/` and
  `notes.md` are for
- Each patch instance has its own state; two patches with different
  `id`s but the same `source_file` get independent state objects

## Coordinate system in detail

**Everything normalized to [0..1]** over the viewport. Exactly one
denormalize step happens per frame, inside the runtime, just before the
CSS transform goes to the DOM:

```
spec.x, spec.y             → CSS left, top           (fixed at mount time)
patch outputs.x, outputs.y → L.xPosition, yPosition  (OFFSETS from spec,
                                                      still NORMALIZED)
denormalize() multiplies   → translate3d(xPosition*vw px,
                                         yPosition*vh px, 0)
```

So:

- A patch that wants to move a layer 10% right sets `outputs.x = 0.1`.
- A layer spec'd at `{x: 0.5, y: 0.5}` starts centered. If a patch
  outputs `{x: 0, y: 0}`, the layer stays at its spec position. If the
  patch outputs `{x: 0.1, y: 0}`, the layer shifts 10% of viewport
  width right of center.

This is **load-bearing** because it makes sketches viewport-agnostic.
The same sketch runs identically on a 1920px-wide desktop screen and a
375px phone. No breakpoints, no responsive math, no `vw`/`vh` units in
your patches.

## Gestures — how input reaches patches

Six gesture types, defined in `runtime/runtime.js`'s `bindGestures()`:

| Type | Output fields | Trigger |
|---|---|---|
| `pan` | `{active, phase, x, y, startX, startY, deltaX, deltaY}` | pointerdown → pointermove → pointerup |
| `tap` | `{active, phase, x, y, at}` | short pointerup; `phase === 'tap'` for exactly one frame |
| `long-press` | `{active, phase, x, y}` | 500ms pointerdown |
| `rotate` | `{active, phase, deltaRad}` | horizontal wheel event (trackpad 2-finger) |
| `pinch` | `{active, phase, scale, deltaScale}` | wheel + ctrlKey (macOS trackpad pinch) |
| `wheel` | `{active, phase, deltaX, deltaY, ctrlKey}` | raw wheel event |

Each gesture binds to a DOM element (a layer or `root` for the whole
stage). Wiring routes the gesture's live state into a patch input via
`{ "from": "gestureId", "to": "patchId.inputs.fieldName" }`.

## The parametric snap engine

Currently-shipping prototype series: `feel-snap`, `parametric-snap`,
`template-snap`.

### The idea

Layers compose into a **scene graph with one root** — the "founder,
originator, absolute bottom." New layers snap to the **composite
boundary** of everything already placed, plus an **injectable
Foundation** (golden ratio, thirds, halves — extensible to hex, polar,
custom).

As you build, the grid gets richer — the composite *is* the grid.

This is constructive geometry for Story design. You pick a foundation,
you drop your first layer (it becomes the root), subsequent layers find
their "correct" position by snapping to edges, corners, intersections,
and phi guides.

### Architecture of the engine

```
Canvas( aspectRatio )                                ← injected
  └─ Foundation( golden | thirds | halves | … )      ← injected
       └─ ROOT Layer (founder)
            ├─ Child Layer A
            │    └─ Grandchild…
            └─ Child Layer B

Each layer:
  - has one parent (or null if root)
  - exposes .snapTargets() via an injected SnapTargetProvider strategy
  - inherits transform from parent (pos/rot/scale cascade)

SnapResolver( rawPos, layer, sceneGraph, foundation, radius )
  → priority order: parent → siblings → foundation
  → returns { snappedPos, guides, strength }
```

Every boundary is an interface. You can drop in a new `Foundation` (e.g.
`HexFoundation`), a new `SnapTargetProvider` (e.g. `PathUnionTargets`
for circular layers), or a new UI shell without touching anything else.
Dependency injection all the way down.

### Code layout on disk

```
patches/                              ← Kami-format canonical (Swift port
│                                       reference — NOT runtime-loaded)
├── foundation-golden.js
├── foundation-thirds.js
├── foundation-halves.js
├── bbox-targets.js
├── snap-resolver.js
└── rotation-cardinal.js

prototypes/_parametric-engine/
└── engine-core.mjs                   ← pure ES module with:
                                        - goldenRatioFoundation
                                        - thirdsFoundation
                                        - halvesFoundation
                                        - Foundations dict (DI lookup)
                                        - bboxTargets
                                        - snapResolve
                                        - rotationCardinalSnap
                                        - createSceneSnapPatch (factory)
                                        - createRotationSnapPatch (factory)

prototypes/feel-snap/
prototypes/parametric-snap/
prototypes/template-snap/             ← three prototype shells that import
                                        from _parametric-engine via tiny
                                        per-layer wrapper files
```

**Why two copies of the math?** Top-level `patches/*.js` files are in
Kami format (`function(inputs) { … }`) — they're the source for
hand-editing inside Origami Studio via Cmd+J, AND the 1:1 port target
for Swift. The runtime wants ES modules with `evaluate({inputs,
outputs, state, …})`, which is a different shape. Rather than duplicate
logic, the ES-module version in `_parametric-engine/engine-core.mjs` is
the single runtime source of truth, and the top-level Kami files are
the Swift port source of truth. They're kept in sync by hand (they're
small).

### The three prototype shells

Each prototype is the same engine with a different UI shell exposing a
different slice of the DI surface:

| Shell | Canvas | Foundation | Start layers | DI exposed in UI |
|---|---|---|---|---|
| **P1 `feel-snap`** | 9:16 hardcoded | Golden hardcoded | 4 phi guides + 2 draggable text | none — just drag |
| **P2 `parametric-snap`** | 9:16 hardcoded | tap buttons: Golden / Thirds / Halves | same + 3 tap buttons + hint | foundation switcher wired through a controller patch to scene-snap patches' `inputs.foundationType` |
| **P3 `template-snap`** | 9:16 hardcoded | Golden hardcoded | curated: 4 phi guides + brand + title + subtitle + CTA, each on a compositional anchor | none — user drags to tweak |

**Per-layer wrapper pattern.** Because the runtime doesn't pass a
patch's spec to `evaluate()`, each draggable layer needs its own tiny
wrapper file that bakes the target `layerId` into a closure:

```js
// prototypes/feel-snap/patches/snap-titleText.mjs
import { createSceneSnapPatch }
  from '../../_parametric-engine/engine-core.mjs';

export default createSceneSnapPatch({
  layerId: 'titleText',
  foundationType: 'golden',
});
```

Three lines of wrapper per layer. The engine is one file.

## Swift port path

Every Kami-format patch at `patches/*.js` ports 1:1 to a Swift static
function:

```
patches/foundation-golden.js    →  GoldenRatioFoundation.snapTargets()
patches/foundation-thirds.js    →  ThirdsFoundation.snapTargets()
patches/foundation-halves.js    →  HalvesFoundation.snapTargets()
patches/bbox-targets.js         →  BBoxTargets.snapTargets(for: Layer)
patches/snap-resolver.js        →  SnapResolver.resolve(…)
patches/rotation-cardinal.js    →  RotationCardinalSnap.snap(angle:)
                                   (already exists at
                                    AlignmentEngine.swift:124-170)
```

The Swift target is
`glyph/ios-native/Glyph/Sources/Engine/ParametricSnapEngine.swift`,
coexisting with the existing `AlignmentEngine` until the new engine is
proven feel-right in the sketchbook. See
[`glyph/docs/superpowers/specs/2026-04-13-glyph-parametric-snap-design.md`](https://github.com/stussysenik/glyph/blob/main/docs/superpowers/specs/2026-04-13-glyph-parametric-snap-design.md)
for the full design.

---

*Last updated: 2026-04-13 — added during the parametric-snap engine
prototype series.*
