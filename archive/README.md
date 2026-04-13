# archive/

Frozen legacy from the pre-sketchbook era of this repo.

Nothing in this directory is built, imported, or referenced by any live
code path. It exists as historical record only.

- `story_builder.origami` — a hand-authored JSON Origami Studio doc from
  an earlier Instagram Story Builder demo. The sketchbook uses
  `prototypes/<name>/sketch.json` instead.
- `backend-legacy/` — Go / Lua / Ruby / Python demo backend for the
  Instagram Story Builder, never wired to the live MCP server. The live
  server is `backend/go/mcp/` and the live Python workers are
  `backend/python/{nim_worker,mcp_smoketest,verify_nim}.py`.
- `docs-legacy/` — PLAN / ROADMAP / TECHSTACK / WORKFLOW / REFERENCE /
  start_backend.sh from the same era. Superseded by
  [`../VISION.md`](../VISION.md) and
  [`../openspec/changes/`](../openspec/changes/).

If you are looking for the **platform**, it is:

- `backend/go/mcp/` — the `origami-mcp` Go server
- `runtime/` — the browser runtime (added in
  `origami-sketchbook-v1-single-screen`)
- `openspec/changes/origami-sketchbook-v1-single-screen/` — the spec
- [`../VISION.md`](../VISION.md) — the durable north star
