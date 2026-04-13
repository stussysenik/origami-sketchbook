## ADDED Requirements

### Requirement: Six new MCP tools registered on the existing Go origami-mcp server

The Go `origami-mcp` server at `backend/go/mcp/` SHALL register six
new tools in its tool registry alongside the existing
`origami.list_patches`, `origami.generate_patch`, and
`origami.write_patch` tools. All six new tools SHALL be implemented as
Go handler functions in a new file `backend/go/mcp/tools_sketch.go`
and registered from the existing `tools.go` `registerTools()` method.
The change SHALL NOT spawn a second MCP server process and SHALL NOT
introduce a new language to the stack.

#### Scenario: tools/list returns the full tool catalog
- **WHEN** a client sends `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`
- **THEN** the response `result.tools` array contains at least 9 entries: `origami.list_patches`, `origami.generate_patch`, `origami.write_patch`, `sketchbook.create`, `sketchbook.list`, `sketchbook.open`, `sketchbook.update`, `sketchbook.annotate`, `sketchbook.resume`
- **AND** each new tool entry has `name`, `description`, and `inputSchema` fields that conform to the MCP spec

### Requirement: sketchbook.create scaffolds a new sketch

`sketchbook.create(name, goal)` SHALL scaffold a new sketch folder with
initial `sketch.json`, `notes.md`, empty `patches/` directory, and
empty `history/` directory. It SHALL return an error if a sketch with
the same name already exists. It SHALL NOT overwrite existing
sketches.

#### Scenario: First create succeeds
- **GIVEN** `prototypes/drag-snap-text/` does not exist
- **WHEN** `sketchbook.create("drag-snap-text", "test magnetic grid feel")` is called
- **THEN** the call succeeds
- **AND** the response includes `{path: "prototypes/drag-snap-text", schema: "origami-sketch/v1"}`
- **AND** `.mcp-state.json` is updated with `lastSketch: "drag-snap-text"`

#### Scenario: Duplicate create returns error
- **GIVEN** `prototypes/drag-snap-text/` already exists
- **WHEN** `sketchbook.create("drag-snap-text", "...")` is called again
- **THEN** the call returns an MCP error with code `-32010` and message `sketch already exists; use sketchbook.update to modify it`
- **AND** no files are modified

### Requirement: sketchbook.list returns all sketches sorted by recency

`sketchbook.list()` SHALL return all sketches under `prototypes/` as an
array of `{name, goal, lastTouchedAt, patchCount, layerCount}` objects
sorted by `lastTouchedAt` descending. `lastTouchedAt` SHALL be the
mtime of the sketch's `sketch.json`.

#### Scenario: Empty prototypes directory
- **GIVEN** `prototypes/` is empty or does not exist
- **WHEN** `sketchbook.list()` is called
- **THEN** the response is `{sketches: []}`
- **AND** no error is raised

#### Scenario: Two sketches sorted by recency
- **GIVEN** `prototypes/drag-snap-text/sketch.json` has mtime 14:30
- **AND** `prototypes/pull-refresh/sketch.json` has mtime 14:25
- **WHEN** `sketchbook.list()` is called
- **THEN** the response `sketches[0].name` equals `"drag-snap-text"`
- **AND** the response `sketches[1].name` equals `"pull-refresh"`

### Requirement: sketchbook.open returns runtime URL without direct cross-MCP calls

`sketchbook.open(name)` SHALL verify the sketch exists, update
`.mcp-state.json` to set `lastSketch` and `lastSessionAt`, and return
the runtime URL for the sketch. The tool SHALL NOT attempt to call
other MCP servers directly (including `chrome-devtools-mcp`) —
cross-MCP orchestration is the responsibility of the calling agent.
The response SHALL include a hint instructing the calling agent to
navigate via `chrome-devtools-mcp.navigate_page` if it is registered
in the session.

#### Scenario: Sketch exists
- **GIVEN** `prototypes/drag-snap-text/` exists
- **WHEN** `sketchbook.open("drag-snap-text")` is called
- **THEN** `.mcp-state.json` is updated with `lastSketch: "drag-snap-text"` and `lastSessionAt: <now>`
- **AND** the tool returns `{opened: false, url: "http://127.0.0.1:5173/?sketch=drag-snap-text", hint: "calling agent may invoke chrome-devtools-mcp.navigate_page with this URL"}`

#### Scenario: Calling agent follows hint when Chrome DevTools MCP is registered
- **GIVEN** the calling agent has both `origami-mcp` and `chrome-devtools-mcp` registered
- **AND** `sketchbook.open("drag-snap-text")` has returned the response from the scenario above
- **WHEN** the calling agent reads the `hint` field
- **THEN** the calling agent invokes `chrome-devtools-mcp.navigate_page({url: "http://127.0.0.1:5173/?sketch=drag-snap-text"})`
- **AND** the browser shows the sketch
- **AND** neither MCP server talked to the other — the orchestration happened in the agent

#### Scenario: Sketch does not exist
- **WHEN** `sketchbook.open("no-such-sketch")` is called
- **THEN** the tool returns an MCP error with code `-32011` and message `sketch not found: no-such-sketch`
- **AND** `.mcp-state.json` is NOT modified

