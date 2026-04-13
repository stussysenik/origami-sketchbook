# Instagram Story Builder Prototype (Minimalist)

This project is a high-fidelity prototype of an Instagram Story Builder, featuring a minimalist aesthetic inspired by IA Writer. It uses a multi-language backend to power advanced features.

## Architecture

- **Frontend:** Origami Studio (`story_builder.origami`).
- **Backend Core (Go):** The central API hub.
- **AI Engine (Python):** Handles text refinement and suggestions.
- **Asset Service (Ruby):** Generates custom stickers and overlays.
- **Logic Module (Lua):** Performs layout and physics calculations.

## Getting Started

### 1. Start the Backend
The backend must be running for the Origami prototype to communicate with it.
```bash
./start_backend.sh
```

### 2. Open in Origami Studio
Open the `story_builder.origami` file in [Origami Studio](https://origami.design/).

## Features

- **Minimal Typography:** Uses a clean, typographic-focused design.
- **AI Text Refinement:** Send text to the Python engine to get a "minimalist" version.
- **Dynamic Stickers:** Generate custom stickers using the Ruby service.
- **Smart Layout:** Use Lua-powered logic for padding and layout calculations.

## Customization
- **Python (`backend/python/ai.py`):** Modify the `refine_text` function to change the AI style.
- **Ruby (`backend/ruby/assets.rb`):** Customize the `generate_sticker` SVG to create new assets.
- **Lua (`backend/lua/logic.lua`):** Adjust the layout algorithms.
- **Go (`backend/go/main.go`):** Add new API endpoints or orchestration logic.

---

## Milestones & Provenance

This repo is a personal prototyping harness. See [`VISION.md`](./VISION.md)
for the durable north star — pillars, phases, and non-negotiables.

### Provenance

| Change | Status | What it did | Commit |
|---|---|---|---|
| `origami-mcp-bridge-v0` | ✅ Landed 2026-04-13 | Extended `origami-mcp` to write one JS patch body at a time into Origami Studio's live canvas via temp-dir hot-reload | `7370d6e` |
| `origami-sketchbook-v1-single-screen` | 🔨 In progress | Local browser runtime + six `sketch_*` MCP tools to author whole screen prototypes (layers + patches + wiring + gestures) | — |
| `origami-sketchbook-v2-multi-screen` | 🔒 Future | Multi-screen navigation, transitions, shared state | — |
| `origami-sketchbook-v3-app-ideation` | 🔒 Future | End-to-end app-scale ideation workflow | — |

### v1 — one-screen sketchbook milestones

Each milestone has an explicit exit criterion — no milestone counts as
done without evidence. See
[`openspec/changes/origami-sketchbook-v1-single-screen/tasks.md`](./openspec/changes/origami-sketchbook-v1-single-screen/tasks.md)
for the detailed task breakdown.

- [ ] **M0 — Runtime MVP** (≈1 day) — one hardcoded sketch runs in the browser, drag works, feel math ported from `~/Desktop/origami/Origami Plugin/Code Export/`
- [ ] **M1 — Sketch persistence** (≈1 day) — `sketch.json` schema locked, `sketch_create` + `sketch_list` + `sketch_open` tools landed
- [ ] **M2 — Gestures + mutations** (≈1 day) — full v1 gesture set (pan, pinch, rotate, tap, long-press, wheel) + `sketch_update` structured mutations with auto-snapshots
- [ ] **M3 — History, notes, resume** (≈½ day) — `history/` auto-snapshots, `notes.md` annotations, `.mcp-state.json` resume state
- [ ] **M4 — Five real sketches** (≈½ day) — the user has authored 5 non-trivial interactions end-to-end via MCP tools in a single session
- [ ] **M5 — Privacy audit** (≈½ day) — localhost-only bind verified, CSP holds, dependency tree clean, `.gitignore` correct, tool works with the Mac's network disabled

### Privacy Contract — non-negotiables

This tool is **personal and private**. These invariants are load-bearing
and must not drift without an explicit future-change consent:

1. **Localhost-only** — Vite dev server binds to `127.0.0.1`, never `0.0.0.0`, never a public interface
2. **Strict CSP** — `runtime/index.html` blocks all third-party origins at the browser layer
3. **Zero telemetry** — no analytics, no crash reporting, no phone-home, no usage pings, no `@sentry`, `posthog`, `mixpanel`, `amplitude`, `logrocket`, `segment`, `gtag`, ever
4. **No public distribution** — no npm publish, no docker image, no app store build, no GitHub release tarball. `runtime/package.json` is marked `"private": true`.
5. **Gitignored session state** — `.mcp-state.json` and `prototypes/*/history/` are excluded from commits by default; opt in per sketch if sharing
6. **Closed process model** — the MCP server runs as a child process of the active Claude Code session and dies with the terminal

If any future change proposal contradicts any of the above, the change
is wrong. See `openspec/changes/origami-sketchbook-v1-single-screen/specs/privacy-contract/spec.md`
for the requirements encoded as testable scenarios.

### How the sketchbook relates to Origami Studio

The sketchbook is a **fast lane**, not a replacement. Studio still has
the proprietary runtime polish. For one-screen interaction feel, the
sketchbook is faster:

| Moment | Tool |
|---|---|
| "Does this drag-snap feel right?" — early iteration | **Sketchbook (v1)** — sub-second loop in browser |
| "The sketch feels right, verify in Studio's real evaluator" | Origami Studio + `origami-mcp-bridge-v0` |
| "Port to Swift for production" | Glyph (`~/Desktop/instagram-story-builder`) |

All three tools feed the same `patches/*.js` source of truth.
