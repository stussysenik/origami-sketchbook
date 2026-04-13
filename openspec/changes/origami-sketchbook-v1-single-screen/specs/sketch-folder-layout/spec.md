## ADDED Requirements

### Requirement: Each sketch is a self-contained folder under prototypes/

Every prototype SHALL live under `prototypes/<sketch-name>/` where
`<sketch-name>` is a kebab-case identifier (lowercase letters, digits,
hyphens). The folder SHALL contain at minimum a `sketch.json` file and
a `notes.md` file. The folder SHALL be self-contained: it has no state
outside its own directory and no reliance on global registries,
databases, or indices outside the project.

#### Scenario: sketchbook.create scaffolds a new sketch folder
- **WHEN** `sketchbook.create(name="drag-snap-text", goal="magnetic grid snap feel")` is invoked
- **THEN** `prototypes/drag-snap-text/` exists
- **AND** `prototypes/drag-snap-text/sketch.json` exists with `{ "schema": "origami-sketch/v1", "name": "drag-snap-text", "goal": "magnetic grid snap feel", "createdAt": <ISO-8601>, "layers": [], "patches": [], "wiring": [], "gestures": [] }`
- **AND** `prototypes/drag-snap-text/notes.md` exists and contains the goal as its first line
- **AND** `prototypes/drag-snap-text/patches/` directory exists (empty)
- **AND** no files outside `prototypes/drag-snap-text/` are modified

#### Scenario: sketch name must be kebab-case
- **WHEN** `sketchbook.create(name="Drag Snap Text", goal="...")` is invoked
- **THEN** the call returns a validation error with message `sketch name must be kebab-case (lowercase letters, digits, hyphens)`
- **AND** no folder is created

### Requirement: sketch.json conforms to schema origami-sketch/v1

`sketch.json` SHALL conform to the following top-level schema:

```
{
  "schema": "origami-sketch/v1",
  "name": string,
  "goal": string,
  "createdAt": ISO-8601 string,
  "layers": [
    {
      "id": string,
      "type": "text" | "rect" | "image",
      "x": number, "y": number, "w": number, "h": number,
      "text"?: string,
      "src"?: string
    }
  ],
  "patches": [
    { "id": string, "source_file": string }
  ],
  "wiring": [
    {
      "from": "patch-id.output-name" | "gesture-id",
      "to": "patch-id.input-name" | "layer-id.transform-field"
    }
  ],
  "gestures": [
    {
      "id": string,
      "type": "pan" | "pinch" | "rotate" | "tap" | "long-press" | "wheel",
      "target": "layer-id" | "root"
    }
  ]
}
```

The `schema` field SHALL always be present and SHALL always be the
literal string `"origami-sketch/v1"` for this change. Coordinate fields
(`x`, `y`, `w`, `h`) SHALL be normalized to the range `[0, 1]` relative
to the viewport.

#### Scenario: Runtime refuses to load unknown schema version
- **GIVEN** a `sketch.json` with `"schema": "origami-sketch/v2"`
- **WHEN** the runtime attempts to load the sketch
- **THEN** the runtime logs an error `unknown sketch schema version; expected origami-sketch/v1` to the browser console
- **AND** renders an empty canvas with an error banner
- **AND** no patches are evaluated

#### Scenario: sketch.json is pretty-printed with 2-space indent
- **WHEN** any `sketchbook.*` MCP tool writes `sketch.json`
- **THEN** the file is serialized with 2-space indentation (equivalent to `JSON.stringify(..., null, 2)`)
- **AND** diffs between sketch revisions are line-oriented and human-readable

### Requirement: Every sketch has a patches subdirectory

Each sketch SHALL have a `patches/` subdirectory under its folder
containing the JavaScript patch bodies referenced by entries in
`sketch.json.patches[].source_file`. Patch file names SHALL match
`source_file` values exactly. Patches SHALL be plain `.js` files, not
bundled or minified, and SHALL be loadable by the browser runtime via
a dynamic `import()`.