### Requirement: sketchbook.update applies structured mutations atomically

`sketchbook.update(name, operation, payload)` SHALL apply a structured
mutation to a sketch. Supported operations: `add_layer`, `add_patch`,
`wire`, `set_gesture`, `edit_patch_body`. Every call SHALL:

1. Write an immutable snapshot to `history/YYYY-MM-DDTHH-MM-SS.json`
   *before* mutating the sketch
2. Validate the payload against the operation's schema
3. Apply the mutation atomically via tempfile + rename for
   `sketch.json`
4. Update `.mcp-state.json`
5. Return `{ok: true, snapshot: "<snapshot-path>"}`

#### Scenario: add_layer mutation
- **GIVEN** a sketch with zero layers
- **WHEN** `sketchbook.update("drag-snap-text", "add_layer", {"id": "textLayer", "type": "text", "x": 0.5, "y": 0.3, "w": 0.8, "h": 0.1, "text": "YOUR STATEMENT"})` is called
- **THEN** a snapshot file `prototypes/drag-snap-text/history/YYYY-MM-DDTHH-MM-SS.json` is created with the pre-mutation `sketch.json`
- **AND** `sketch.json` now has one entry in `layers` matching the payload
- **AND** the response is `{ok: true, snapshot: "prototypes/drag-snap-text/history/YYYY-MM-DDTHH-MM-SS.json"}`

#### Scenario: wire mutation
- **GIVEN** a sketch with a patch `drag` and a layer `textLayer`
- **WHEN** `sketchbook.update(name, "wire", {"from": "drag.outputs.x", "to": "textLayer.transform.x"})` is called
- **THEN** a snapshot is written
- **AND** `sketch.json.wiring` gains the new wire
- **AND** the runtime, if loaded, hot-reloads via Vite HMR and picks up the new wiring on the next frame

#### Scenario: Unknown operation rejected
- **WHEN** `sketchbook.update("drag-snap-text", "delete_the_universe", {})` is called
- **THEN** the tool returns an MCP error with code `-32012` and message `unknown sketch operation: delete_the_universe`
- **AND** no snapshot is written
- **AND** no mutation is applied

#### Scenario: Atomic failure leaves sketch intact
- **GIVEN** a valid sketch
- **WHEN** `sketchbook.update` fails mid-write due to a disk error after the snapshot is written
- **THEN** `sketch.json` still contains the pre-mutation content (atomic rename guarantee)
- **AND** the snapshot file exists and matches the pre-mutation content
- **AND** the response includes an error describing the underlying failure

### Requirement: sketchbook.annotate appends to notes.md

`sketchbook.annotate(name, note)` SHALL append a line to
`prototypes/<name>/notes.md` in the form `YYYY-MM-DD HH:MM — <note>`
(UTC). The tool SHALL NOT rewrite earlier lines. The tool SHALL NOT
create a history snapshot (annotations are cheap and append-only).

#### Scenario: Append preserves prior lines
- **GIVEN** `notes.md` contains 5 lines of prior history
- **WHEN** `sketchbook.annotate("drag-snap-text", "tuned radius 14→12")` is called at 14:31 UTC
- **THEN** `notes.md` has 6 lines
- **AND** the 6th line matches `2026-04-13 14:31 — tuned radius 14→12`
- **AND** lines 1 through 5 are byte-identical to before

#### Scenario: Annotate updates resume state
- **WHEN** `sketchbook.annotate("drag-snap-text", "...")` is called
- **THEN** `.mcp-state.json` is updated with `lastSketch: "drag-snap-text"` and current `lastSessionAt`

### Requirement: sketchbook.resume delegates to the last-touched sketch

`sketchbook.resume()` SHALL read `.mcp-state.json`, extract `lastSketch`,
and delegate to `sketchbook.open(lastSketch)`. If `.mcp-state.json` does
not exist or has no `lastSketch` field, the tool SHALL return the
output of `sketchbook.list()` with a hint to pick one.

#### Scenario: Resume with prior state
- **GIVEN** `.mcp-state.json` contains `{"lastSketch": "drag-snap-text", "lastSessionAt": "2026-04-12T16:00:00Z"}`
- **AND** `prototypes/drag-snap-text/` exists
- **WHEN** `sketchbook.resume()` is called
- **THEN** the tool delegates to `sketchbook.open("drag-snap-text")`
- **AND** returns the result of that delegation

#### Scenario: Resume with no prior state
- **GIVEN** `.mcp-state.json` does not exist
- **WHEN** `sketchbook.resume()` is called
- **THEN** the tool returns `{resumed: false, sketches: [...all sketches...], hint: "no prior session; pick a sketch with sketchbook.open(name)"}`

#### Scenario: Resume with stale lastSketch
- **GIVEN** `.mcp-state.json` has `lastSketch: "drag-snap-text"`
- **AND** `prototypes/drag-snap-text/` no longer exists
- **WHEN** `sketchbook.resume()` is called
- **THEN** the tool returns `{resumed: false, error: "last sketch drag-snap-text no longer exists", sketches: [...], hint: "pick a sketch with sketchbook.open(name)"}`
- **AND** `.mcp-state.json` is NOT modified
