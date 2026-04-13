## 1. Verification gate (DONE — load-bearing for the rest)

- [x] 1.1 Locate Origami's on-disk patch file layout: `.diamond` bundle
      contains a binary `graph` file; sibling `<UUID>` directory contains
      `*.js` files for every JavaScript Patch in the document
- [x] 1.2 Verify external file writes hot-reload into Origami's live
      patch editor without accessibility, pasteboard, or Kami in the
      loop (probe comment "origami-mcp hot-reload probe" + behavior
      change Output=Input → Output=Input*2 confirmed visually
      2026-04-13)
- [x] 1.3 Confirm both `.js` files for the user's two patches are
      readable by an external process and contain the same source the
      Origami patch editor displays

## 2. Go MCP server skeleton

- [ ] 2.1 `backend/go/mcp/go.mod` initialized with module path
      `github.com/s3nik/origami-playground/mcp`
- [ ] 2.2 `backend/go/mcp/main.go` implements MCP STDIO transport:
      JSON-RPC 2.0 line-delimited reader on stdin, writer on stdout,
      `initialize` / `tools/list` / `tools/call` / `shutdown` methods
- [ ] 2.3 `backend/go/mcp/tools.go` declares the tool registry as a map
      of name → handler with input/output schemas suitable for MCP
      `tools/list`
- [ ] 2.4 Smoke test: `echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | go run backend/go/mcp/main.go`
      returns the registered tool list as a single JSON-RPC response

## 3. Origami adapter

- [ ] 3.1 `backend/go/mcp/adapter.go` defines the `VisualToolAdapter`
      interface: `Discover() ([]Document, error)`,
      `ListNodes(doc Document) ([]CodeNode, error)`, `Read(node CodeNode) (string, error)`,
      `Write(node CodeNode, code string) error`, `Watch(ctx) <-chan Event`
- [ ] 3.2 `backend/go/mcp/adapter_origami.go` implements `Discover` by
      scanning `$TMPDIR` for `*.diamond` directories, then resolving
      sibling `<UUID>` directories
- [ ] 3.3 Implement `ListNodes` to walk the sibling UUID directory and
      return one `CodeNode` per `*.js` file with the patch's first-line
      comment as the display name
- [ ] 3.4 Implement `Read` as a plain `os.ReadFile`
- [ ] 3.5 Implement `Write` with the safety guarantees from D5/D6:
      backup → temp+rename atomic write → mtime poll
- [ ] 3.6 Implement `Watch` with `fsnotify.NewWatcher` over the
      discovered sibling-UUID directories
- [ ] 3.7 Unit test: spin up a fake `.diamond`/`<UUID>/*.js` layout in
      `t.TempDir()` and verify Discover/ListNodes/Read/Write all work

## 4. Python NIM worker

- [ ] 4.1 `backend/python/nim_worker.py` reads JSON request from stdin:
      `{"prompt": "...", "io_spec": {...}, "model": "...",
      "max_tokens": 4000}`
- [ ] 4.2 Builds the system prompt by inlining the io_spec (declared
      input names + types, output names + types) so Kimi knows the
      exact contract
- [ ] 4.3 Reuses the NIM SSE parsing from `verify_nim.py`, streaming
      `delta.content` chunks to stdout as they arrive
- [ ] 4.4 On `delta.reasoning`-only streams, exits 2 with the same
      semantics as `verify_nim.py` so the Go server can surface it as
      a typed MCP error
- [ ] 4.5 Final stdout includes a JSON trailer
      `{"_meta": {"content_tokens": N, "reasoning_tokens": M}}`
      after a `\n---\n` separator so the Go server can parse counts

## 5. Lua patch validator

- [ ] 5.1 `backend/lua/patch_validator.lua` exposes
      `validate(source, io_spec)` returning
      `{ok: bool, errors: [string]}`
- [ ] 5.2 Pattern-match `patch.inputs = [...]` and assert each entry is
      a `PatchInput("name", types.X, default)` literal
- [ ] 5.3 Same for `patch.outputs = [...]` and `PatchOutput("name", types.X)`
- [ ] 5.4 Cross-check declared names + types against the io_spec
- [ ] 5.5 Reject if `patch.evaluate` is missing or its body is empty
- [ ] 5.6 Go invokes via `os/exec` with luajit on the path; surface
      validator errors as MCP tool errors

## 6. MCP tools

- [ ] 6.1 `origami.list_patches`: calls `OrigamiAdapter.Discover() →
      ListNodes() → Read()` for each, returns the full list with code
      and parsed io_schema
- [ ] 6.2 `origami.generate_patch`: spawns the Python worker with the
      provided prompt + io_spec, streams content tokens through the MCP
      streaming envelope, returns final source + token counts. Validates
      via Lua before returning so the agent never receives malformed code.
- [ ] 6.3 `origami.write_patch`: takes `node_id` (absolute path) +
      `code` (validated), runs the OrigamiAdapter `Write` path, returns
      `{ok: true, backup_path: "..."}` on success

## 7. End-to-end smoke test

- [ ] 7.1 From a fresh Claude Code session, register `origami-mcp` as a
      local stdio MCP server in the user's MCP client config
- [ ] 7.2 Call `origami.list_patches` from the agent and confirm the two
      currently-open Origami patches show up with correct paths and
      source
- [ ] 7.3 Call `origami.generate_patch` with prompt "smooth easing
      function: clamp Input to [0,1], then return InputÂ²Â·(3-2Â·Input)"
      and io_spec `{inputs: [{name: "Input", type: "NUMBER"}], outputs:
      [{name: "Output", type: "NUMBER"}]}`. Confirm streamed source.
- [ ] 7.4 Call `origami.write_patch` with the result against the
      default-template patch's `node_id`, then visually confirm the
      Origami canvas hot-reloads to a smoothstep
- [ ] 7.5 Verify a backup was created at
      `~/Library/Caches/origami-mcp/backups/<doc_id>/<node_id>-*.js`

## 8. Frequent commit milestones

- [x] 8.1 Baseline + prior task 3 closeout (commit `ab0654d`)
- [ ] 8.2 OpenSpec proposal scaffolded (this commit)
- [ ] 8.3 Go MCP server skeleton compiles + responds to tools/list
- [ ] 8.4 Origami adapter implemented + unit-tested
- [ ] 8.5 Python NIM worker streaming end-to-end
- [ ] 8.6 Lua validator passing
- [ ] 8.7 Three MCP tools wired
- [ ] 8.8 Smoke test green

## 9. Out of scope — do NOT do in this change

- Parsing the binary `.diamond/graph` plist for graph topology
- Blender, Rhino, Houdini, TouchDesigner adapters (v1+)
- Modifying `~/Desktop/kami/Kami/*.swift`
- Modifying the archived `~/Desktop/Origami` fork
- Hosting the MCP server on anything other than local stdio
- Authoring tools beyond list_patches / generate_patch / write_patch
  (refine, dry_run, watch, introspect_graph all wait for v1)
- Resolving the Kami reasoning-channel decision (4A/B/C from the prior
  change) — separately tracked