#### Scenario: Patch source_file resolves inside sketch
- **GIVEN** `sketch.json` contains `{"patches": [{"id": "drag", "source_file": "element-drag.js"}]}`
- **WHEN** the runtime loads the sketch
- **THEN** the runtime fetches `prototypes/<name>/patches/element-drag.js`
- **AND** if the file is missing, the runtime logs `patch source_file not found: element-drag.js` to console
- **AND** the sketch continues loading other patches that do exist

#### Scenario: Top-level patches/ are copied, not symlinked
- **GIVEN** the top-level `patches/element-drag.js` exists
- **WHEN** `sketchbook.update(name, "add_patch", {"id": "drag", "source_file": "element-drag.js"})` is called and the sketch does not yet have a `patches/element-drag.js` of its own
- **THEN** the tool copies (not symlinks) the top-level file into `prototypes/<name>/patches/element-drag.js`
- **AND** the sketch folder remains self-contained with no dangling symlinks

### Requirement: notes.md is an append-only tuning log

`prototypes/<name>/notes.md` SHALL be an append-only tuning log.
`sketchbook.annotate(name, note)` SHALL append a new line of the form
`YYYY-MM-DD HH:MM — <note>` at the end of the file. The tool SHALL NOT
rewrite or mutate earlier lines.

#### Scenario: Annotation appends without rewriting
- **GIVEN** `notes.md` ends with `2026-04-13 14:20 — first pass, feels too snappy`
- **WHEN** `sketchbook.annotate("drag-snap-text", "softened exponent 2.5→2.0")` is invoked at 14:31 UTC
- **THEN** the file has a new final line `2026-04-13 14:31 — softened exponent 2.5→2.0`
- **AND** the previous final line is preserved verbatim
- **AND** no earlier lines are modified

### Requirement: history/ directory holds auto-snapshots

Each sketch SHALL have a `history/` subdirectory where the MCP writes
an immutable snapshot of the sketch's `sketch.json` *before* every
`sketchbook.update` mutation. Snapshot filenames SHALL be
`YYYY-MM-DDTHH-MM-SS.json` (UTC). Snapshots older than 30 days SHALL be
pruned by the MCP on the next mutation after their expiry.

#### Scenario: Snapshot is written before mutation
- **GIVEN** `sketch.json` contains 3 layers and 2 patches
- **WHEN** `sketchbook.update(name, "add_layer", {...})` is called
- **THEN** `prototypes/<name>/history/YYYY-MM-DDTHH-MM-SS.json` is created with the *pre-mutation* `sketch.json` contents
- **AND** `sketch.json` is then updated with the new layer
- **AND** the snapshot file is created with a timestamp strictly before the updated `sketch.json` mtime

#### Scenario: Old snapshots are pruned on mutation
- **GIVEN** `history/` contains 40 snapshots, 15 of which have filenames corresponding to dates more than 30 days ago
- **WHEN** any `sketchbook.update` mutation is invoked
- **THEN** the 15 old snapshots are deleted
- **AND** the 25 recent snapshots plus the new pre-mutation snapshot remain

### Requirement: .mcp-state.json tracks session resume state

A file `.mcp-state.json` at the project root SHALL record
`{ lastSketch: string, lastSessionAt: ISO-8601 string, nextTODO?: string }`.
Every `sketchbook.*` tool that touches a sketch (create, open, update,
annotate) SHALL update `lastSketch` and `lastSessionAt`.
`sketchbook.resume()` SHALL read this file and open `lastSketch`.

#### Scenario: sketchbook.update updates resume state
- **WHEN** `sketchbook.update("drag-snap-text", ...)` is called at 14:22:00 UTC
- **THEN** `.mcp-state.json` contains `{"lastSketch": "drag-snap-text", "lastSessionAt": "2026-04-13T14:22:00Z"}`
- **AND** a subsequent `sketchbook.resume()` call opens `drag-snap-text`

#### Scenario: .mcp-state.json is gitignored
- **GIVEN** the project `.gitignore` is read
- **THEN** `.gitignore` contains the line `.mcp-state.json`
- **AND** `git status --short` never shows `.mcp-state.json` as untracked or modified
