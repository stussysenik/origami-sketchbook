## 1. NIM inference verification

- [x] 1.1 Confirm `NIM_API_KEY` exists in `origami-playground/.env.local`
- [x] 1.2 Write `backend/python/verify_nim.py` with stdlib-only deps
      (`urllib.request`, `json`, `argparse`, `pathlib`)
- [x] 1.3 Parse `delta.content` AND `delta.reasoning` from the SSE stream
      and surface separate token counts
- [x] 1.4 Distinguish exit codes: 0 = real content, 1 = transport/HTTP
      error, 2 = reasoning-only (insufficient budget or wrong model)
- [x] 1.5 Run against `moonshotai/kimi-k2.5` and confirm the streamed
      content matches the prompt (e.g. `return Math.max(0, Math.min(1,
      inputs.x));`)
- [ ] 1.6 Optional: re-run against `moonshotai/kimi-k2-thinking`,
      `qwen/qwen3-coder-480b-a35b-instruct`, `meta/llama-3.3-70b-instruct`
      to confirm the same harness works for the rest of Kami's picker

## 2. Kami build pipeline

- [x] 2.1 Wipe stale DerivedData (`rm -rf
      ~/Library/Developer/Xcode/DerivedData/Kami-* ~/Desktop/kami/build`)
- [x] 2.2 Run `xcodebuild -resolvePackageDependencies -project
      Kami.xcodeproj` to land KeyboardShortcuts + Sparkle
- [x] 2.3 Build with `-scheme Kami` (NOT `-target Kami`) and
      `-derivedDataPath ./build/dd`, plus signing-disable flags. Confirm
      `** BUILD SUCCEEDED **` and that
      `./build/dd/Build/Products/Debug/Kami.app` exists
- [x] 2.4 Save flowdeck config: `flowdeck config set -w Kami.xcodeproj
      -s Kami -D "My Mac" -C Debug -f`
- [ ] 2.5 Confirm signing block: capture the `flowdeck build` failure
      ("No signing certificate Mac Development found ... team ID
      34UPX6P7YC") in this task list as the unblocked-fallback
      justification

## 3. Cmd+J end-to-end smoke (GUI, requires user)

- [x] 3.1 Launch the built `Kami.app` from
      `~/Desktop/kami/build/dd/Build/Products/Debug/Kami.app`
      (resolved by killing the conflicting `/Applications/Kami.app`
      stock build that was racing the global Cmd+J shortcut and binding
      accessibility to the wrong binary)
- [x] 3.2 Open Settings and paste the same `NIM_API_KEY` from
      `origami-playground/.env.local`
- [x] 3.3 Confirm the model picker shows Kimi K2.5 (default) and accept
      it
- [x] 3.4 Open a sandbox `.origami` doc with two JavaScript Patches
      (rather than the JSON-spec `story_builder.origami`, which Origami
      Studio refuses)
- [x] 3.5 Selected a JavaScript Patch, hit `Cmd+J`, prompted "Could you
      generate me something useful for this interaction?", and Kimi K2.5
      streamed a complete multi-input remap+clamp patch
      (Value/InputMin/InputMax/OutputMin/OutputMax/Clamp inputs, Result
      output) in seconds. **Reasoning-channel bug did NOT bite this
      prompt** — output streamed cleanly through `delta.content`.
- [ ] 3.6 If output is empty after ~10 seconds, the reasoning-channel
      issue is biting — capture which model + prompt + max_tokens combo
      reproduced it for the follow-up
      (still open: the verifier reproduced reasoning-only on the
      `clamp inputs.x to [0, 1]` prompt, but the longer Kami prompt
      cleared it. The trigger is prompt length / token budget, not
      model identity. Capture both data points before picking 4A/B/C.)

## 4. Reasoning-channel decision (follow-up gate, NOT in this change)

The verifier proves Kimi K2.5 emits both `delta.reasoning` and
`delta.content`, and proves Kami's parser at
`Kami/OpenAI/OpenAI+StreamCompletion.swift:135` only consumes
`delta.content`. Pick exactly one path before merging the next Kami
change:

- [ ] 4.A **Patch the parser**: append `delta.reasoning` to a separate
      buffer, expose it as a "thinking…" indicator in the overlay, and
      keep the rendered output to `delta.content` only. ~30 LOC change
      across `OpenAI+StreamCompletion.swift`, `API.swift`, and
      `ContentView.swift`.
- [ ] 4.B **Bump default `max_tokens`**: raise
      `ChatCompletionRequest.max_tokens` from 1700 to ~4000 in
      `Kami/OpenAI/OpenAI+StreamCompletion.swift:72` so reasoning has
      headroom before content. One-line change. Cheap, doesn't fix the
      "appears hung" UX during reasoning.
- [ ] 4.C **Switch default model** in `Kami/Constants.swift:23` from
      `moonshotai/kimi-k2.5` to a non-reasoning Kimi (if NIM exposes one
      — `moonshotai/kimi-k2-instruct` is worth checking) or to Qwen3
      Coder 480B for code-shaped tasks. Picker stays the same.

## 5. Push origami-playground intermediate state to remote

- [ ] 5.1 Confirm the user wants a new GitHub repo (public/private,
      account, name) — do not create the repo without explicit consent
- [ ] 5.2 Stage the verified files only: `backend/python/verify_nim.py`,
      `openspec/`, `.claude/`, plus the existing untracked
      `PLAN.md`/`README.md`/`ROADMAP.md`/`TECHSTACK.md`/`WORKFLOW.md`
      /`patches/`/`backend/`/`start_backend.sh`/`story_builder.origami`
- [ ] 5.3 Do NOT stage `.env.local` (contains the NIM key). Add a
      `.gitignore` line first, confirm it's excluded
- [ ] 5.4 Commit with a single conventional-commit message describing
      the verification gate landing
- [ ] 5.5 Create the GitHub repo via `gh repo create` and `git push -u`

## 6. Out of scope — do not do in this change

- Touching anything inside `~/Desktop/kami/Kami/*.swift`
- Wiring any of the Go/Python/Ruby/Lua services in
  `origami-playground/backend/`
- Building the real `story_builder.origami` document (that's
  `kami/ROADMAP.md` M0, in another repo's roadmap)
- Adding the verifier to a pre-commit hook or CI pipeline
- Rotating, encrypting, or moving `NIM_API_KEY` out of `.env.local`
