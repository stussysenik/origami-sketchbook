# Tech Stack

Every tool in this repo is chosen to keep the **privacy contract** intact
and the **iteration loop** fast. Nothing cloud. Nothing that phones home.
Nothing stateful outside the repo.

For the guarantees themselves, see [`VISION.md`](./VISION.md). This file
explains *what* we use and *why*. For *how* things fit together, see
[`ARCHITECTURE.md`](./ARCHITECTURE.md).

## Table of contents

- [Runtime (browser-side)](#runtime-browser-side)
- [MCP server (Go + Python)](#mcp-server-go--python)
- [Sketch authoring — the two patch formats](#sketch-authoring--the-two-patch-formats)
- [Design-engineering tooling](#design-engineering-tooling)
- [Swift / iOS target (Glyph)](#swift--ios-target-glyph)
- [What we deliberately don't use](#what-we-deliberately-dont-use)

---

## Runtime (browser-side)

| Tech | Version | Why |
|---|---|---|
| **Vite** | 5.4.19 | Dev server with HMR, ES-module resolution, fast rebuilds. Used ONLY in dev — there is no production build. |
| **Vanilla ES modules** | native | No framework. Every runtime patch is `export default { evaluate(ctx) }`. Zero abstractions between your code and the browser. |
| **`feel` runtime** | ported from `facebookarchive/origami` | Facebook Origami Studio's spring/easing math, copied verbatim into `runtime/feel/`. Unmodified, attributed, MIT-licensed. See `runtime/feel/ATTRIBUTION.md`. |
| **Raw DOM** | — | Layers are `<div>` / `<img>` elements. CSS `translate3d` is applied via `runtime/feel/LayerHookup.js`. No React, Svelte, Vue, Solid. |

### Why no UI framework

The whole point of the dataflow patch model is that you mutate patch
`outputs` and the runtime does the smallest possible DOM write. Adding a
framework's reconciliation model on top doubles the work and hides the
thing you're actually trying to feel.

### Localhost-only binding

`runtime/vite.config.js` binds to `127.0.0.1` — never `0.0.0.0`, never a
public interface. This is non-negotiable (see [`VISION.md`](./VISION.md)).

## MCP server (Go + Python)

| Tech | Version | Why |
|---|---|---|
| **Go** | 1.22+ | Single static binary, fast startup (ms), no runtime dependencies. The MCP server is a child process of Claude Code and dies with the terminal. |
| **MCP protocol** | stdio transport | No network ports, no HTTP, no sockets visible outside the process tree. Claude Code launches `origami-mcp` via stdio. |
| **Python** | 3.10+ *(optional)* | NIM worker for `origami.generate_patch` — wraps a local NVIDIA NIM endpoint for patch codegen. Only used by the Studio bridge, not the sketchbook. |

The binary exposes two tool families:

1. **`origami.*`** — the **Studio bridge**. Writes JS patches into a live
   Origami Studio document via temp-dir hot-reload.
2. **`sketchbook.*`** — the **sketchbook platform**. Authors whole-screen
   prototypes as folders in `prototypes/`.

Same binary, two responsibilities, namespaced so you can't confuse them.

## Sketch authoring — the two patch formats

This repo has **two** patch formats for the same underlying math. Both
are valid source of truth for their intended consumer.

| Format | Where | File shape | Consumed by |
|---|---|---|---|
| **Kami format** | `patches/*.js` (top-level) | bare `function(inputs) { ... return outputs; }` | Origami Studio + Kami (Cmd+J); 1:1 Swift/Flutter port target |
| **Runtime format** | `prototypes/<name>/patches/*.mjs` | ES module: `export default { evaluate({inputs, outputs, state, layers, viewport, dt, now, feel}) }` | The browser runtime via dynamic `import()` |

They are NOT duplicates. Top-level Kami patches are the **canonical port
source** where Swift-target math gets authored. Runtime `.mjs` files are
the ES-module versions the browser actually executes. For shared engine
code (like the parametric snap engine), we put pure logic in
`prototypes/_<namespace>/` as an importable ES module and have
per-prototype wrapper files call into it via relative imports.

### Coordinate system

Every position, size, and snap radius is **normalized [0..1] over the
viewport**. The runtime's `denormalize()` step multiplies by
`window.innerWidth / innerHeight` before applying `translate3d`. A patch
that wants to move a layer 10% right outputs `0.1`, not pixels.

See [`ARCHITECTURE.md §coordinate system in detail`](./ARCHITECTURE.md#coordinate-system-in-detail)
for the full story.

### Gesture model

Six gesture types — `pan`, `pinch`, `wheel`, `tap`, `long-press`,
`rotate` — each with a state object updated every frame, wired into
patch inputs via `sketch.json`'s `wiring` array.

See [`ARCHITECTURE.md §gestures`](./ARCHITECTURE.md#gestures--how-input-reaches-patches)
for each gesture's output shape.

## Design-engineering tooling

| Tool | Purpose |
|---|---|
| **Chrome DevTools MCP** | Runtime verification — navigates the sketchbook, takes screenshots, captures console messages. The parent Claude Code session uses this to test prototypes end-to-end without the user lifting a finger. |
| **Origami Studio + Kami** | The *other* lane. Studio is Facebook's closed-source patch editor; Kami (Cmd+J) is its agent-driven patch-writing UI. The sketchbook is a faster sibling — both lanes write to `patches/*.js`, both port to Swift. |
| **OpenSpec** | Spec-driven change management under `openspec/`. Significant changes start as proposals with tasks and exit criteria. |
| **superpowers skills** | Brainstorming, writing-plans, TDD, code-review — invoked from Claude Code sessions to structure work. |

## Swift / iOS target (Glyph)

The downstream production target is
[`glyph`](https://github.com/stussysenik/glyph) — an iOS-native Swift
app. Every Kami-format patch at `patches/*.js` ports 1:1 to a Swift
static function in `glyph/ios-native/Glyph/Sources/Engine/`. The port is
mechanical: the patch's `function(inputs)` becomes a
`static func foo(...) -> ...` with the same math.

The sketchbook is NOT the production runtime. It's the **fast lane for
iterating on feel** before you spend engineering time on Swift.

## What we deliberately don't use

- ❌ **No cloud providers** — no Vercel, AWS, Firebase, Supabase, Cloudflare Workers
- ❌ **No UI framework** — no React, Svelte, Vue, Solid, Preact
- ❌ **No CSS framework** — no Tailwind, Bootstrap, Panda; plain CSS-in-JSON in layer `style`
- ❌ **No state library** — state lives in patches' `state` object, the runtime layer dict, and `sketch.json`. No Redux / Zustand / Jotai / Valtio.
- ❌ **No analytics or telemetry** — none, zero, never (see [`VISION.md`](./VISION.md))
- ❌ **No CDN fonts** — system stack only (`system-ui`, `-apple-system`, …)
- ❌ **No public distribution** — no `npm publish`, no docker image, no app store builds, no release tarballs

If a future proposal adds any of the above, it violates the privacy
contract and is wrong by construction.

---

*Last updated: 2026-04-13 — added during the parametric-snap engine
prototype series.*
