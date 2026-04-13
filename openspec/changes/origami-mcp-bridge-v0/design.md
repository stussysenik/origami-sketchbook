## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│  Agent (Claude Code / Cursor / Zed / SDK harness)                │
└─────────────────────────────┬────────────────────────────────────┘
                              │ MCP JSON-RPC 2.0 over stdio
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│  Go MCP Server   (backend/go/mcp/main.go)                        │
│  ───────────────                                                 │
│  • Tool registry: origami.list_patches                           │
│                   origami.generate_patch                         │
│                   origami.write_patch                            │
│  • Streaming responses                                           │
│  • Structured errors (json-rpc error codes)                      │
└──────┬─────────────────────────┬─────────────────────┬───────────┘
       │                         │                     │
       │ in-process              │ subprocess          │ subprocess
       ▼                         ▼                     ▼
┌──────────────┐         ┌──────────────────┐    ┌────────────────┐
│ Origami      │         │ Python NIM       │    │ Lua patch      │
│ Adapter      │         │ Worker           │    │ Validator      │
│ (Go, fsnot.) │         │ (verify_nim ext) │    │ (luajit)       │
└──────┬───────┘         └────────┬─────────┘    └────────┬───────┘
       │                          │                       │
       │ file I/O                  │ HTTPS                  │ stdin
       ▼                          ▼                       ▼
┌─────────────────────┐   ┌──────────────────┐    ┌────────────────┐
│ /var/folders/.../T/ │   │ NVIDIA NIM       │    │ AST walk over  │
│   <UUID>.diamond    │   │ kimi-k2.5 stream │    │ patch.inputs[] │
│   <UUID>/*.js       │   └──────────────────┘    │ patch.outputs[]│
└──────────┬──────────┘                           └────────────────┘
           │ hot-reload (verified)
           ▼
       ┌────────────────────┐
       │ Origami Studio.app │  (live canvas updates)
       └────────────────────┘
```

## Key Design Decisions

### D1. Why Go for the MCP server, not Python or TS

- **Single static binary distribution.** No Python virtualenv to babysit
  on the agent's machine, no `node_modules` bloat. `go build` produces one
  file the user can `mv` anywhere.
- **Native concurrency** for the file watcher + streaming response paths
  without async/await ceremony.
- **fsnotify** is mature, cross-platform, and battle-tested for this exact
  use case.
- **JSON-RPC over stdio** is trivially expressible in Go's `encoding/json`
  + `bufio.Scanner` — no framework needed.
- We deliberately do **not** reach for an MCP SDK in v0. The protocol is
  tiny (~5 method types). Hand-rolling keeps the dependency surface near
  zero and forces us to understand exactly what we're shipping.

### D2. Why Python for NIM and not call NIM directly from Go

- `verify_nim.py` already works and ships zero-dependency (stdlib only).
  Reusing it preserves the verification gate from the prior change.
- The reasoning-channel bug is documented in Python — porting to Go would
  re-litigate that without value.
- Subprocess invocation is cheap: ~5ms cold start, the NIM round trip
  dominates.
- If a future v1 needs lower latency, we port the Python worker to a
  long-lived HTTP server on localhost — interface stays identical.

### D3. Why Lua for the validator

- Origami's JavaScript Patch API is a small typed DSL (six type constants,
  fixed `Patch()` constructor, `PatchInput`/`PatchOutput` factories,
  `evaluate` function shape). Validating this is a pattern-matching task,
  not a full JS parser job.
- LuaJIT is fast, embeddable, and the validator is pure data
  transformation — no I/O, no concurrency.
- A Lua validator is easy for a contributor to extend with new shape rules
  without touching Go.
- Alternative considered: a pure-Go AST walker using `goja`. Rejected for
  v0 because it's overkill for the rule complexity and adds a heavyweight
  dep. Revisit in v1 if validation logic grows.

### D4. Why a `VisualToolAdapter` interface and not just hardcode Origami

- The whole point of this change is the *general pattern*. Hardcoding
  Origami forecloses Blender/Rhino/Houdini before we've felt the
  ergonomics.
- The interface is small (5 methods) so the abstraction cost is near
  zero.
- The MCP tool layer talks to the interface, never to the concrete
  adapter — adding a second adapter is one file plus one tool registration.

### D5. Atomic writes + backups

- Every `origami.write_patch` call:
    1. Reads the current file content
    2. Writes to `~/Library/Caches/origami-mcp/backups/<doc_id>/<node_id>-<unix_ts>.js`
    3. Writes new content to a sibling temp file `<original>.tmp.<rand>`
    4. `rename(2)`s temp over original (atomic on APFS)
    5. Polls file mtime for ~200ms to confirm Origami picked it up
- This makes destructive writes effectively recoverable: every overwrite
  is one shell command away from rollback.

### D6. Refuse to create files

- We *only* overwrite files that already exist inside a known Origami
  sibling-UUID directory.
- This means we cannot accidentally pollute the temp dir with files
  Origami wouldn't reload anyway, and we cannot create files in a
  directory that an attacker (in some hypothetical malicious-MCP-prompt
  scenario) might trick us into picking.

## Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Origami changes the temp dir layout in a future version | Low (app archived 2022) | High | Adapter is the only surface that knows the layout; one file to fix. |
| User has multiple `.diamond` docs open and we write to the wrong one | Medium | Medium | `node_id` is the absolute file path (not a guessed UUID), so the agent must explicitly choose. |
| Generated patch has a syntax error and Origami throws | Medium | Low | Lua validator gates writes; on Origami evaluation error the user sees Origami's normal error and can roll back via backup. |
| Reasoning-channel bug bites the NIM worker | Medium | Medium | Worker tracks reasoning-only streams as a distinct exit code, the MCP tool surfaces it as a structured error, agent can retry with `max_tokens` bumped. |
| Concurrent agent + human edits race the file | Low | Low | mtime poll detects mid-flight changes; we abort writes that conflict. |
| MCP client doesn't speak streaming | N/A | Low | Tool also returns the full final code in the result envelope. |

## Open Questions (resolve during build)

1. Does Origami's hot-reload re-evaluate downstream patches that depend
   on a changed JS patch's outputs, or only the changed patch itself?
   (Verify by chaining two patches and editing one.)
2. What does Origami do if we write a patch with a *different* number of
   `inputs[]` than it had before? Does it preserve wires by index, by
   name, or drop them?
3. Does Origami's `.diamond` graph file mtime change on patch reload,
   or only on user-driven canvas edits? (Affects whether we can
   distinguish "agent wrote" from "user edited" in a future watch tool.)
