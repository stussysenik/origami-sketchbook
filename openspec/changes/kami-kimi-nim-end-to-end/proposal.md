## Why

Kami's `feat/nim-inference` branch swapped its OpenAI client for NVIDIA NIM and
defaults to `moonshotai/kimi-k2.5`, but no end-to-end verification gate exists
for "the Cmd+J overlay actually streams Kimi tokens into the selected
JavaScript Patch in Origami Studio." Without that gate, every downstream
roadmap milestone (M1 provider abstraction, M2 CLI providers, M3 settings,
M4 release automation) is built on an unproven foundation. We also discovered
that Kimi K2.5 is a **reasoning model** — it streams `delta.reasoning` chunks
that Kami's parser at `Kami/OpenAI/OpenAI+StreamCompletion.swift:135` silently
drops — which means slow prompts can appear hung even though inference is
working. We need a reproducible verification path that proves the full chain
end-to-end and surfaces the reasoning-channel behavior explicitly.

## What Changes

- Add `backend/python/verify_nim.py`: a zero-dependency Python script that
  reads `NIM_API_KEY` from `.env.local`, hits
  `https://integrate.api.nvidia.com/v1/chat/completions` with the same model
  default Kami uses, and reports content + reasoning token counts plus a
  preview of the streamed completion. Exits 0 on real content, 2 on
  reasoning-only stream, 1 on transport failure.
- Document the canonical Kami build command that survives the
  KeyboardShortcuts SPM resource-bundle issue (xcodebuild + `-scheme Kami` +
  isolated `-derivedDataPath`), and capture the `flowdeck config set` invocation
  that pins the project, scheme, and `My Mac` device.
- Add an `openspec/changes/kami-kimi-nim-end-to-end/` change with a tasks list
  that drives M0 verification + the reasoning-channel decision (patch the
  parser vs raise default `max_tokens` vs switch default model) without
  scope-creeping into M1 work.
- **NOT** in scope: modifying the Kami repo's signing settings, refactoring
  the Swift parser, scaffolding M1 provider abstraction, or wiring the
  origami-playground Go/Python/Ruby/Lua backend.

## Capabilities

### New Capabilities

- `nim-inference-verification`: A reproducible CLI verification that the
  NVIDIA NIM `chat/completions` endpoint accepts the local `NIM_API_KEY`,
  streams a Kimi K2.5 response, and distinguishes `delta.content` from
  `delta.reasoning` so reasoning-channel regressions are caught fast.
- `kami-build-pipeline`: A documented, scheme-based xcodebuild command and a
  matching flowdeck config so that subsequent contributors can build Kami's
  `feat/nim-inference` branch on a fresh Mac without hitting the SPM
  resource-bundle failure.

### Modified Capabilities

<!-- None — origami-playground has no existing specs. -->

## Impact

- **New files in this repo**: `backend/python/verify_nim.py`,
  `openspec/changes/kami-kimi-nim-end-to-end/{proposal,design,tasks}.md`,
  `openspec/changes/kami-kimi-nim-end-to-end/specs/*/spec.md`.
- **Touched files in `~/Desktop/kami`**: none in this change. The reasoning
  channel decision is captured as a follow-up so it can be reviewed before any
  Swift edits land.
- **Environment**: relies on `NIM_API_KEY` already present in
  `origami-playground/.env.local`. No new secrets, no new dependencies, no
  new ports opened.
- **Risk**: low — verification is read-only against NIM and the build command
  is documented, not enforced. The reasoning-channel finding is a diagnostic
  result, not a behavior change.
