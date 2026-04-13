## Why

The `origami-mcp-bridge-v0` change (landed 2026-04-13, commit `7370d6e`)
proved an agent can write one JavaScript patch at a time into Origami
Studio's live canvas via the hot-reload temp-dir property. That is
useful for polishing one patch body, but it leaves the rest of the
staff interaction designer's workflow untouched:

- **No whole-screen authoring**: the bridge edits exactly one patch
  file per call. It has no notion of a layer tree, no notion of
  wiring, no notion of gestures.
- **Origami Studio as hard dependency**: every tool call only works
  if Studio is open with a real `.diamond` document loaded.
- **No persistence beyond Studio's own document**: the bridge has no
  project-oriented "resume where I left off yesterday" surface.
- **No fast loop**: even with the bridge, every iteration round-trips
  through Studio's GUI, its evaluator, and its binary document format.

We discovered during the previous change that **the most valuable 15
seconds of an interaction designer's day is the "does this *feel*
right" loop** — drag, snap, spring, gesture. Everything Origami Studio
does well, but with none of Studio's GUI ceremony. And we already have
every piece on disk to run that loop in a local browser:

- `patches/*.js` — normalized-coordinate, well-commented patch bodies
  (source of truth, shared with the Studio bridge)
- `~/Desktop/origami/Origami Plugin/Code Export/*.js` — SpringCallback,
  TransitionFunction, LayerHookup: the exact feel math Facebook shipped
  in its Quartz Composer era, already in JavaScript, already MIT,
  frozen since October 2016 (no drift risk)
- The existing Go MCP server at `backend/go/mcp/` (landed in
  `origami-mcp-bridge-v0`, commit `7370d6e`) that already speaks
  JSON-RPC and already owns `patches/*.js` write semantics from the
  prior change

The unknown is not technical feasibility. The unknown is whether we can
build a tool that makes *one screen's* interactions feelable in under 15
seconds per iteration, without sacrificing the privacy contract the
user cares about (local-only, no cloud, no telemetry, no distribution).
This change proves we can.

**The framing that makes this a bounded change** (locked in during
user conversation 2026-04-13):

1. **One screen is the unit** — not one interaction, not whole apps.
   A screen's worth of layers + patches + wiring + gestures.
2. **Personal + private, locked-in non-goals** — never public, never
   cloud, never distributed. The same rules that govern
   `origami-mcp-bridge-v0` apply harder here because this is the user's
   primary workflow.
3. **v1 denotes "one screen" explicitly** — v2 (multi-screen) and v3
   (any-app-idea) are tracked as future changes, *not* scope creep
   inside this one.

## What Changes

### Additions

- **New directory `runtime/`** — the shared browser runtime all sketches
  load into:
    - `runtime/index.html` — minimal shell with CSP meta tag, loads
      `runtime.js`, sketch id from URL param
    - `runtime/runtime.js` — patch evaluator, layer-tree renderer,
      gesture→input binder, requestAnimationFrame loop
    - `runtime/feel/` — unmodified copies of `SpringCallback.js`,
      `TransitionFunction.js`, `LayerHookup.js` from
      `~/Desktop/origami/Origami Plugin/Code Export/` plus an
      `ATTRIBUTION.md` preserving the MIT notice and upstream link
    - `runtime/vite.config.js` — `server.host: '127.0.0.1'`, HMR enabled
    - `runtime/package.json` — exact pinned versions, `"private": true`
- **New directory `prototypes/`** — one folder per sketch:
    - `prototypes/<sketch-name>/sketch.json` — schema defined in
      `specs/sketch-folder-layout`
    - `prototypes/<sketch-name>/patches/*.js` — the JS patch bodies
      for this sketch
    - `prototypes/<sketch-name>/notes.md` — designer-intent + tuning
      log, auto-appended by `sketchbook.annotate`
    - `prototypes/<sketch-name>/history/` — auto-snapshots per MCP
      update, 30-day rolling window
- **Six new MCP tools** added to the existing Go `origami-mcp`
  server — registered in `backend/go/mcp/tools_sketch.go` alongside
  the existing `tools.go`, so there is one server, one process, one
  binary:
    - `sketchbook.create(name, goal)` — scaffolds folder + empty
      `sketch.json` + `notes.md`
    - `sketchbook.list()` — returns all sketches with name, goal,
      last-touched, patch count
    - `sketchbook.open(name)` — returns the runtime URL and a hint that
      the calling agent should navigate via `chrome-devtools-mcp.navigate_page`
      if it is registered in the session
    - `sketchbook.update(name, operation, payload)` — structured
      mutations: `add_layer`, `add_patch`, `wire`, `set_gesture`,
      `edit_patch_body`. Auto-snapshots before every mutation.
    - `sketchbook.annotate(name, note)` — timestamped append to `notes.md`
    - `sketchbook.resume()` — reads `.mcp-state.json`, delegates to
      `sketchbook.open` on the last sketch touched
- **New `.mcp-state.json`** at project root — session-local marker,
  `{ lastSketch, lastSessionAt, nextTODO? }`. Gitignored.
- **New `VISION.md`** at project root — durable north-star document
  (power/precision/control pillars, three-phase progression,
  non-negotiables)
- **`README.md` gains a Milestones & Provenance section** — M0–M5
  checkboxes, phase roadmap, pointer to VISION.md, privacy contract
  summary

### Modifications

- **`.gitignore`** — gain `prototypes/*/history/` (private by default,
  opt in per sketch) and `.mcp-state.json` (session-local)
