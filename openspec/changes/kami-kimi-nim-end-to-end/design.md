## Context

`origami-playground` is the Phase-1 prototype playground for Glyph
(`~/Desktop/instagram-story-builder`). The Phase-1 loop is: edit a
JavaScript Patch in Origami Studio with **Kami's Cmd+J overlay**, validate
the feel on canvas, then port to Swift in Phase 2. Kami currently lives at
`~/Desktop/kami` on branch `feat/nim-inference`, where it has already been
repointed from OpenAI to NVIDIA NIM and defaults to `moonshotai/kimi-k2.5`.

What was missing: a verifiable proof that the Kami → NIM → Kimi K2.5 chain
actually streams JS back into Origami Studio, plus a documented build path
that survives the SPM resource-bundle issue we hit on the first xcodebuild
attempt. Without that proof, the M0 "done" claim in `kami/ROADMAP.md` is
self-attested rather than reproduced.

We also discovered, via raw curl against the NIM endpoint, that **Kimi K2.5
is a reasoning model**: NIM splits its stream into `delta.reasoning` chunks
and `delta.content` chunks. Kami's Swift parser at
`Kami/OpenAI/OpenAI+StreamCompletion.swift:135` only reads `delta.content`,
which means reasoning tokens are silently dropped. For short prompts with
the default `max_tokens = 1700` this is fine — content eventually arrives
after the reasoning burns. For long prompts, content may never arrive.

## Goals / Non-Goals

**Goals:**

- Prove the NIM `chat/completions` endpoint accepts the local
  `NIM_API_KEY` and streams a Kimi K2.5 response — without launching
  Origami Studio or the Kami GUI.
- Make that proof reproducible from a single command
  (`python3 backend/python/verify_nim.py`) so future contributors and CI
  can run it on demand.
- Document the canonical Kami build command that survived the
  KeyboardShortcuts SPM bundle failure, so a fresh checkout can be built.
- Save a flowdeck config so `flowdeck build` is the right command once
  the signing-block follow-up is resolved.
- Surface the reasoning-channel finding as an explicit follow-up rather
  than silently swallowing it.

**Non-Goals:**

- Modifying Kami's Swift parser to handle `delta.reasoning` (deferred to
  a follow-up change once we agree on UX: drop, render-as-italic, or use
  for a "thinking…" indicator).
- Bumping Kami's default `max_tokens` (one-line change but a real product
  decision — defer to a follow-up).
- Rewriting Kami's signing settings to remove the Apple Team ID
  dependency. That's invasive on someone else's project file and belongs
  in its own change.
- Implementing M1 provider abstraction or any later milestone from
  `kami/ROADMAP.md`.
- Wiring the `origami-playground/backend/{go,python,ruby,lua}/` services.
  Per `TECHSTACK.md` they remain a scaffold until a specific JS patch
  needs them.

## Decisions

### D1: Verifier in Python, not Ruby/Lua/Go

The user explicitly invited Python/Ruby/Lua helpers. Python wins because:

1. Python 3 ships with `urllib.request` and `json` in the stdlib — zero
   `pip install`, zero venv, zero `Gemfile`, zero `luarocks`.
2. The `origami-playground/backend/python/` directory already exists with
   an `ai.py` placeholder, so the script has a natural home.
3. SSE parsing is trivial in Python and the script stays under 130 lines.

If we later need a Ruby or Lua helper for a *different* concern (e.g.
sticker SVG generation, layout math), they get their own files in their
own backend dirs. Don't co-locate orthogonal helpers in the same language
just because the language was mentioned.

### D2: Build Kami via raw xcodebuild + isolated `-derivedDataPath`, not flowdeck

`flowdeck build` fails on a fresh checkout with
`No signing certificate "Mac Development" found ... team ID "34UPX6P7YC"`,
because Kami's `.pbxproj` references the upstream author's team. The
verified-working command is:

```bash
xcodebuild -project Kami.xcodeproj \
  -scheme Kami \
  -configuration Debug \
  -derivedDataPath ./build/dd \
  CODE_SIGN_IDENTITY="-" CODE_SIGNING_REQUIRED=NO CODE_SIGNING_ALLOWED=NO \
  build
```

Two non-obvious bits:

- **`-scheme Kami` not `-target Kami`**: target-based builds do not
  resolve SPM dependencies, so `KeyboardShortcuts` fails to import. The
  scheme path triggers the package graph correctly.
- **`-derivedDataPath ./build/dd`**: isolating DerivedData keeps the
  KeyboardShortcuts resource-bundle copy from racing against an Xcode
  GUI build that may share the system DerivedData.

We still save the flowdeck config (`flowdeck config set -w Kami.xcodeproj
-s Kami -D "My Mac" -C Debug -f`) so that once the signing block is
resolved, `flowdeck build` becomes the one-liner.

### D3: Reasoning channel — surface, do not fix

The verifier is updated to count reasoning tokens AND content tokens
separately, and exits 2 (distinct from 1) when the stream is reasoning-only.
This makes the issue visible without committing to a fix. The actual fix
(parser change in Kami, model swap, or `max_tokens` bump) is captured as
an explicit follow-up in `tasks.md` so the user can pick the trade-off.

### D4: OpenSpec first, code second

Even though the verifier and the build command are tiny, they're worth a
formal change proposal because they establish the verification gate for
every downstream Kami milestone. Once this change archives, future Kami
work has a single named capability (`nim-inference-verification`) to
re-run as a regression check.

## Risks / Trade-offs

- **Kami's parser silently drops reasoning chunks.** Today it's tolerable
  because Kami's `max_tokens = 1700` default lets short Kimi K2.5 prompts
  emit content after reasoning. Risk: a longer system instruction or a
  more complex JS-patch ask could exhaust the budget on reasoning,
  leaving the user staring at an empty Cmd+J overlay. Mitigation captured
  as a follow-up task with three choices.
- **Signing block is unresolved.** `flowdeck build` will fail until the
  team-ID is fixed. The xcodebuild fallback is documented in tasks.md
  and the verifier is independent of the build, so M0 verification still
  passes via `python3 backend/python/verify_nim.py`.
- **NIM_API_KEY lives in plaintext `.env.local`.** Acceptable for a
  local prototype playground. If this repo ever moves toward CI or
  multi-developer use, the key needs to move to keychain or a secret
  manager. Captured as an out-of-scope note.
- **The verifier hits the live NIM endpoint.** Each run consumes
  ~80 tokens of quota. Acceptable — the script is opt-in, not a
  pre-commit hook.
