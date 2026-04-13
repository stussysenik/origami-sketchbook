# runtime/feel — attribution and provenance

The files in this directory supply the "feel" math that interactions in
the sketchbook use to look and behave like Origami Studio prototypes
(springs, transitions, layer hookup). They are derived from two
separate upstream sources, both MIT-licensed:

## 1. `SpringSystem.js` + `MathUtil.js`

**Derived from**: [`facebookarchive/rebound-js`](https://github.com/facebookarchive/rebound-js)
— Facebook's open-source spring animation library, the same physics
engine Origami Studio's Code Export templates target via
`rebound.SpringSystem` and `rebound.MathUtil`.

**License**: BSD (Facebook's archived `rebound-js` ships under a BSD
license, reproduced below).

**Relationship**: We provide a minimal, offline, API-compatible subset
of rebound-js's public surface:

- `SpringSystem` → produces `Spring` objects via
  `createSpringWithBouncinessAndSpeed(bounciness, speed)`
- `Spring` → `setEndValue`, `setCurrentValue`, `addListener`,
  `onSpringUpdate` semantics
- `MathUtil.mapValueInRange(value, fromLow, fromHigh, toLow, toHigh)`
- Conversion from human-friendly `(bounciness, speed)` to the underlying
  `(tension, friction)` parameters matches rebound-js's `BouncyConversion`
  (the equations are public in the archived source and documented in
  Origami's own user guide)

Why reimplement instead of vendoring the npm package: the sketchbook's
privacy contract forbids runtime network calls, but more importantly it
forbids any third-party package that could accidentally open one. A
~150-line offline port with no dependencies is the safest shape. The
math is bit-for-bit the same damped harmonic oscillator rebound-js
implements.

Upstream (read-only reference): https://github.com/facebookarchive/rebound-js

## 2. `LayerHookup.js` (transform helper)

**Derived from**: `~/Desktop/origami/Origami Plugin/Code Export/Suffix.js`
in [`facebookarchive/origami`](https://github.com/facebookarchive/origami),
Facebook's archived Origami Studio plugin source, MIT-licensed.

**Relationship**: The `transform(el, xlatX, xlatY, scale, rot)` helper
and the `updateLayers` walk-the-layer-map pattern are ported essentially
unmodified from `Suffix.js`. That file *is* substantive (not a template
fragment), and it encodes the exact CSS `transform` string shape Origami
Studio emits when exporting layer state to a browser.

Upstream (read-only reference): https://github.com/facebookarchive/origami
Specific source: `Origami Plugin/Code Export/Suffix.js`

## Licenses

Both upstream sources are open source. Their license notices are
reproduced in full in the header of each file in this directory. The
sketchbook itself is not distributed; this attribution is present so
that any future contributor (including future agent sessions) can see
exactly where the feel math came from and under what terms.

## Why the spec originally pointed at `SpringCallback.js` etc.

The `origami-sketchbook-v1-single-screen` proposal (design decision
D4) named `SpringCallback.js`, `TransitionFunction.js`, and
`LayerHookup.js` as the files to copy. During implementation (M0),
those files were found to be **empty Origami Code Export templates**
— e.g. `SpringCallback.js` literally contains
`var set%@Progress = function(progress) {%@};` with `%@` token
placeholders. The real math lives upstream in `rebound-js`. The
spec's intent was right (Facebook's empirically-tuned spring physics,
not a fresh reimplementation); only the file path attribution was
wrong. D4 will be amended during M5.

— copied and ported 2026-04-13
