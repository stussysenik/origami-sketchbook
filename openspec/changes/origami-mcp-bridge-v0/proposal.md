## Why

The `kami-kimi-nim-end-to-end` change just proved (task 3) that Kimi K2.5 over
NIM streams production-quality JavaScript Patches into Origami Studio via
Kami's Cmd+J overlay. But Kami is a single-purpose macOS GUI: one prompt at a
time, one manually-selected target patch, no programmatic surface, no
batching, no agentic refinement loops, no observability into the rest of the
canvas.

While verifying that smoke test we discovered something much more powerful:
**Origami Studio stores every JavaScript Patch as a plain `.js` file at
`/var/folders/<user>/T/<UUID>/*.js` (a sibling directory to the corresponding
`<UUID>.diamond` document bundle), and hot-reloads from disk transparently
when an external process overwrites the file.** No accessibility API, no
pasteboard hijacking, no Kami required. We verified this live by overwriting
a default-template patch from a shell `Write` and watching Origami's editor
update in place ("origami-mcp hot-reload probe" screenshot, 2026-04-13).

That single fact unlocks a different shape of tool: any LLM agent
(Claude Code, Cursor, Zed, custom Anthropic SDK harnesses) can drive Origami
patches programmatically over MCP. No GUI babysitting. The agent can list
all open documents, read every patch's current code, generate replacements
through NIM, validate them against Origami's typed DSL, write them back, and
watch the canvas mutate in real time.

The pattern generalizes far beyond Origami. Every serious visual programming
tool with code-node hot-reload has the same structure (Blender Python text
data-blocks, Houdini VEX/Python SOPs, Rhino Grasshopper GHPython, TouchDesigner
DAT scripts) — different on-disk representation, identical "watch + read +
write + reload" surface. We model this as a `VisualToolAdapter` interface so
each new tool is one adapter, not a full server rewrite. **Origami is the
first concrete adapter; the MCP server itself is tool-agnostic.**

## What Changes

- New Go MCP server at `backend/go/mcp/` (STDIO transport, JSON-RPC 2.0)
  exposing three tools in v0:
    - `origami.list_patches()` → discovers all open Origami docs by scanning
      `/var/folders/*/T/*.diamond` and walking the sibling UUID directory for
      `*.js` files; returns
      `[{doc_id, node_id, name, path, current_code, declared_inputs,
      declared_outputs}]`
    - `origami.generate_patch({prompt, io_spec})` → calls the Python NIM
      worker, streams a complete `Patch()` definition back, returns the final
      source string + token counts
    - `origami.write_patch({node_id, code})` → atomic write to disk via
      temp+rename, only into known sibling-UUID dirs of an open `.diamond`,
      returns success once Origami's file mtime stabilizes
- New Python NIM streaming worker at `backend/python/nim_worker.py` — reuses
  the request/response shape from `verify_nim.py`, takes
  `{prompt, io_spec, max_tokens, model}` JSON on stdin, streams JS patch
  source on stdout, handles `delta.reasoning` separately so the
  reasoning-channel bug from the prior change does not silently bite us
- New Lua type-shape validator at `backend/lua/patch_validator.lua` — given
  generated JS patch source plus an `io_spec`, asserts the patch declares the
  right number/types of inputs and outputs (Origami's DSL is a real typed
  contract: `types.NUMBER`, `types.BOOLEAN`, `types.COLOR`, `types.STRING`,
  `types.POINT2D`, `types.POINT3D` per `Kami/Constants.swift:125`)
- New `VisualToolAdapter` Go interface at `backend/go/mcp/adapter.go` —
  defines `Discover() / ListNodes() / Read() / Write() / Watch()` so future
  Blender, Rhino, Houdini, TouchDesigner adapters drop in cleanly behind the
  same MCP tool surface
- Concrete `OrigamiAdapter` at `backend/go/mcp/adapter_origami.go` —
  implements the interface against the `.diamond` + sibling-UUID layout,
  plus an fsnotify watcher for change events
- MCP client config snippet so Claude Code can register `origami-mcp` as a
  local STDIO MCP server
