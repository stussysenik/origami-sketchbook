# VISION

**Origami Sketchbook** — a local, private authoring platform where an LLM
agent writes whole-screen interaction prototypes into a browser runtime
you can tap on in under 15 seconds per iteration.

## What this is (one sentence)

The **Origami Sketchbook** is a *platform*: a browser runtime plus six
MCP tools (`sketchbook.*`) that let an agent author sketches — one
folder per interaction — on your local machine. **Sketches are
content**; the platform never bakes them in. You own every byte, the
repo never phones home, and the whole thing runs from `127.0.0.1`.

## Pillars (these do not change across phases)

| Pillar | What it means | How we enforce it |
|---|---|---|
| **Power** | The MCP authors whole screens, not one patch body at a time. | Six opinionated `sketchbook.*` MCP tools that mutate layers, patches, wiring, and gestures together. |
| **Precision** | Everything is text. Every sketch is a folder. Every change auto-snapshots. Git is the database. | `sketch.json` schema, `history/` snapshots, `notes.md` annotations, no binary state anywhere. |
| **Control** | Local. Private. No cloud. No telemetry. No accounts. You own every byte. | Bind to `127.0.0.1`, CSP forbids third-party origins, `.gitignore` defaults for sketch history, no analytics packages ever. |

## The three phases

| Phase | Unit of prototyping | Change proposal | Status |
|---|---|---|---|
| **v1** | **One screen** — be the best tool in the world at this grain. | `origami-sketchbook-v1-single-screen` | **In progress (this change)** |
| **v2** | **Multi-screen** — navigation, transitions, shared state across screens. | `origami-sketchbook-v2-multi-screen` (future) | Not started |
| **v3** | **Any app idea** — end-to-end app-scale ideation, the "whole product concept in an afternoon" workflow. | `origami-sketchbook-v3-app-ideation` (future) | Not started |

Each phase must *earn* the next. v1 ships when you actually use it daily
and the five M4 sketches feel right.

### Current prototype focus — the parametric snap engine

Active work within v1: a parametric, dependency-injected layer snap
engine for Instagram Story design. Ships as three prototype shells under
`prototypes/feel-snap/`, `prototypes/parametric-snap/`, and
`prototypes/template-snap/`, all consuming a shared engine at
`prototypes/_parametric-engine/engine-core.mjs`.

The idea: layers compose into a scene graph with one root (the
"founder"). New layers snap to the **composite boundary** of everything
already placed, plus an injectable Foundation (golden ratio, thirds,
halves — extensible to hex, polar). As you build, the "grid" gets
richer — the composite *is* the grid.

See [`ARCHITECTURE.md §the parametric snap engine`](./ARCHITECTURE.md#the-parametric-snap-engine)
for the full mental model, and the downstream Swift target's spec at
[`glyph/docs/superpowers/specs/2026-04-13-glyph-parametric-snap-design.md`](https://github.com/stussysenik/glyph/blob/main/docs/superpowers/specs/2026-04-13-glyph-parametric-snap-design.md)
for how it ports to iOS.

## What this is NOT

- ❌ A Figma replacement — we prototype *interaction* + *feel*, not visual mocks
- ❌ A full-screen composition tool — we do one screen well before we do many
- ❌ A distribution product — phase 1 is personal, phase 2 (future) is invite-only trusted people, there is no public release on the roadmap
- ❌ An Origami Studio replacement — the `origami-mcp-bridge-v0` change still owns the Studio integration; the sketchbook is a *fast lane*, not a substitute
- ❌ A Kami replacement — Kami (Cmd+J in Studio) is still the right tool for polishing one patch inside a real Studio document
- ❌ A phase 3 tool pretending to be a phase 1 tool — scope discipline is load-bearing

## Who this is for

One staff-level interaction designer (you). Eventually, a small trusted
circle (phase 2). Never the public.

## How this relates to everything else on disk

```
┌─────────────────────────────────────────────────────────────────┐
│                  STAFF INTERACTION DESIGNER (you)                │
└───────────────┬──────────────────────────────┬──────────────────┘
                │                              │
       "feel the screen"               "polish one patch"
                │                              │
                ▼                              ▼
┌──────────────────────────┐      ┌──────────────────────────────┐
│  Origami Sketchbook (v1) │      │  Origami Studio + Kami       │
│  PLATFORM                │      │  ─ closed-source native app  │
│  ─ runtime/ (Vite + JS)  │      │  ─ binary .origami format    │
│  ─ sketchbook.* MCP tools│      │  ─ Cmd+J for one patch edit  │
│  CONTENT                 │      │  ─ origami-mcp-bridge-v0     │
│  ─ prototypes/<name>/    │      │    for agent-driven writes   │
└──────────┬───────────────┘      └──────────┬───────────────────┘
           │                                  │
           │           both feed               │
           ▼                                  ▼
           ┌─────────────────────────────────────┐
           │  patches/*.js                        │
           │  shared canonical patch source       │
           │  (normalized coordinates, pure fns)  │
           └──────────────────┬──────────────────┘
                              │ 1:1 port
                              ▼
           ┌─────────────────────────────────────┐
           │  Downstream production targets       │
           │  (Swift / Flutter / native apps)     │
           │  out of scope for the sketchbook     │
           └─────────────────────────────────────┘
```

The sketchbook and the Studio bridge are **siblings**, not rivals. You
prototype in the sketchbook because it's faster. You graduate to Studio
when you want the proprietary runtime's polish. Both feed `patches/*.js`
which ports 1:1 to Swift.

## North-star session

```
You:  sketchbook.resume — the magnetic snap feels too aggressive near
      the grid line. Back off the exponent. Add a 1.0→1.08→1.0 scale
      pulse on snap entry.

MCP:  reads prototypes/<last-sketch>/sketch.json
      → sketchbook.update edit_patch_body snap-math.js (exponent tune)
      → sketchbook.update add_patch scale-pulse.js
      → sketchbook.update wire scale-pulse.inputs.trigger ← snap-math.outputs.justSnapped
      → auto-snapshots history/2026-04-13T14-22-00.json
      → sketchbook.open returns url; agent navigates via chrome-devtools-mcp
      → reads console, confirms no runtime errors
      → sketchbook.annotate "exponent 2.5→2.0, +scale-pulse"

You:  keep that. next, make rotation snap feel lighter too.
```

That loop, on one screen, is the entire v1 product.

## Non-negotiables (load-bearing privacy contract)

1. Runtime binds to `127.0.0.1` only — never `0.0.0.0`, never a public interface
2. Content-Security-Policy: `default-src 'self'; connect-src 'self'; script-src 'self'`
3. Zero outbound HTTP from `runtime.js` (enforced by CSP + code review)
4. No analytics, no Sentry, no LogRocket, no third-party CDN fonts
5. `.gitignore` defaults exclude `prototypes/*/history/` from commits (opt in per sketch)
6. MCP server runs as a child process of the active Claude Code session — dies when the terminal closes
7. `README.md` states the privacy contract explicitly so future-you cannot break it by accident
8. No phone-home, no telemetry, no crash reporting, no usage pings, ever

---

This document is the durable north star. If something proposed in a
future change contradicts any pillar or non-negotiable above, the future
change is wrong.
