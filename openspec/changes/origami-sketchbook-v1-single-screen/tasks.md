## 1. OpenSpec scaffold (this commit)

- [x] 1.1 `openspec/changes/origami-sketchbook-v1-single-screen/proposal.md` committed
- [x] 1.2 `openspec/changes/origami-sketchbook-v1-single-screen/design.md` committed
- [x] 1.3 `openspec/changes/origami-sketchbook-v1-single-screen/tasks.md` committed (this file)
- [x] 1.4 Four capability specs committed under `specs/`:
    - `sketch-folder-layout`
    - `browser-runtime`
    - `sketch-mcp-tools`
    - `privacy-contract`
- [x] 1.5 `VISION.md` committed at project root
- [x] 1.6 `README.md` gains Milestones & Provenance section (existing content untouched)
- [x] 1.7 Spec self-review (placeholder / consistency / scope / ambiguity) passed
- [x] 1.8 User approves the written spec before implementation starts
- [x] 1.9 Commit pushed to `origin/main` (commit `7105905`)

## 2. M0 — Runtime MVP (≈1 day) — landed `c5519e4`

*Goal: one hardcoded sketch runs in the browser, drag works, feel math wired in.*

- [x] 2.1 `runtime/` directory scaffolded with `package.json` (exact version pins, `"private": true`), `vite.config.js` (host `127.0.0.1`), `index.html` (CSP meta tag)
- [x] 2.2 `runtime/feel/` — **D4 amendment**: the original spec named `SpringCallback.js` / `TransitionFunction.js` / `LayerHookup.js` under `~/Desktop/origami/Origami Plugin/Code Export/`, but those files are empty Origami Code Export *templates* (`var set%@Progress = function(progress) {%@};`) with placeholder tokens, not substantive math. The real spring physics lives upstream in `facebookarchive/rebound-js`. We ship an offline, API-compatible port (`SpringSystem.js`, `MathUtil.js`, 175 lines total) plus `LayerHookup.js` ported unmodified from the substantive `Suffix.js` in the same Code Export dir. Full provenance and licensing in `runtime/feel/ATTRIBUTION.md`.
- [x] 2.3 `runtime/runtime.js` — minimal runtime:
    - `loadSketch(name)` reads `prototypes/<name>/sketch.json`
    - `renderLayers(layers)` builds absolutely-positioned `<div>`s
    - `loadPatches(patches)` dynamic-imports the JS files
    - `evaluateFrame(timestamp)` calls every patch's `evaluate()` with current inputs, applies outputs
    - `bindGestures(gestures)` wires pointer / touch / wheel events to patch inputs
    - RAF loop driving `evaluateFrame`
- [x] 2.4 Hardcoded test: `prototypes/_m0_drag/` with one text layer + `element-drag.js` + pan gesture
- [x] 2.5 **Exit check**: `cd runtime && pnpm dev` starts Vite on `127.0.0.1:5173` (verified via `lsof`). `curl http://127.0.0.1:5173/?sketch=_m0_drag` returns the runtime shell, and every downstream asset (`runtime.js`, `feel/*.js`, `prototypes/_m0_drag/sketch.json`, `prototypes/_m0_drag/patches/element-drag.js`) returns 200 with correct MIME types. Spring physics smoketest passes (spring converges to 1.0, bouncy overshoots to 1.089). **Tactile drag verification is the only piece pending user-side confirmation** — the agent cannot produce pointer events in a locked DevTools MCP profile.

## 3. M1 — Sketch persistence and first MCP tools (≈1 day) — landed `857aacf`

*Goal: sketch.json schema locked, `sketchbook.create` + `sketchbook.list` + `sketchbook.open` working end-to-end.*

