## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│             STAFF INTERACTION DESIGNER (Claude Code)              │
└────────────────────────────┬─────────────────────────────────────┘
                             │ MCP JSON-RPC over stdio
                             ▼
┌──────────────────────────────────────────────────────────────────┐
│      origami-mcp   (existing Go server, one binary, extended)    │
│      backend/go/mcp/{main.go,tools.go,tools_sketch.go,...}       │
│      ─────────────────                                           │
│      Existing tools (unchanged):                                 │
│        origami.list_patches                                      │
│        origami.generate_patch                                    │
│        origami.write_patch                                       │
│      NEW tools (this change):                                    │
│        sketchbook.create     sketchbook.update                           │
│        sketchbook.list       sketchbook.annotate                         │
│        sketchbook.open       sketchbook.resume                           │
└──────────────┬──────────────────────────────┬────────────────────┘
               │                              │
               │ writes files                 │ (optional) calls
               ▼                              ▼
┌──────────────────────────┐       ┌──────────────────────────────┐
│   prototypes/            │       │   Chrome DevTools MCP         │
│   ├── story-builder/     │       │   (navigate_page, console,    │
│   │   ├── sketch.json    │       │    screenshot, network log)   │
│   │   ├── patches/*.js   │       └──────────┬───────────────────┘
│   │   ├── notes.md       │                  │
│   │   └── history/       │                  │ navigate
│   └── pull-refresh/      │                  ▼
│       └── ...            │       ┌──────────────────────────────┐
└──────────────────────────┘       │   Chromium                    │
             ▲                      │   ──────                      │
             │ served               │   http://127.0.0.1:5173       │
             │                      │         /?sketch=<name>       │
┌──────────────────────────┐       │                               │
│   Vite dev server        │       │   runtime/index.html          │
│   ───────────────        │◀──────┤     ↓                         │
│   host: '127.0.0.1'      │       │   runtime/runtime.js          │
│   HMR on runtime/**      │       │     ↓ fetches                 │
│   HMR on prototypes/**   │       │   sketch.json + patches/*.js  │
│                          │       │     ↓ renders                 │
└──────────────────────────┘       │   DOM layer tree + RAF loop   │
                                    │     ↓ binds                   │
                                    │   pointer / touch / wheel     │
                                    │     ↓ drives                  │
                                    │   patch inputs → feel math    │
                                    │     ↓ writes                  │
                                    │   layer.style.transform       │
                                    └──────────────────────────────┘
```

## Key Design Decisions

### D1. Vite + plain JS, no framework

- **Vite is the smallest thing that does HMR correctly.** No framework
  taxes, no JSX compile, no SSR, no hydration. `vite dev` + one HTML
  file + one JS file is the entire runtime.
- **Plain JS for `runtime.js`** because the runtime itself is roughly
  300 lines: RAF loop, DOM layer tree renderer, patch evaluator,
  event binder. A framework would *add* complexity, not remove it.
- **No state management library needed.** Each patch call is pure;
  outputs are written directly to layer transforms. No Redux, no
  signals, no stores.
- **Rejected alternatives**:
    - Next.js — SSR + routing + App Router overhead for a
      single-page local tool
    - React — JSX compile + reconciler for 20 absolutely-positioned
      divs is absurd
    - Svelte — nice but adds a compile step HMR has to reason about
    - Solid — same objection as Svelte

### D2. Extend the existing Go origami-mcp server, do not spawn a second

- **One MCP process = one registration in `.mcp.json`**, one startup
  path, one failure mode. The existing `.mcp.json` points at the
  compiled binary `backend/go/mcp/mcp` — adding a second server
  would mean a second entry and double the surface area.
- The new `sketchbook.*` tools share the same `patches/*.js` file
  vocabulary as the existing `list_patches` / `write_patch`. Keeping
  them in one server means a sketch can trivially graduate its
  patches into a Studio session via the existing `write_patch` path.
- **Language continuity**: writing the sketch tool handlers in Go
  matches the existing server language. No Python subprocess is
  needed because sketch tools are pure file I/O (create folders,
  write JSON, append to notes.md) — unlike `generate_patch` which
  shells out to `nim_worker.py` for the NIM LLM call.
- **Implementation shape**: new file `backend/go/mcp/tools_sketch.go`
  defines the six handler functions and their tool definitions.
  `registerTools()` in the existing `tools.go` gains six new
  `s.tools["sketch_..."]` lines that wire the handlers in.
- Adds six handlers, no new process, no new dependencies beyond Vite
  (which the MCP does not run — the user's shell does).

### D3. sketch.json, not SQLite or YAML or TOML

- **JSON is the only format the browser runtime can `fetch()`
  directly without a parser dep.** Vite serves it as a static asset;
  `runtime.js` does `await fetch('sketch.json').then(r => r.json())`.
- Git diffs JSON fine with standard 2-space pretty-printing.
- SQLite adds a native dependency, a migration story, and a binary
  file that defeats "everything is text."
- YAML has whitespace-sensitivity footguns.
- TOML has no nested-array ergonomics for wiring.

### D4. Feel math from facebookarchive/rebound-js (amended 2026-04-13 during M0)

**Amended during M0 implementation.** The original decision named
`SpringCallback.js`, `TransitionFunction.js`, and `LayerHookup.js`
under `~/Desktop/origami/Origami Plugin/Code Export/` as "the exact
functions Facebook's Quartz Composer Origami plugin used to export
feel." That is factually wrong about `SpringCallback.js` and
`TransitionFunction.js` — when opened, those files turn out to be
*empty Origami Code Export templates* with literal `%@` placeholder
tokens (e.g. `var set%@Progress = function(progress) {%@};`). They
are meant to be string-substituted by Origami Studio at export time,
not executed directly. The real spring math those templates reference
lives upstream in `facebookarchive/rebound-js`
(`rebound.SpringSystem`, `rebound.MathUtil.mapValueInRange`).

`LayerHookup.js` is the exception: the `Suffix.js` file in the same
Code Export dir *does* contain substantive code (the `updateLayers()`
walker + `transform()` helper that emits the Origami-standard CSS
transform string). That part is ported unmodified.

**What M0 actually shipped**:

- `runtime/feel/SpringSystem.js` — offline, API-compatible port of the
  rebound-js public surface (`SpringSystem`, `Spring`, `SpringConfig`,
  `BouncyConversion`, RK4 integration at 1kHz solver timestep, exact
  same `createSpringWithBouncinessAndSpeed` curve documented in
  Origami Studio's spring patch help). ~175 lines.
- `runtime/feel/MathUtil.js` — `mapValueInRange`, `interpolateColor`,
  `clamp`, rad/deg helpers. Matches rebound-js MathUtil. ~35 lines.
- `runtime/feel/LayerHookup.js` — ported unmodified from
  `Suffix.js`. `transform(el, xlatX, xlatY, scale, rot)` emits the
  same CSS string Origami Code Export generates, and `updateLayers()`
  walks a layer dict and applies it. ~35 lines.
- `runtime/feel/ATTRIBUTION.md` — credits rebound-js (BSD) for
  physics, facebookarchive/origami `Suffix.js` (MIT) for layer
  hookup, and documents why this amendment was needed.

**Why reimplement instead of `npm install rebound`**: the privacy
contract forbids runtime network calls, and more importantly forbids
any third-party package that could accidentally open one. A ~175-line
offline port with zero dependencies is the safest shape. The
equations of motion are the same damped harmonic oscillator
rebound-js implements, and a Node smoketest confirmed the behavior
matches: default spring converges exactly to the target after 300
frames, and `bounciness=18` overshoots to ~1.089 peak (the expected
rebound output for that parameterization).

The original decision's *intent* — Facebook's empirically-tuned feel
math rather than a fresh reimplementation of the physics — is
preserved. Only the source attribution was corrected.

### D5. Gesture model — browser native, no gesture library

- We use `pointerdown` / `pointermove` / `pointerup` + `wheel` +
  `touchstart` (for iOS pinch/rotate) directly.
- A gesture library (Hammer.js, @use-gesture) would add a dependency
  for behavior we can implement in ~80 lines.
- `sketch.json` declares
  `gestures: [{ type: "pan", target: "textLayer" }]` and the runtime
  binds these at load time via the declared wiring.
- **Supported gesture types in v1**: `pan`, `pinch`, `rotate`, `tap`,
  `long-press`, `wheel`. Two-finger rotate on macOS trackpad arrives
  as a `wheel` event with `ctrlKey: true` — see open question Q4.

### D6. Persistence is three plain-text layers, no database

1. **`sketch.json` is the ground truth** — every layer, patch
   reference, wire, gesture.
2. **`history/YYYY-MM-DDTHH-MM-SS.json` is an immutable audit log** —
   written *before* every `sketchbook.update` mutation. 30-day rolling
   window. Older snapshots pruned by the MCP on mutation (not on read).
3. **`.mcp-state.json` at project root** —
   `{ lastSketch, lastSessionAt, nextTODO? }`, 20 lines tops,
   gitignored so it is session-local.

No database. No migrations. No ORM. To back up a sketch:
`tar czf sketch.tar.gz prototypes/<name>/`.

### D7. Privacy contract is configuration-enforced, not trust-enforced

- **`vite.config.js`** pins `server.host: '127.0.0.1'` so the bind
  happens at the OS level, not in JS code that might be bypassed.
- **CSP in `runtime/index.html`** —
  `default-src 'self'; connect-src 'self'; script-src 'self'` —
  blocks any third-party network call at the browser layer, even if
  a future contributor accidentally adds one.
- **`runtime/package.json`** pins exact versions and has a task in
  `tasks.md` (M5) to audit the dependency tree for network-capable
  packages.
- **No analytics packages are installable by convention** — the
  privacy contract is documented in `README.md` and `VISION.md`, and
  a violation is a spec breach, not a preference.
- **`"private": true`** in `package.json` prevents any accidental
  `npm publish`.

### D8. sketchbook.open does not call Chrome DevTools MCP directly

- **MCP-to-MCP direct calls are not part of the MCP protocol.** Only
  the client (Claude Code) can orchestrate calls across multiple
  MCP servers — a tool in `origami-mcp` cannot reach into
  `chrome-devtools-mcp` at runtime.
- `sketchbook.open(name)` therefore returns a structured response:
  `{opened: false, url: "http://127.0.0.1:5173/?sketch=<name>", hint: "calling agent may invoke chrome-devtools-mcp.navigate_page with this URL"}`
- The calling agent (Claude Code) sees the hint and, if it has the
  Chrome DevTools MCP registered, calls `navigate_page` itself
  afterwards. If not, it prints the URL and moves on.
- This keeps `origami-mcp` free of any dependency on
  `chrome-devtools-mcp` and lets the user register/unregister the
  browser MCP independently without breaking `sketchbook.open`.

## Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Privacy contract drifts as future changes add deps | Medium | High | CSP enforces at browser layer; VISION.md and README.md state the contract as non-negotiable; dependency audit task in M5 |
| Feel math ported from 2016 does not match modern browser RAF semantics | Low | Medium | Port is pure function — no DOM, no timing primitives. We supply RAF timestamps; the math is stateless. |
| User confuses `sketchbook.update` (writes into `prototypes/`) with `write_patch` (writes into Origami temp dirs) | Medium | Low | Distinct paths, distinct tools. Tool descriptions and README clarify. |
| Vite HMR fights with MCP auto-snapshot writes | Low | Medium | MCP writes atomically (tempfile + rename, same pattern as origami-mcp-bridge-v0); Vite picks up the atomic rename as one mtime event |
| User commits a private sketch to a public remote by accident | Low | High | `.gitignore` defaults put `history/` outside tracking; README documents the risk; remote is `stussysenik/origami-sketchbook` (personal, not org) |
| Port `5173` is already in use | Medium | Low | `ORIGAMI_SKETCHBOOK_PORT` env var overrides; Vite errors loudly on conflict |
| User has no Chrome DevTools MCP and `sketchbook.open` cannot auto-navigate | Medium | Low | Fall back to printing the URL; user clicks manually; no hard dep |
| Schema `origami-sketch/v1` changes mid-implementation | Medium | Medium | Schema version field is mandatory; runtime refuses unknown versions with a clear error; v2 is a separate spec |

## Open Questions (resolve during build)

1. **What is the maximum `sketch.json` size before we should split
   into multiple files?** Hypothesis: 500 layers / 50 patches,
   untested. Re-evaluate at M4.

2. **Should `sketchbook.update` mutations be reversible via a single
   `sketch_undo` tool, or is rolling back a history snapshot manually
   enough?** v1 ships with manual rollback; add `sketch_undo` in v2
   if we actually use it enough to feel the friction.

3. **Does the feel math in `LayerHookup.js` assume Facebook's
   specific coordinate system (Origami/QC normalized)?** Verify
   during M0 — if so, write a one-liner adapter layer.

4. **Which gesture events does the browser raise first on macOS
   trackpad two-finger rotate?** Probably `wheel` with `ctrlKey`,
   needs empirical check in M2.

5. **Should `sketchbook.list` show a thumbnail or just metadata?**
   Thumbnail is a nice-to-have; v1 is metadata-only. Revisit in v2.
