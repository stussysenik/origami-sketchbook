# origami-mcp

A Model Context Protocol server that lets any MCP-speaking agent
(Claude Code, Cursor, Zed, custom Anthropic SDK harnesses) read,
generate, and write Origami Studio JavaScript Patches programmatically.

The full design lives in
`openspec/changes/origami-mcp-bridge-v0/{proposal,design,tasks}.md`.

## Build

```bash
cd backend/go/mcp
go build
```

This produces an `mcp` binary in this directory. The repo's `.mcp.json`
references it by absolute path; rebuild after every code change.

## Tools exposed (v0)

| Tool | What it does |
|------|--------------|
| `origami.list_patches` | Discovers every JavaScript Patch in every open Origami Studio document; returns paths, declared input/output schema, and current source |
| `origami.generate_patch` | Calls the Python NIM worker (`backend/python/nim_worker.py`) to generate a complete patch from a natural-language prompt + io_spec; returns code + token telemetry |
| `origami.write_patch` | Atomically overwrites an existing patch file (backup first, temp+rename, mtime poll) so Origami's hot-reload picks up the change |

## How discovery works

1. `pgrep -x "Origami Studio"` to find the running PID
2. Walk `$TMPDIR` for entries matching `<UUID>-<PID>-<HEX>`
3. Skip `.diamond` bundles, skip dirs without `.js` files
4. Each surviving directory is one open document; each `.js` file is one
   JavaScript Patch

The hot-reload property (Origami auto-reads patch files on disk change)
is the load-bearing fact this whole bridge sits on. It was verified live
on 2026-04-13 by overwriting a default-template patch from a shell
`Write` and watching the canvas update in place.

## Smoke test

```bash
# Quick: tools/list handshake
printf '%s\n%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"smoke","version":"0.1.0"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  | ./mcp

# Full chain: generate via NIM, write into a real patch
python3 ../../python/mcp_smoketest.py
```

## Registering with Claude Code

The repo's `.mcp.json` is already configured for project scope. Just run
`claude` from the repo root and the server is auto-loaded. Verify with:

```bash
claude mcp get origami-mcp
```

## Safety guarantees

- Writes refuse non-existent files (no rogue creation)
- Writes refuse paths outside known Origami sibling-UUID directories
- Writes refuse if no Origami process is currently running
- Every overwrite is preceded by a backup at
  `~/Library/Caches/origami-mcp/backups/<doc_id>/<node>-<unix_nano>.js`
- Writes are atomic via temp+rename(2)

## Known limits (v0)

- Cannot create new patches in the canvas (Origami creates the `.js`
  files when you drag a JavaScript Patch from the patch library; we
  only fill them in)
- Cannot wire patches together — that needs the binary `.diamond/graph`
  plist parser (v1)
- Cannot manipulate non-JavaScript patches
- No fsnotify Watch tool yet (post-MVP)
- No Lua type-shape validator yet (post-MVP — relies on Origami's
  runtime errors + the backup safety net for v0)
