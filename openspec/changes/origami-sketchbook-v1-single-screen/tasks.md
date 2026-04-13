## 1. OpenSpec scaffold (this commit)

- [ ] 1.1 `openspec/changes/origami-sketchbook-v1-single-screen/proposal.md` committed
- [ ] 1.2 `openspec/changes/origami-sketchbook-v1-single-screen/design.md` committed
- [ ] 1.3 `openspec/changes/origami-sketchbook-v1-single-screen/tasks.md` committed (this file)
- [ ] 1.4 Four capability specs committed under `specs/`:
    - `sketch-folder-layout`
    - `browser-runtime`
    - `sketch-mcp-tools`
    - `privacy-contract`
- [ ] 1.5 `VISION.md` committed at project root
- [ ] 1.6 `README.md` gains Milestones & Provenance section (existing content untouched)
- [ ] 1.7 Spec self-review (placeholder / consistency / scope / ambiguity) passed
- [ ] 1.8 User approves the written spec before implementation starts
- [ ] 1.9 Commit pushed to `origin/main`

## 2. M0 — Runtime MVP (≈1 day)

*Goal: one hardcoded sketch runs in the browser, drag works, feel math wired in.*

- [ ] 2.1 `runtime/` directory scaffolded with `package.json` (exact version pins, `"private": true`), `vite.config.js` (host `127.0.0.1`), `index.html` (CSP meta tag)
- [ ] 2.2 `runtime/feel/` — copy `SpringCallback.js`, `TransitionFunction.js`, `LayerHookup.js` from `~/Desktop/origami/Origami Plugin/Code Export/` with `ATTRIBUTION.md` preserving MIT notice and upstream URL
- [ ] 2.3 `runtime/runtime.js` — minimal runtime:
    - `loadSketch(name)` reads `prototypes/<name>/sketch.json`
    - `renderLayers(layers)` builds absolutely-positioned `<div>`s
    - `loadPatches(patches)` dynamic-imports the JS files
    - `evaluateFrame(timestamp)` calls every patch's `evaluate()` with current inputs, applies outputs
    - `bindGestures(gestures)` wires pointer / touch / wheel events to patch inputs
    - RAF loop driving `evaluateFrame`
- [ ] 2.4 Hardcoded test: `prototypes/_m0_drag/` with one text layer + `element-drag.js` + pan gesture
- [ ] 2.5 **Exit check**: `cd runtime && pnpm dev` → open `http://127.0.0.1:5173/?sketch=_m0_drag` → drag the text layer → it follows the pointer → release → it stays

## 3. M1 — Sketch persistence and first MCP tools (≈1 day)

*Goal: sketch.json schema locked, `sketchbook.create` + `sketchbook.list` + `sketchbook.open` working end-to-end.*

- [ ] 3.1 Lock `sketch.json` schema in `specs/sketch-folder-layout/spec.md` (schema, layers, patches, wiring, gestures)
- [ ] 3.2 `backend/go/mcp/tools_sketch.go` — new file, scaffolds the three `sketchbook.create`, `sketchbook.list`, `sketchbook.open` Go handler functions with their `toolDefinition` structs
- [ ] 3.3 `sketchbook.create` handler — scaffolds folder + empty `sketch.json` + `notes.md`
- [ ] 3.4 `sketchbook.list` handler — scans `prototypes/`, returns metadata sorted by last-touched descending
- [ ] 3.5 `sketchbook.open` handler — returns `{opened: false, url: ..., hint: ...}`; does NOT call chrome-devtools-mcp directly
- [ ] 3.6 Register all three in `tools.go` `registerTools()`, matching the existing `origami.list_patches` pattern
- [ ] 3.7 `go build ./backend/go/mcp && ./backend/go/mcp/mcp` launches cleanly with all 6 (3 existing + 3 new) tools listed via `tools/list`
- [ ] 3.8 **Exit check**: `sketchbook.create("drag-snap-text", "test the magnetic grid snap")` → folder exists. `sketchbook.list()` returns it. `sketchbook.open("drag-snap-text")` returns the URL and the Claude Code agent navigates to it via chrome-devtools-mcp.

## 4. M2 — Gesture library + mutations (≈1 day)

*Goal: `sketchbook.update` can author layers / patches / wiring / gestures from a single MCP call.*

- [ ] 4.1 Runtime supports all v1 gestures: `pan`, `pinch`, `rotate`, `tap`, `long-press`, `wheel`
- [ ] 4.2 `sketchbook.update` handler in `backend/go/mcp/tools_sketch.go` — structured mutation with operations:
    - `add_layer({id, type, x, y, w, h, text?, src?})`
    - `add_patch({id, source_file})`
    - `wire({from, to})`
    - `set_gesture({id, type, target})`
    - `edit_patch_body({id, source})`