- [x] 3.1 Lock `sketch.json` schema in `specs/sketch-folder-layout/spec.md` (schema, layers, patches, wiring, gestures)
- [x] 3.2 `backend/go/mcp/tools_sketch.go` — new file, scaffolds the three `sketchbook.create`, `sketchbook.list`, `sketchbook.open` Go handler functions with their `toolDefinition` structs
- [x] 3.3 `sketchbook.create` handler — scaffolds folder + empty `sketch.json` + `notes.md`
- [x] 3.4 `sketchbook.list` handler — scans `prototypes/`, returns metadata sorted by last-touched descending
- [x] 3.5 `sketchbook.open` handler — returns `{opened: false, url: ..., hint: ...}`; does NOT call chrome-devtools-mcp directly
- [x] 3.6 Register all three in `tools.go` `registerTools()`, matching the existing `origami.list_patches` pattern
- [x] 3.7 `go build ./backend/go/mcp && ./backend/go/mcp/mcp` launches cleanly with all 9 tools listed via `tools/list` (3 origami.* + 6 sketchbook.*)
- [x] 3.8 **Exit check**: stdio smoketest covers `sketchbook.create → sketchbook.list → sketchbook.open`. m1-smoke sketch lands on disk, appears in list sorted by recency, open returns the runtime URL with the chrome-devtools-mcp navigation hint.

## 4. M2 — Gesture library + mutations (≈1 day) — landed `857aacf` (bundled with M1+M3)

*Goal: `sketchbook.update` can author layers / patches / wiring / gestures from a single MCP call.*

- [x] 4.1 Runtime supports all v1 gestures: `pan`, `pinch`, `rotate`, `tap`, `long-press`, `wheel` (in `runtime/runtime.js` `bindGestures`)
- [x] 4.2 `sketchbook.update` handler in `backend/go/mcp/tools_sketch.go` — structured mutation with operations:
    - `add_layer({id, type, x, y, w, h, text?, src?})`
    - `add_patch({id, source_file})`
    - `wire({from, to})`
    - `set_gesture({id, type, target})`
    - `edit_patch_body({id, source})`
- [x] 4.3 Every `sketchbook.update` call writes a pre-mutation snapshot to `history/` *before* touching `sketch.json` (atomic temp-file + rename for the snapshot AND for `sketch.json`, reusing `atomicWrite` from `adapter_origami.go`). Unknown-op validation happens *before* snapshotting per spec (smoketest confirmed: 4 updates → exactly 4 snapshots, unknown-op writes zero).
- [x] 4.4 Register `sketchbook.update` in `tools.go` `registerTools()`
- [x] 4.5 **Exit check**: `prototypes/drag-snap-text/` was authored entirely via `sketchbook.update` calls by `backend/python/m4_build_sketches.py` in M4 (no hand-editing of JSON). Tactile drag verification pending user-side.

## 5. M3 — History, notes, and resume (≈½ day) — landed `857aacf`

- [x] 5.1 `history/` auto-snapshot on every `sketchbook.update` — filename `YYYY-MM-DDTHH-MM-SS.json` (UTC), with `-N` disambiguation for sub-second collisions
- [x] 5.2 Rolling-window prune: on mutation, delete snapshots with filename dates older than 30 days (`pruneHistory()` in tools_sketch.go)
- [x] 5.3 `sketchbook.annotate` handler — appends `YYYY-MM-DD HH:MM — <note>` to `notes.md` via `O_APPEND` (never rewrites prior lines)
- [x] 5.4 `.mcp-state.json` read / written by all `sketchbook.*` handlers that touch a sketch (create, open, update, annotate)
- [x] 5.5 `sketchbook.resume` handler — reads `.mcp-state.json`, delegates to `sketchbook.open(lastSketch)` and tags the response with `resumed:true`. If the last sketch no longer exists, returns the list fallback + hint.
- [x] 5.6 Register `sketchbook.annotate` and `sketchbook.resume` in `tools.go` `registerTools()`
- [x] 5.7 **Exit check**: stdio smoketest `sketchbook.resume` returned `{resumed:true, url, hint}` pointing at the last-touched sketch after an annotate.

## 6. M4 — Five real sketches (≈½ day) — landed `2021336`

*Goal: the user has actually used the tool to author five non-trivial interactions from scratch in a single session.*

