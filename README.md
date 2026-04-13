# origami-sketchbook

A **local, private authoring platform** where an LLM agent writes
whole-screen interaction prototypes into a browser runtime you can tap
on in under 15 seconds per iteration.

See [`VISION.md`](./VISION.md) for the durable north star (pillars,
phases, non-negotiables).

## Reading this repo

Start here to find what you need:

- [`VISION.md`](./VISION.md) — durable north star: pillars, phases, non-negotiables
- [`TECHSTACK.md`](./TECHSTACK.md) — what we use and why (no framework, no cloud, no telemetry)
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — how the runtime, patches, scene graph, and parametric snap engine actually work
- [`README.md`](./README.md) — this file: orientation, running, directory layout

Currently-active prototype series: the [parametric snap engine](#parametric-snap-engine-prototypes) — `feel-snap`, `parametric-snap`, `template-snap`.

## Platform vs sketches — read this first

This repo contains two distinct kinds of thing. Keep them straight:

| Layer | What it is | Where it lives | Built by |
|---|---|---|---|
| **Platform** | The sketchbook itself — browser runtime + `sketchbook.*` MCP tools + Go server binary. General-purpose, reusable, stable. | `runtime/` + `backend/go/mcp/` | The change `origami-sketchbook-v1-single-screen` |
| **Sketches** | Specific interaction prototypes you author *using* the platform. One folder per interaction. | `prototypes/<kebab-name>/` | You, via MCP calls to the platform |
| **Studio bridge** (sibling) | The *other* tool in the same Go binary — writes one JS patch at a time into a live Origami Studio document via temp-dir hot-reload. | `backend/go/mcp/adapter_origami.go` + `origami.*` tools | The change `origami-mcp-bridge-v0` (landed) |

When you reach for a tool, it's one of:

- `origami.list_patches` / `origami.generate_patch` / `origami.write_patch` — the **Studio bridge**. Requires Origami Studio running with a `.diamond` doc open.
- `sketchbook.create` / `sketchbook.list` / `sketchbook.open` / `sketchbook.update` / `sketchbook.annotate` / `sketchbook.resume` — the **sketchbook platform**. Requires Vite dev server running on `127.0.0.1:5173`.

Both tool families live in the same `origami-mcp` binary. One process, two responsibilities, namespaced so you can never confuse them.

## Running the platform

```bash
# build the MCP server (stdio, registered in .mcp.json)
cd backend/go/mcp && go build -o mcp .

# run the browser runtime (once runtime/ lands in M0)
cd runtime && pnpm install && pnpm dev
# → http://127.0.0.1:5173/?sketch=<your-sketch-name>
```

The MCP server is invoked automatically by Claude Code via the
registration in `.mcp.json`. You don't start it manually.

## Phases & milestones

| Phase | Scope | Change proposal | Status |
|---|---|---|---|
| **v1** | **One screen** — one interaction's worth of layers + patches + wiring + gestures | `origami-sketchbook-v1-single-screen` | **In progress** |
| **v2** | Multi-screen — navigation, transitions, shared state | `origami-sketchbook-v2-multi-screen` | Future |
| **v3** | Any app idea — end-to-end app-scale ideation | `origami-sketchbook-v3-app-ideation` | Future |

### v1 milestones

Each milestone has an explicit exit criterion. No milestone counts as
done without evidence. Full breakdown in
[`openspec/changes/origami-sketchbook-v1-single-screen/tasks.md`](./openspec/changes/origami-sketchbook-v1-single-screen/tasks.md).

- [ ] **M0 — Runtime MVP** — `runtime/` scaffolded, feel math ported, one hardcoded `_m0_drag` sketch runs in the browser, pointer drag works end-to-end
- [ ] **M1 — First three MCP tools** — `sketchbook.create` / `.list` / `.open` landed in Go, registered in `tools.go`
- [ ] **M2 — Gestures + mutations** — runtime supports the full v1 gesture set (pan, pinch, rotate, tap, long-press, wheel); `sketchbook.update` applies structured mutations with pre-mutation history snapshots
- [ ] **M3 — History, annotate, resume** — `sketchbook.annotate` / `.resume`, 30-day rolling history prune, `.mcp-state.json` resume state
- [ ] **M4 — Five real sketches** — five non-trivial interactions authored end-to-end via MCP tools, with real tuning iterations in each sketch's `notes.md`
- [ ] **M5 — Privacy audit** — localhost-only bind verified, CSP holds, dependency tree clean, `.gitignore` correct, tool works fully with the Mac's network disabled

### Provenance

| Change | Status | What it did | Commit |
|---|---|---|---|
| `origami-mcp-bridge-v0` | ✅ Landed 2026-04-13 | Studio bridge — extended `origami-mcp` to write JS patches into Origami Studio's live canvas via temp-dir hot-reload | `7370d6e` |
| `origami-sketchbook-v1-single-screen` | 🔨 In progress | Sketchbook platform — browser runtime + six `sketchbook.*` MCP tools | — |

## Parametric snap engine prototypes

Currently-shipping prototype series: a parametric, DI-driven layer snap
engine for Instagram Story design. See
[`ARCHITECTURE.md §the parametric snap engine`](./ARCHITECTURE.md#the-parametric-snap-engine)
for the full design.

- **`prototypes/feel-snap/`** (P1) — hardcoded 9:16 + golden ratio, two draggable text layers. Goal: nail the *feel* of composite-boundary snap.
- **`prototypes/parametric-snap/`** (P2) — same engine + foundation switcher (Golden / Thirds / Halves) via tap-button layers. Goal: prove the DI surface switches live.
- **`prototypes/template-snap/`** (P3) — curated Story composition with brand mark, title, subtitle, CTA — all pre-placed on golden compositional anchors. Goal: feel "tweaking a good layout."

Shared engine at `prototypes/_parametric-engine/engine-core.mjs` — one
source of truth for all three shells. Kami-format canonical source
(Swift port target) at top-level
`patches/foundation-{golden,thirds,halves}.js`, `patches/bbox-targets.js`,
`patches/snap-resolver.js`, `patches/rotation-cardinal.js`.

Drive them in the browser:

```bash
cd runtime && pnpm dev
# http://127.0.0.1:5173/?sketch=feel-snap
# http://127.0.0.1:5173/?sketch=parametric-snap
# http://127.0.0.1:5173/?sketch=template-snap
```

Design spec lives in the downstream Swift target:
[`glyph/docs/superpowers/specs/2026-04-13-glyph-parametric-snap-design.md`](https://github.com/stussysenik/glyph/blob/main/docs/superpowers/specs/2026-04-13-glyph-parametric-snap-design.md).

## Privacy contract — non-negotiable

This tool is **personal and private**. These invariants are
load-bearing and must not drift without an explicit future-change
consent:

1. **Localhost-only** — Vite dev server binds to `127.0.0.1`, never `0.0.0.0`, never a public interface
2. **Strict CSP** — `runtime/index.html` blocks all third-party origins at the browser layer
3. **Zero telemetry** — no analytics, no crash reporting, no phone-home, no usage pings, no `@sentry`, `posthog`, `mixpanel`, `amplitude`, `logrocket`, `segment`, `gtag`, ever
4. **No public distribution** — no `npm publish`, no docker image, no app store build, no GitHub release tarball; `runtime/package.json` is marked `"private": true`
5. **Gitignored session state** — `.mcp-state.json` and `prototypes/*/history/` are excluded from commits by default; opt in per sketch if you want to share one
6. **Closed process model** — the MCP server runs as a child process of the active Claude Code session and dies with the terminal

If any future change proposal contradicts any of the above, the change
is wrong. See
[`openspec/changes/origami-sketchbook-v1-single-screen/specs/privacy-contract/spec.md`](./openspec/changes/origami-sketchbook-v1-single-screen/specs/privacy-contract/spec.md)
for the requirements encoded as testable scenarios.

## Directory layout

```
origami-sketchbook/
├── backend/
│   ├── go/
│   │   └── mcp/              ← origami-mcp server (ONE binary, two toolsets)
│   │       ├── main.go
│   │       ├── tools.go         (origami.* — Studio bridge)
│   │       ├── tools_sketch.go  (sketchbook.* — platform, added in M1)
│   │       ├── adapter_origami.go
│   │       └── ...
│   └── python/               ← NIM worker for origami.generate_patch
│       ├── nim_worker.py
│       ├── mcp_smoketest.py
│       └── verify_nim.py
├── runtime/                  ← browser runtime (Vite + plain JS, added in M0)
│   ├── index.html
│   ├── runtime.js
│   ├── feel/                 ← unmodified copies from facebookarchive/origami
│   ├── vite.config.js
│   └── package.json
├── prototypes/               ← sketches live here, one folder each
│   ├── _parametric-engine/   ← SHARED engine-core.mjs (imported by the
│   │                            three parametric snap prototypes)
│   ├── feel-snap/            ← P1 parametric snap prototype (feel lane)
│   ├── parametric-snap/      ← P2 (foundation switcher DI lane)
│   ├── template-snap/        ← P3 (curated Story template lane)
│   └── <other-sketches>/
│       ├── sketch.json
│       ├── patches/*.mjs     ← runtime-format ES modules
│       ├── notes.md
│       └── history/          ← gitignored
├── patches/                  ← Kami-format canonical JS patch source
│   │                            (1:1 Swift port target, NOT runtime-loaded)
│   ├── foundation-golden.js
│   ├── foundation-thirds.js
│   ├── foundation-halves.js
│   ├── bbox-targets.js
│   ├── snap-resolver.js
│   ├── rotation-cardinal.js
│   └── … (older patches)
├── openspec/                 ← specs and change history
├── archive/                  ← legacy Instagram Story Builder demo files
├── VISION.md                 ← durable north star
├── TECHSTACK.md              ← what we use and why
├── ARCHITECTURE.md           ← how the runtime + patches + snap engine work
├── README.md                 ← this file
├── .mcp.json                 ← Claude Code MCP registration
└── .env.local
```

## Not in scope

See [`openspec/changes/origami-sketchbook-v1-single-screen/proposal.md`](./openspec/changes/origami-sketchbook-v1-single-screen/proposal.md)
for the full "Explicitly NOT in scope" list. Highlights:

- ❌ Multi-screen navigation → v2, future change
- ❌ Visual node graph editor (ReactFlow etc.) — MCP handles wiring, you read JSON
- ❌ Cloud sync, accounts, auth, team sharing — phase 2+ only, never public
- ❌ `.origami` file export — earn it if a specific sketch needs Studio
- ❌ Analytics, telemetry, crash reporting, any phone-home — ever
- ❌ Rewriting `origami-mcp-bridge-v0` — it's a sibling, unchanged
