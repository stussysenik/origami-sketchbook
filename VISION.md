# VISION

**Origami Playground** — a local, private prototyping harness where an LLM
authors entire screen prototypes into a browser runtime you can tap on in
under 15 seconds per iteration.

## The one sentence

An MCP-driven sketchbook for a staff interaction designer, where each
prototype is *one screen* of interactions — layers, patches, wiring,
gestures, feel math — written by Claude into a local browser runtime you
own end-to-end.

## Pillars (these do not change across phases)

| Pillar | What it means | How we enforce it |
|---|---|---|
| **Power** | The MCP authors whole screens, not one patch body at a time. | Six opinionated `sketch_*` MCP tools that mutate layers, patches, wiring, and gestures together. |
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
│  Sketchbook (v1, THIS)   │      │  Origami Studio + Kami       │
│  ─ browser runtime       │      │  ─ closed-source native app  │
│  ─ prototypes/<name>/    │      │  ─ binary .origami format    │
│  ─ layers + patches +    │      │  ─ Cmd+J for one patch edit  │
│    wiring + gestures     │      │  ─ origami-mcp-bridge-v0     │
│  ─ Vite + plain JS       │      │    for agent-driven writes   │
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
           │  Glyph (Swift/Flutter)               │
           │  ~/Desktop/instagram-story-builder   │
           │  production target, unchanged        │
           └─────────────────────────────────────┘
```

The sketchbook and the Studio bridge are **siblings**, not rivals. You
prototype in the sketchbook because it's faster. You graduate to Studio
when you want the proprietary runtime's polish. Both feed `patches/*.js`
which ports 1:1 to Swift.

## North-star session

```
You:  resume story-builder screen. The magnetic snap feels too
      aggressive near the line. Back off the exponent. Add a
      1.0→1.08→1.0 scale pulse on snap entry.

MCP:  reads prototypes/story-builder/sketch.json
      → edits patches/snap-math.js (exponent tune)
      → writes new patches/scale-pulse.js
      → rewires scale-pulse.inputs.trigger ← snap-math.outputs.justSnapped
      → snapshots history/2026-04-13T14-22-00.json
      → opens localhost:5173/?sketch=story-builder via Chrome DevTools MCP
      → watches your drag, reads console, confirms no runtime errors
      → appends notes.md: "2026-04-13 14:22 — exponent 2.5→2.0, +scale-pulse"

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
