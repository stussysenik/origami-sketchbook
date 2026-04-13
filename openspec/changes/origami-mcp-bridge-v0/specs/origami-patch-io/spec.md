## ADDED Requirements

### Requirement: External writes to Origami JS patch files hot-reload into the live canvas

When an external process overwrites a `.js` file inside an Origami document's
sibling-UUID temp directory (e.g.
`/var/folders/.../T/<UUID>/12149179912301724099.js`), Origami Studio SHALL
re-read the file and re-evaluate the corresponding JavaScript Patch in the
open canvas without any user action and without any IPC, accessibility, or
pasteboard interaction. This property is verified in task 1.2 and is
load-bearing for the entire bridge.

#### Scenario: Default-template patch overwritten with new behavior
- **GIVEN** Origami Studio has a document open with a JavaScript Patch whose
  source is the default `Output = Input` template
- **WHEN** an external process overwrites the patch's `.js` file with a
  source where `patch.evaluate` sets `outputs[0].value = inputs[0].value * 2`
- **THEN** within ~200ms the Origami patch editor displays the new source
- **AND** evaluating the patch with `Input = 5` produces `Output = 10`
- **AND** no user action is required to trigger the reload

#### Scenario: Multiple patches updated in the same document
- **GIVEN** Origami Studio has a document open with two JavaScript Patches
- **WHEN** both `.js` files are overwritten in succession
- **THEN** Origami reloads each patch's source independently
- **AND** neither reload disturbs the other patch's wires or position

### Requirement: Writes are atomic and never partially observed

The adapter SHALL write new patch content via temp-file plus `rename(2)` so
that Origami never observes a half-written file. This is required because
Origami's file watcher fires on write events, and a partially-flushed file
would either trigger a parse error or — worse — silently load a truncated
patch that runs but does the wrong thing.

#### Scenario: Atomic rename
- **WHEN** `OrigamiAdapter.Write(node, code)` is called
- **THEN** the adapter creates a sibling temp file (e.g.
  `<original>.tmp.<rand>`)
- **AND** writes `code` to the temp file in full
- **AND** calls `os.Rename(temp, original)` (atomic on APFS)
- **AND** the old file content is replaced in a single filesystem operation
  that Origami sees as one mtime change

### Requirement: Every write is preceded by a backup

Before any write, the adapter SHALL copy the existing file content to
`~/Library/Caches/origami-mcp/backups/<doc_id>/<node_id>-<unix_ts>.js`.
This makes every overwrite recoverable via a single shell `cp` and is
the primary safety net for "the agent generated bad code" cases.

#### Scenario: Backup before overwrite
- **GIVEN** the file at `node.path` contains `var patch = ...A...`
- **WHEN** `OrigamiAdapter.Write(node, "var patch = ...B...")` is called
- **THEN** a file at
  `~/Library/Caches/origami-mcp/backups/<doc_id>/<node_id>-<ts>.js`
  exists
- **AND** that backup file contains `var patch = ...A...`
- **AND** the backup is created BEFORE the temp+rename write begins

#### Scenario: Backup directory is created on first write
- **GIVEN** `~/Library/Caches/origami-mcp/backups/` does not yet exist
- **WHEN** the first write of the session is performed
- **THEN** the directory is created with `0700` permissions
- **AND** the backup is written into a `<doc_id>` subdirectory

### Requirement: Writes refuse paths outside known Origami sibling-UUID dirs

The adapter SHALL refuse to write to any path that is not an existing `*.js`
file inside a directory that is the sibling of a `.diamond` bundle returned
by the `Discover` step. This prevents the bridge from creating rogue files
in `/var/folders` or anywhere else, and ensures we cannot be tricked into
writing into a directory that Origami would not hot-reload from anyway.

#### Scenario: Write to non-existent file is rejected
- **WHEN** `OrigamiAdapter.Write(node, code)` is called with a `node.path`
  pointing at a file that does not exist
- **THEN** the call returns an error `path does not exist; refusing to
  create new files`
- **AND** no file is created on disk
- **AND** no backup is written

#### Scenario: Write to a file outside any known sibling-UUID dir is rejected
- **WHEN** `OrigamiAdapter.Write(node, code)` is called with a `node.path`
  that exists but whose parent directory is not the sibling of any
  currently-discovered `.diamond` bundle
- **THEN** the call returns an error `path is not inside an Origami
  sibling-UUID directory; refusing to write`
- **AND** no file is modified