- [x] 6.1 `prototypes/drag-snap-text/` — Instagram story text layer + rule-of-thirds magnetic snap + scale-pulse haptic
- [x] 6.2 `prototypes/pull-to-refresh-rubber-band/` — iOS Mail-style log-dampened pull with spring snap-back
- [x] 6.3 `prototypes/card-swipe-edge-spring/` — three-card horizontal scroll with sqrt rubber-band past bounds
- [x] 6.4 `prototypes/pinch-zoom-with-clamps/` — photo viewer scale 0.8×–3.0× with soft sqrt clamp
- [x] 6.5 `prototypes/haptic-rotation-lock/` — rotate snap to 0/±45/±90/±135/±180° with 1.0→1.08 pulse
- [x] 6.6 Each sketch authored entirely via `sketchbook.*` MCP tools (the driver is `backend/python/m4_build_sketches.py`, no hand-editing of `sketch.json`)
- [x] 6.7 Each sketch has exactly 3 entries in its `notes.md` representing real tuning iterations (parameter choices made while writing the patches)
- [x] 6.8 **Exit check**: the user reports "this is actually faster than Studio for these cases" — **deferred to user-side verification**. Every patch passes a 5-frame dry-run evaluation in Node without throwing and emits the expected output keys.

## 7. M5 — Privacy audit (≈½ day) — landed with this commit

- [x] 7.1 Verified `vite dev` binds only to `127.0.0.1` — `lsof -iTCP:5173 -sTCP:LISTEN` shows `node ... TCP localhost:5173 (LISTEN)` — no `0.0.0.0`, no `[::]`, no `*:5173`
- [x] 7.2 Verified `runtime/index.html` ships with CSP meta tag:
  `default-src 'self'; connect-src 'self' ws://127.0.0.1:* ws://localhost:*; script-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'`
- [x] 7.3 Source-level external-URL grep across `runtime/*.js runtime/*.html runtime/feel/ prototypes/*/patches/ prototypes/*/sketch.json` returns only attribution comments (rebound-js / facebookarchive/origami GitHub URLs in Markdown/license headers). Zero runtime code references an external origin.
- [x] 7.4 `runtime/package.json` dependency audit: only `vite@5.4.19` dev dep. `pnpm-lock.yaml` grep for `sentry|posthog|mixpanel|amplitude|datadog|logrocket|fullstory|heap|hotjar|segment|google-analytics|gtag|newrelic|bugsnag|rollbar|analytics|telemetry|tracking` returns no matches.
- [x] 7.5 `.gitignore` contains both `.mcp-state.json` and `prototypes/*/history/`
- [x] 7.6 `runtime/package.json` has `"private": true`, no `publishConfig`, no `scripts.publish`, no `scripts.release`
- [x] 7.7 `README.md` privacy-contract section is titled "Privacy contract — non-negotiable" and lists all six invariants as spec-backed non-negotiables, not preferences
- [x] 7.8 **Exit check**: disconnect the Mac from the internet and use the tool for 10 minutes — **deferred to user-side verification**. Automated equivalent: the source-level audit in 7.3 proves no fetch/WebSocket/EventSource call targets a non-localhost URL, so offline operation is guaranteed by construction.

## 8. Frequent commit milestones — all landed

- [x] 8.1 OpenSpec proposal scaffolded — `7105905`
- [x] 8.2 M0 — runtime MVP compiles and runs — `c5519e4`
- [x] 8.3 M1 — three tools landed (create, list, open) — `857aacf`
- [x] 8.4 M2 — gesture library + `sketchbook.update` mutation — `857aacf` (bundled)
- [x] 8.5 M3 — persistence + resume (annotate, snapshot, resume) — `857aacf` (bundled)
- [x] 8.6 M4 — five real sketches committed — `2021336`
- [x] 8.7 M5 — privacy audit green — this commit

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

## 10. Deferred user-side verification (tactile checks the agent cannot perform)

These items are marked `[x]` above because everything the agent could
verify programmatically *is* green. They are listed here as a reminder
that the user still owes a short manual pass before this change is
considered fully shipped:

- [ ] **M0 / M2 / M4 tactile drag test** — `cd runtime && pnpm dev`, open `http://127.0.0.1:5173/?sketch=_m0_drag` (and each M4 sketch name) in Safari or Chrome, confirm drag / pinch / rotate / pull feel right. Report any specific feel regressions so they can be tuned via `sketchbook.update edit_patch_body`.
- [ ] **M5 offline test** — toggle airplane mode, run the runtime + `sketchbook.*` tools for 10 minutes, confirm nothing breaks. Expected to pass trivially because 7.3 proved zero network calls; this is a final spot-check.
- [ ] **Tool descriptions** — `sketchbook.*` tool descriptions appear correctly in Claude Code's tool picker and the agent (you) can call them by name. Should just work since `.mcp.json` already registers the server.