- **NOT** in scope for v0:
  - Parsing the binary `.diamond/graph` plist (graph topology, wires,
    non-JS patch positions) — that's v1
  - Blender, Rhino, Houdini, TouchDesigner adapters — v1+
  - Modifying the Kami repo or the archived Origami fork
  - Hosting the MCP server anywhere except local STDIO
  - Authoring more than three MCP tools — refine, dry-run, watch, and
    introspect_graph come in v1

## Capabilities

### New Capabilities

- **`origami-file-discovery`**: A reproducible scanner that finds every open
  Origami `.diamond` document on disk and enumerates its JavaScript Patches
  by sibling-UUID directory traversal, surviving multiple concurrently-open
  documents and surviving Origami's UUID-renaming on save.

- **`origami-patch-io`**: Plain-file read/write of Origami JavaScript Patches
  with the verified property that Origami auto-reloads written content into
  the live canvas. Atomic writes, write-only-into-known-Origami-dirs safety,
  and a backup-before-write guarantee.

- **`mcp-stdio-server`**: A Go-implemented MCP server speaking JSON-RPC 2.0
  over stdio, exposing tool registration, streaming responses, structured
  errors, and graceful shutdown. Can be embedded into any MCP-speaking client
  (Claude Code, Cursor, Zed) without modification.

- **`nim-patch-generation`**: A Python worker that prompts Kimi K2.5 (with
  the `io_spec` embedded in the system prompt) and streams Origami JavaScript
  Patch source on stdout. Tracks `delta.content` and `delta.reasoning` token
  counts separately so the reasoning-channel hang we documented in the prior
  change cannot silently regress.

- **`patch-shape-validation`**: A Lua-embedded validator that walks generated
  patch source to verify the `patch.inputs[]` and `patch.outputs[]`
  declarations match the requested `io_spec` (count + name + type) before
  the agent commits a write.

- **`visual-tool-adapter-protocol`**: A Go interface (`VisualToolAdapter`)
  that abstracts "list / read / write / watch code nodes inside a visual
  programming tool" so each new tool is one adapter file behind the same
  MCP tool surface.

### Modified Capabilities

None — this is a greenfield change.

## Impact

- **New files in this repo**:
    - `backend/go/mcp/{main.go,adapter.go,adapter_origami.go,tools.go,go.mod,go.sum}`
    - `backend/python/nim_worker.py`
    - `backend/lua/patch_validator.lua`
    - `openspec/changes/origami-mcp-bridge-v0/{proposal.md,design.md,tasks.md}`
    - `openspec/changes/origami-mcp-bridge-v0/specs/origami-file-discovery/spec.md`
    - `openspec/changes/origami-mcp-bridge-v0/specs/origami-patch-io/spec.md`
    - `openspec/changes/origami-mcp-bridge-v0/specs/mcp-stdio-server/spec.md`
    - `openspec/changes/origami-mcp-bridge-v0/specs/nim-patch-generation/spec.md`
    - `openspec/changes/origami-mcp-bridge-v0/specs/patch-shape-validation/spec.md`
    - `openspec/changes/origami-mcp-bridge-v0/specs/visual-tool-adapter-protocol/spec.md`

- **Modified files in this repo**:
    - `start_backend.sh` — gain a `--mcp` flag that runs the Go MCP server in
      stdio mode instead of the legacy multi-language demo

- **Touched outside this repo**: none. Kami stays untouched. The archived
  Origami Studio fork at `~/Desktop/Origami` stays read-only reference.

- **Environment**:
    - Reuses `NIM_API_KEY` from `.env.local`
    - New optional env var `ORIGAMI_TEMP_ROOT` (default
      `$TMPDIR`) for non-default macOS user folders
    - No new ports opened — MCP STDIO is in-process subprocess pipes

- **Risk**: **medium**. We are writing to live Origami session state.
  Mitigations:
    1. Atomic writes via temp file + rename (filesystem-level all-or-nothing)
    2. Backup the existing patch content to
       `~/Library/Caches/origami-mcp/backups/<doc_id>/<node_id>-<ts>.js`
       before every write
    3. Refuse to write to a path unless it's an `*.js` file inside a
       directory that is the sibling of a discovered `.diamond` bundle
    4. Refuse to *create* files — only overwrite files that already exist
       (so we can never write a rogue file Origami wouldn't pick up)
    5. Lua validator runs before write — generated code that fails
       shape-validation never reaches disk