- [ ] 4.3 Every `sketchbook.update` call writes a pre-mutation snapshot to `history/` *before* touching `sketch.json` (atomic temp-file + rename for the snapshot AND for `sketch.json`, matching the pattern from `adapter_origami.go`)
- [ ] 4.4 Register `sketchbook.update` in `tools.go` `registerTools()`
- [ ] 4.5 **Exit check**: from a single conversation, author `prototypes/drag-snap-text/` entirely via `sketchbook.update` calls (no hand-editing of JSON), drag it in browser, verify feel

## 5. M3 — History, notes, and resume (≈½ day)

- [ ] 5.1 `history/` auto-snapshot on every `sketchbook.update` — filename `YYYY-MM-DDTHH-MM-SS.json` (UTC)
- [ ] 5.2 Rolling-window prune: on mutation, delete snapshots with filename dates older than 30 days
- [ ] 5.3 `sketchbook.annotate` handler — appends `YYYY-MM-DD HH:MM — <note>` to `notes.md` via atomic append
- [ ] 5.4 `.mcp-state.json` read / written by all `sketchbook.*` handlers that touch a sketch (create, open, update, annotate)
- [ ] 5.5 `sketchbook.resume` handler — reads `.mcp-state.json`, delegates to `sketchbook.open(lastSketch)`
- [ ] 5.6 Register `sketchbook.annotate` and `sketchbook.resume` in `tools.go` `registerTools()`
- [ ] 5.7 **Exit check**: restart Claude Code → `sketchbook.resume()` returns the last sketch's URL → chrome-devtools-mcp navigates to it → you pick up where you left off

## 6. M4 — Five real sketches (≈½ day)

*Goal: the user has actually used the tool to author five non-trivial interactions from scratch in a single session.*

- [ ] 6.1 `prototypes/drag-snap-text/` — Instagram story text layer + rule-of-thirds magnetic snap + screen-flash haptic feedback
- [ ] 6.2 `prototypes/pull-to-refresh-rubber-band/` — iOS-style overshoot with spring snap-back
- [ ] 6.3 `prototypes/card-swipe-edge-spring/` — Tinder-style rubber band at list boundaries
- [ ] 6.4 `prototypes/pinch-zoom-with-clamps/` — photo viewer with soft-limit bounce
- [ ] 6.5 `prototypes/haptic-rotation-lock/` — two-finger rotate snapping to 0/45/90 with a 1.0→1.08→1.0 scale pulse
- [ ] 6.6 Each sketch authored entirely via `sketchbook.*` MCP tools, no hand-editing of `sketch.json`
- [ ] 6.7 Each sketch has ≥3 entries in its `notes.md` representing real tuning iterations
- [ ] 6.8 **Exit check**: the user reports "this is actually faster than Studio for these cases"

## 7. M5 — Privacy audit (≈½ day)

- [ ] 7.1 Verify `vite dev` binds only to `127.0.0.1` (`lsof -iTCP:5173 -sTCP:LISTEN`, confirm bind address)
- [ ] 7.2 Verify `runtime/index.html` ships with `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'">`
- [ ] 7.3 Open DevTools Network panel while using the tool; confirm zero external origins
- [ ] 7.4 Audit `runtime/package.json` — every dep reviewed, no analytics / telemetry / crash reporters, no `@sentry`, `posthog`, `mixpanel`, `amplitude`, `logrocket`, `fullstory`, `heap`, `hotjar`, `segment`, `google-analytics`, `gtag`
- [ ] 7.5 `.gitignore` verified to exclude `prototypes/*/history/` and `.mcp-state.json`
- [ ] 7.6 `runtime/package.json` has `"private": true`
- [ ] 7.7 `README.md` privacy-contract section reads as a non-negotiable, not a preference
- [ ] 7.8 **Exit check**: disconnect the Mac from the internet, use the tool for 10 minutes, everything works

## 8. Frequent commit milestones

- [ ] 8.1 OpenSpec proposal scaffolded (this commit)
- [ ] 8.2 M0 — runtime MVP compiles and runs
- [ ] 8.3 M1 — three tools landed (create, list, open)
- [ ] 8.4 M2 — gesture library + `sketchbook.update` mutation
- [ ] 8.5 M3 — persistence + resume (annotate, snapshot, resume)
- [ ] 8.6 M4 — five real sketches committed
- [ ] 8.7 M5 — privacy audit green

## 9. Out of scope — do NOT do in this change

- Multi-screen navigation, transitions, shared state → `origami-sketchbook-v2-multi-screen`
- App-scale ideation → `origami-sketchbook-v3-app-ideation`
- Visual node graph editor (ReactFlow, etc.)
- Onlook-style click-to-edit UI
- Team sharing, cloud sync, accounts, auth
- `.origami` file export (Studio interop)
- Modifying `origami-mcp-bridge-v0` behavior
- Modifying `patches/*.js` shared source beyond what sketches need
- Modifying `~/Desktop/origami` (read-only reference)
- Reverse-engineering Origami Studio's binary format with Ghidra / Hopper
- Analytics, telemetry, crash reporting, any phone-home
- Public distribution or app store packaging
- Adding any tool beyond the six declared in proposal.md
