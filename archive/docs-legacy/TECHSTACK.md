# TECHSTACK

What each tool in this playground actually is, what role it plays, and what it
is (and isn't) good for. Grounded in the real files on disk, not assumptions.

---

## Big picture

```mermaid
flowchart LR
    subgraph Phase1["PHASE 1 — Prototype (this repo)"]
        OS["Origami Studio<br/>(Meta, macOS GUI app)"]
        KA["Kami<br/>(macOS menu-bar copilot)"]
        PJS["patches/*.js<br/>(source of truth)"]
        BE["Local backend<br/>Go + Python + Ruby + Lua"]
    end

    subgraph Phase2["PHASE 2 — Production"]
        GLYPH["Glyph<br/>~/Desktop/instagram-story-builder/<br/>ios-native/ + flutter/ + maestro/"]
    end

    OS <-->|"Cmd+J overlay on<br/>selected JS Patch"| KA
    KA -->|"GPT-4 streams JS"| PJS
    PJS -->|"paste into<br/>JavaScript Patch"| OS
    OS -->|"HTTP from JS Patch<br/>(future)"| BE

    PJS -.->|"1:1 port<br/>normalized coords"| GLYPH
    OS -.->|"validated feel<br/>unlocks port"| GLYPH
```

---

## Origami Studio

- **What it is**: Meta's native macOS visual prototyping app. Node-graph based.
  You wire "patches" together — touches, drags, device sensors go in; animated
  layers, haptics, audio come out.
- **Installed at**: `/Applications/Origami Studio.app` ✔ verified
- **File format**: Proprietary binary/plist. Only produced by the app itself
  via File → Save. **Cannot be text-authored.** This is the single most
  important fact in this playground — see ROADMAP.md for why our current
  `story_builder.origami` JSON file will not open.
- **Good for**:
  - Feeling out a touch interaction before committing to Swift
  - Tuning magnetic snap, rotation lock, spring animations at near-native fps
  - Iterating on JavaScript Patches with Kami in a tight loop
- **Not good for**:
  - Being checked into git as a diffable artifact (binary)
  - Being generated/templated from text
  - Anything headless or scripted

## Kami

- **What it is**: Small macOS menu-bar copilot for Origami Studio. Select any
  JavaScript Patch inside Origami Studio, hit **Cmd+J**, describe in plain
  English what you want the patch to do, and Kami streams back updated JS
  using GPT-4.
- **Source on disk**: `/Users/s3nik/Desktop/kami` — clone of
  `github.com/alexwidua/kami`, Swift + SwiftUI, Xcode project.
- **How it finds Origami Studio**: hard-coded bundle id
  `com.facebook.Origami-Studio` in `Kami/Constants.swift`.
- **Good for**:
  - Writing/editing the body of a JavaScript Patch without leaving Origami
  - Regenerating a patch with a new requirement ("also snap to element edges")
  - Shipping prompts directly from the header comments in our `patches/*.js`
- **Not good for**: anything outside the scope of a single JS patch body.

## `patches/*.js` — source of truth for patch logic

- **What they are**: Heavily commented, well-structured JavaScript functions
  that are the *canonical source* for the logic inside the Origami JS patches.
  Each file has a header block listing inputs, outputs, purpose, and a Kami
  prompt example — so Kami can regenerate them from spec.
- **Why they're the source of truth** (and not the `.origami` file):
  - The JS embedded inside `.origami` is minified into `settings.script`.
    Unreadable, unreviewable.
  - These standalone `.js` files are diffable, reviewable, and get the
    documentation.
- **Coordinate convention**: all positions are normalized 0–1 so the same code
  works on any canvas size — and ports cleanly to SwiftUI.
- **Current patches**:
  - `grid-overlay.js` — Rule of Thirds / Halves / Golden / Custom grid lines
  - `snap-math.js` — magnet snap with proximity strength
  - `rotation-snap.js` — 0/45/90/135° lock with burst pulse for haptics
  - `element-drag.js` — drag → clamp → snap blend → lock-on-release feel

## Local multi-language backend (`backend/`)

- **Intended role** (per `PLAN.md`): a local HTTP server that JS patches can
  call for features too heavy for Origami — AI text refinement, SVG sticker
  generation, layout math.
- **Current state**: a scaffold, not a runtime.
  - `backend/go/main.go` — intended Go hub, single file
  - `backend/python/ai.py` — intended AI engine, single file
  - `backend/ruby/assets.rb` — intended asset generator, single file
  - `backend/lua/logic.lua` — intended logic module, single file
  - `start_backend.sh` only starts the Go file; Python/Ruby/Lua are not wired.
- **Good for**: offloading compute from Origami once the interaction feel is
  validated.
- **Verdict for Phase 1**: ignore until a specific patch actually needs a
  remote call. YAGNI — `patches/*.js` alone are enough to validate drag,
  snap, rotate, and grid feel.

## Glyph — the Phase 2 target

- **Where it lives**: `/Users/s3nik/Desktop/instagram-story-builder/` (not
  this folder — this folder is the prototype playground).
- **What's in it**:
  - `ios-native/Glyph/` — Swift iOS target
  - `flutter/` — Flutter target
  - `maestro/` — Maestro E2E mobile test flows
  - `SPEC.md` (36 KB) — full product spec
  - `openspec/` — OpenSpec change proposals
- **Relationship to this playground**: the `patches/*.js` functions map 1:1
  to Swift classes (see `WORKFLOW.md` → "PORTING TO SWIFT" table). Normalized
  coordinates make the port mechanical — swap `inputs.x` for a `CGFloat`.
- **Gate**: nothing ships to Glyph until the Origami prototype feels right.

## The archived `origami` repo (NOT to be confused)

- **Where**: `/Users/s3nik/Desktop/origami`
- **What it is**: Clone of `facebookarchive/origami` — the **deprecated**
  Origami for Quartz Composer plugin. Objective-C, NSArchive-based.
- **Relationship to Origami Studio**: none. Studio is the native successor
  and shares no file format, no runtime, no code with the QC plugin.
- **Use it for**: nothing in Phase 1. Listed here so it's not mistaken for a
  source of format information when debugging `.origami` open failures.

---

## Quick role matrix

| Tool | Layer | Editable as text? | Source of truth? | Required for Phase 1? |
|------|-------|-------------------|------------------|----------------------|
| Origami Studio | Prototype runtime (GUI) | ❌ binary | Stage only | ✅ |
| Kami | Patch-editing copilot | N/A (app) | ❌ | Optional but recommended |
| `patches/*.js` | Patch logic | ✅ | ✅ | ✅ |
| Go/Python/Ruby/Lua backend | Remote features | ✅ | ✅ (per file) | ❌ until needed |
| Glyph (Swift/Flutter) | Production target | ✅ | ✅ | ❌ — unlocked by Phase 1 |
| Archived `origami` repo | Historical | ✅ | ❌ irrelevant | ❌ |