- **Existing `origami-mcp` server** — register the six new tools
  alongside the existing `list_patches` / `generate_patch` /
  `write_patch`. Existing tools stay unchanged.
- **`README.md`** — new section only; existing content untouched

### Explicitly NOT in scope for v1

- ❌ Multi-screen navigation, transitions, shared state across screens
  → `origami-sketchbook-v2-multi-screen`, future change
- ❌ App-scale ideation / whole-product workflow →
  `origami-sketchbook-v3-app-ideation`, future change
- ❌ Visual node graph editor (ReactFlow, etc.) — MCP handles wiring,
  user reads JSON
- ❌ Onlook-style click-to-edit — user explicitly scoped out
- ❌ Cloud sync, accounts, auth, team sharing — phase 2 only; even
  then not a public product
- ❌ `.origami` file export — earn it when a specific sketch
  demonstrably needs Studio integration
- ❌ Rewriting or replacing `origami-mcp-bridge-v0` — the Studio
  bridge stays as-is, it is a sibling
- ❌ Analytics, telemetry, crash reporting, any phone-home
- ❌ Reverse-engineering Origami Studio's binary format with
  Ghidra/Hopper (separate future track if ever)

## Capabilities

### New Capabilities

- **`sketch-folder-layout`**: A text-first, git-trackable project
  format where each sketch is one folder containing `sketch.json`
  (layers + patches + wiring + gestures), `patches/*.js`, `notes.md`,
  and `history/` auto-snapshots. Sketches are self-contained,
  backup-able via `tar`, and portable across machines.

- **`browser-runtime`**: A Vite-hosted, localhost-only browser runtime
  (`runtime/index.html` + `runtime/runtime.js`) that loads any sketch
  by URL param, evaluates its patches every animation frame, applies
  patch outputs to a live DOM layer tree, and binds pointer/touch/wheel
  events to patch inputs. Uses the feel math ported unmodified from
  the archived `facebookarchive/origami` Code Export directory.

- **`sketch-mcp-tools`**: Six MCP tools (`sketchbook.create`,
  `sketchbook.list`, `sketchbook.open`, `sketchbook.update`, `sketchbook.annotate`,
  `sketchbook.resume`) that author, mutate, and observe sketches as
  first-class projects. Every `sketchbook.update` mutation auto-snapshots.
  All six live in the existing Go `origami-mcp` server
  (`backend/go/mcp/tools_sketch.go`) — no second process, no new
  language in the stack.

- **`privacy-contract`**: A load-bearing set of privacy invariants
  enforced by configuration (`127.0.0.1` bind, strict CSP, no
  outbound HTTP, no analytics, `.gitignore` defaults, `"private":
  true` in package.json) and documented in `README.md` and
  `VISION.md` so they cannot drift without explicit future-change
  consent.

### Modified Capabilities

None — this change is additive on top of `origami-mcp-bridge-v0`. The
Studio bridge capabilities stay unchanged.

## Impact

- **New files in this repo**:
    - `VISION.md`
    - `runtime/index.html`
    - `runtime/runtime.js`
    - `runtime/vite.config.js`
    - `runtime/package.json`
    - `runtime/feel/SpringCallback.js`
    - `runtime/feel/TransitionFunction.js`
    - `runtime/feel/LayerHookup.js`
    - `runtime/feel/ATTRIBUTION.md`
    - `prototypes/` (populated on first `sketchbook.create`)
    - `backend/go/mcp/tools_sketch.go` — six new Go tool handlers
      alongside the existing `tools.go`
    - `openspec/changes/origami-sketchbook-v1-single-screen/{proposal.md,design.md,tasks.md}`
    - `openspec/changes/origami-sketchbook-v1-single-screen/specs/sketch-folder-layout/spec.md`
    - `openspec/changes/origami-sketchbook-v1-single-screen/specs/browser-runtime/spec.md`
    - `openspec/changes/origami-sketchbook-v1-single-screen/specs/sketch-mcp-tools/spec.md`
    - `openspec/changes/origami-sketchbook-v1-single-screen/specs/privacy-contract/spec.md`

- **Modified files in this repo**:
    - `.gitignore` — add `prototypes/*/history/` and `.mcp-state.json`
    - `backend/go/mcp/tools.go` — `registerTools()` gains six new
      `s.tools["sketch_..."]` registrations that delegate to the
      handlers in `tools_sketch.go`
    - `README.md` — append Milestones & Provenance section; existing
      content untouched

- **Touched outside this repo**: none. `origami-mcp-bridge-v0` is
  unchanged. The archived `~/Desktop/origami` repo is read-only
  reference (we *copy* feel math out of it, we do not modify it).

- **Environment**:
    - New dependency: Vite (local-only dev server; never bundled into
      a redistributed artifact because there is no redistribution)
    - New optional env var `ORIGAMI_SKETCHBOOK_PORT` (default `5173`)
    - No new outbound network calls, no new cloud dependencies
    - Reuses the existing `backend/go/mcp/mcp` server binary; the
      six new sketch tools compile into the same binary

- **Risk**: **low–medium**.
    - Low because the tool is local, private, and has no production
      consumers.
    - Medium because the privacy contract is load-bearing — if we
      drift from "no outbound HTTP" by adding a CDN font or
      analytics package, we break the user's trust. Mitigations:
        1. CSP header in `runtime/index.html` blocks third-party
           origins at the browser layer
        2. `runtime/package.json` pins exact dependency versions and
           task M5 audits the dependency tree
        3. Privacy non-negotiables are documented in `VISION.md` and
           `README.md` so future changes have to explicitly consent
           to break them
