package main

// tools_sketch.go — sketchbook.* MCP tool handlers
//
// Implements the six tool handlers declared in the change proposal
// `origami-sketchbook-v1-single-screen`:
//
//   sketchbook.create    scaffold a new sketch folder
//   sketchbook.list      enumerate all sketches sorted by recency
//   sketchbook.open      verify + return runtime URL (no cross-MCP call)
//   sketchbook.update    structured mutation with pre-mutation snapshot
//   sketchbook.annotate  append a dated line to notes.md
//   sketchbook.resume    read .mcp-state.json, delegate to sketchbook.open
//
// These handlers share the `main` package with tools.go and reuse the
// package-level atomicWrite() helper defined in adapter_origami.go.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strings"
	"time"
)

// --- Error codes (per specs/sketch-mcp-tools/spec.md) ---
const (
	errSketchExists        = -32010
	errSketchNotFound      = -32011
	errSketchOpUnknown     = -32012
	errSketchInvalidInput  = -32013
	errSketchFilesystem    = -32014
)

const (
	sketchSchemaVersion    = "origami-sketch/v1"
	historyRetentionDays   = 30
	defaultRuntimePort     = "5173"
	sketchOpenHintTemplate = "calling agent may invoke chrome-devtools-mcp.navigate_page with this URL"
)

var kebabCaseRE = regexp.MustCompile(`^[a-z0-9][a-z0-9-]*$`)

// --- Path helpers ---------------------------------------------------------

// projectRoot resolves to /Users/.../origami-playground regardless of which
// cwd the binary was launched from. Uses runtime.Caller so it works even
// after `go build ./...`; override with ORIGAMI_SKETCHBOOK_ROOT for testing.
func projectRoot() string {
	if v := os.Getenv("ORIGAMI_SKETCHBOOK_ROOT"); v != "" {
		return v
	}
	_, file, _, _ := runtime.Caller(0)
	return filepath.Clean(filepath.Join(filepath.Dir(file), "..", "..", ".."))
}

func prototypesDir() string {
	return filepath.Join(projectRoot(), "prototypes")
}

func mcpStateFile() string {
	return filepath.Join(projectRoot(), ".mcp-state.json")
}

func sketchDir(name string) string {
	return filepath.Join(prototypesDir(), name)
}

func sketchJSONPath(name string) string {
	return filepath.Join(sketchDir(name), "sketch.json")
}

func sketchNotesPath(name string) string {
	return filepath.Join(sketchDir(name), "notes.md")
}

func sketchPatchesDir(name string) string {
	return filepath.Join(sketchDir(name), "patches")
}

func sketchHistoryDir(name string) string {
	return filepath.Join(sketchDir(name), "history")
}

func runtimePort() string {
	if v := os.Getenv("ORIGAMI_SKETCHBOOK_PORT"); v != "" {
		return v
	}
	return defaultRuntimePort
}

func runtimeURL(name string) string {
	return fmt.Sprintf("http://127.0.0.1:%s/?sketch=%s", runtimePort(), name)
}

// --- Sketch I/O -----------------------------------------------------------

func readSketch(name string) (map[string]any, error) {
	raw, err := os.ReadFile(sketchJSONPath(name))
	if err != nil {
		return nil, err
	}
	var sketch map[string]any
	if err := json.Unmarshal(raw, &sketch); err != nil {
		return nil, fmt.Errorf("sketch.json parse: %w", err)
	}
	return sketch, nil
}

func marshalSketch(sketch map[string]any) ([]byte, error) {
	// 2-space indent per spec; JSON encoder does not escape HTML glyphs to
	// keep the file readable in diffs.
	var buf strings.Builder
	enc := json.NewEncoder(&buf)
	enc.SetIndent("", "  ")
	enc.SetEscapeHTML(false)
	if err := enc.Encode(sketch); err != nil {
		return nil, err
	}
	// Strip the trailing newline encoder adds after the object, then add
	// exactly one so the file ends with a newline.
	out := strings.TrimRight(buf.String(), "\n") + "\n"
	return []byte(out), nil
}

func writeSketch(name string, sketch map[string]any) error {
	data, err := marshalSketch(sketch)
	if err != nil {
		return err
	}
	return atomicWrite(sketchJSONPath(name), data)
}

func snapshotSketch(name string, sketch map[string]any) (string, error) {
	if err := os.MkdirAll(sketchHistoryDir(name), 0o700); err != nil {
		return "", err
	}
	ts := time.Now().UTC().Format("2006-01-02T15-04-05")
	// Ensure uniqueness if two snapshots land in the same second.
	snapPath := filepath.Join(sketchHistoryDir(name), ts+".json")
	for i := 1; ; i++ {
		if _, err := os.Stat(snapPath); errors.Is(err, os.ErrNotExist) {
			break
		}
		snapPath = filepath.Join(sketchHistoryDir(name), fmt.Sprintf("%s-%d.json", ts, i))
	}
	data, err := marshalSketch(sketch)
	if err != nil {
		return "", err
	}
	if err := atomicWrite(snapPath, data); err != nil {
		return "", err
	}
	return snapPath, nil
}

// Snapshot filename = "YYYY-MM-DDTHH-MM-SS.json" (or the same with a
// "-N" suffix to disambiguate within a single second). The first 19
// characters always parse as the creation timestamp.
func pruneHistory(name string) error {
	dir := sketchHistoryDir(name)
	entries, err := os.ReadDir(dir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return err
	}
	cutoff := time.Now().UTC().AddDate(0, 0, -historyRetentionDays)
	const stampLen = len("2006-01-02T15-04-05")
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		if len(e.Name()) < stampLen {
			continue
		}
		t, perr := time.Parse("2006-01-02T15-04-05", e.Name()[:stampLen])
		if perr != nil {
			continue
		}
		if t.Before(cutoff) {
			_ = os.Remove(filepath.Join(dir, e.Name()))
		}
	}
	return nil
}

// --- .mcp-state.json ------------------------------------------------------

type mcpState struct {
	LastSketch    string `json:"lastSketch"`
	LastSessionAt string `json:"lastSessionAt"`
	NextTODO      string `json:"nextTODO,omitempty"`
}

func readMCPState() (*mcpState, error) {
	raw, err := os.ReadFile(mcpStateFile())
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return &mcpState{}, nil
		}
		return nil, err
	}
	var st mcpState
	if err := json.Unmarshal(raw, &st); err != nil {
		return &mcpState{}, nil
	}
	return &st, nil
}

func updateMCPState(name string) error {
	st, err := readMCPState()
	if err != nil {
		return err
	}
	st.LastSketch = name
	st.LastSessionAt = time.Now().UTC().Format(time.RFC3339)
	data, err := json.MarshalIndent(st, "", "  ")
	if err != nil {
		return err
	}
	data = append(data, '\n')
	return atomicWrite(mcpStateFile(), data)
}

// --- Validation -----------------------------------------------------------

func validateKebab(name string) *rpcError {
	if !kebabCaseRE.MatchString(name) {
		return &rpcError{
			Code:    errSketchInvalidInput,
			Message: "sketch name must be kebab-case (lowercase letters, digits, hyphens)",
		}
	}
	return nil
}

func sketchExists(name string) bool {
	st, err := os.Stat(sketchJSONPath(name))
	return err == nil && !st.IsDir()
}

// --- Tool definitions -----------------------------------------------------

func sketchCreateTool() toolDefinition {
	return toolDefinition{
		Name:        "sketchbook.create",
		Description: "Scaffold a new sketchbook sketch under prototypes/<name>/. Creates sketch.json (origami-sketch/v1 schema), notes.md, patches/, and history/. Fails if the sketch already exists. After creation, the sketch is the new lastSketch in .mcp-state.json.",
		InputSchema: map[string]any{
			"type": "object",
			"properties": map[string]any{
				"name": map[string]any{
					"type":        "string",
					"description": "kebab-case sketch identifier, e.g. 'drag-snap-text'",
				},
				"goal": map[string]any{
					"type":        "string",
					"description": "Short designer-intent sentence. Stored as sketch.json.goal and as the first line of notes.md.",
				},
			},
			"required":             []string{"name", "goal"},
			"additionalProperties": false,
		},
	}
}

func sketchListTool() toolDefinition {
	return toolDefinition{
		Name:        "sketchbook.list",
		Description: "Enumerate every sketch under prototypes/. Returns an array of {name, goal, lastTouchedAt, patchCount, layerCount} sorted by lastTouchedAt descending.",
		InputSchema: map[string]any{
			"type":                 "object",
			"properties":           map[string]any{},
			"additionalProperties": false,
		},
	}
}

func sketchOpenTool() toolDefinition {
	return toolDefinition{
		Name:        "sketchbook.open",
		Description: "Verify a sketch exists, update .mcp-state.json lastSketch, and return {opened:false, url, hint}. Does NOT call chrome-devtools-mcp directly — cross-MCP orchestration is the caller's responsibility. The calling agent should read the hint and invoke chrome-devtools-mcp.navigate_page itself if it has that MCP registered.",
		InputSchema: map[string]any{
			"type": "object",
			"properties": map[string]any{
				"name": map[string]any{
					"type":        "string",
					"description": "kebab-case sketch identifier",
				},
			},
			"required":             []string{"name"},
			"additionalProperties": false,
		},
	}
}

func sketchUpdateTool() toolDefinition {
	return toolDefinition{
		Name:        "sketchbook.update",
		Description: "Apply a structured mutation to a sketch. Supported operations: add_layer, add_patch, wire, set_gesture, edit_patch_body. Every call (1) writes an immutable pre-mutation snapshot to history/YYYY-MM-DDTHH-MM-SS.json, (2) validates the payload, (3) applies the mutation atomically to sketch.json, (4) updates .mcp-state.json, (5) prunes history > 30 days. Returns {ok, snapshot, sketch}.",
		InputSchema: map[string]any{
			"type": "object",
			"properties": map[string]any{
				"name": map[string]any{
					"type":        "string",
					"description": "kebab-case sketch identifier",
				},
				"operation": map[string]any{
					"type": "string",
					"enum": []string{
						"add_layer", "add_patch", "wire", "set_gesture", "edit_patch_body",
					},
					"description": "which mutation to apply",
				},
				"payload": map[string]any{
					"type":        "object",
					"description": "operation-specific payload; shape varies per operation",
				},
			},
			"required":             []string{"name", "operation", "payload"},
			"additionalProperties": false,
		},
	}
}

func sketchAnnotateTool() toolDefinition {
	return toolDefinition{
		Name:        "sketchbook.annotate",
		Description: "Append a timestamped tuning note to prototypes/<name>/notes.md. Format: 'YYYY-MM-DD HH:MM — <note>' (UTC). Does NOT create a history snapshot — annotations are append-only. Updates .mcp-state.json.",
		InputSchema: map[string]any{
			"type": "object",
			"properties": map[string]any{
				"name": map[string]any{
					"type":        "string",
					"description": "kebab-case sketch identifier",
				},
				"note": map[string]any{
					"type":        "string",
					"description": "the annotation text (no newlines)",
				},
			},
			"required":             []string{"name", "note"},
			"additionalProperties": false,
		},
	}
}

func sketchResumeTool() toolDefinition {
	return toolDefinition{
		Name:        "sketchbook.resume",
		Description: "Read .mcp-state.json and delegate to sketchbook.open(lastSketch). If no prior session exists or the last sketch was deleted, return the current sketchbook.list() output plus a hint.",
		InputSchema: map[string]any{
			"type":                 "object",
			"properties":           map[string]any{},
			"additionalProperties": false,
		},
	}
}

// --- Handlers: sketchbook.create -----------------------------------------

func (s *server) sketchCreateHandler(ctx context.Context, args json.RawMessage) (any, *rpcError) {
	var p struct {
		Name string `json:"name"`
		Goal string `json:"goal"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, &rpcError{Code: errInvalidParams, Message: err.Error()}
	}
	if p.Name == "" || p.Goal == "" {
		return nil, &rpcError{Code: errInvalidParams, Message: "name and goal are required"}
	}
	if ve := validateKebab(p.Name); ve != nil {
		return nil, ve
	}
	if sketchExists(p.Name) {
		return nil, &rpcError{
			Code:    errSketchExists,
			Message: "sketch already exists; use sketchbook.update to modify it",
			Data:    map[string]any{"name": p.Name},
		}
	}
	// Make directories.
	if err := os.MkdirAll(sketchPatchesDir(p.Name), 0o755); err != nil {
		return nil, &rpcError{Code: errSketchFilesystem, Message: err.Error()}
	}
	if err := os.MkdirAll(sketchHistoryDir(p.Name), 0o755); err != nil {
		return nil, &rpcError{Code: errSketchFilesystem, Message: err.Error()}
	}
	// Build initial sketch.json.
	sketch := map[string]any{
		"schema":    sketchSchemaVersion,
		"name":      p.Name,
		"goal":      p.Goal,
		"createdAt": time.Now().UTC().Format(time.RFC3339),
		"layers":    []any{},
		"patches":   []any{},
		"wiring":    []any{},
		"gestures":  []any{},
	}
	if err := writeSketch(p.Name, sketch); err != nil {
		return nil, &rpcError{Code: errSketchFilesystem, Message: err.Error()}
	}
	// notes.md: first line is the goal.
	notes := p.Goal + "\n"
	if err := atomicWrite(sketchNotesPath(p.Name), []byte(notes)); err != nil {
		return nil, &rpcError{Code: errSketchFilesystem, Message: err.Error()}
	}
	if err := updateMCPState(p.Name); err != nil {
		s.logger.Printf("warn: mcp-state update after sketchbook.create: %v", err)
	}
	return map[string]any{
		"ok":     true,
		"name":   p.Name,
		"path":   "prototypes/" + p.Name,
		"schema": sketchSchemaVersion,
		"url":    runtimeURL(p.Name),
	}, nil
}

// --- Handlers: sketchbook.list -------------------------------------------

type sketchListEntry struct {
	Name          string `json:"name"`
	Goal          string `json:"goal"`
	LastTouchedAt string `json:"lastTouchedAt"`
	PatchCount    int    `json:"patchCount"`
	LayerCount    int    `json:"layerCount"`
}

func (s *server) sketchListHandler(ctx context.Context, args json.RawMessage) (any, *rpcError) {
	dir := prototypesDir()
	entries, err := os.ReadDir(dir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return map[string]any{"sketches": []sketchListEntry{}}, nil
		}
		return nil, &rpcError{Code: errSketchFilesystem, Message: err.Error()}
	}
	out := make([]sketchListEntry, 0, len(entries))
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		name := e.Name()
		js := sketchJSONPath(name)
		st, err := os.Stat(js)
		if err != nil {
			continue
		}
		sketch, err := readSketch(name)
		if err != nil {
			s.logger.Printf("warn: cannot read %s: %v", js, err)
			continue
		}
		goal, _ := sketch["goal"].(string)
		layers, _ := sketch["layers"].([]any)
		patches, _ := sketch["patches"].([]any)
		out = append(out, sketchListEntry{
			Name:          name,
			Goal:          goal,
			LastTouchedAt: st.ModTime().UTC().Format(time.RFC3339),
			PatchCount:    len(patches),
			LayerCount:    len(layers),
		})
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].LastTouchedAt > out[j].LastTouchedAt
	})
	return map[string]any{"sketches": out}, nil
}

// --- Handlers: sketchbook.open -------------------------------------------

func (s *server) sketchOpenHandler(ctx context.Context, args json.RawMessage) (any, *rpcError) {
	var p struct {
		Name string `json:"name"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, &rpcError{Code: errInvalidParams, Message: err.Error()}
	}
	if p.Name == "" {
		return nil, &rpcError{Code: errInvalidParams, Message: "name is required"}
	}
	if !sketchExists(p.Name) {
		return nil, &rpcError{
			Code:    errSketchNotFound,
			Message: "sketch not found: " + p.Name,
			Data:    map[string]any{"name": p.Name},
		}
	}
	if err := updateMCPState(p.Name); err != nil {
		s.logger.Printf("warn: mcp-state update after sketchbook.open: %v", err)
	}
	return map[string]any{
		"opened": false,
		"name":   p.Name,
		"url":    runtimeURL(p.Name),
		"hint":   sketchOpenHintTemplate,
	}, nil
}

// --- Handlers: sketchbook.update -----------------------------------------

var knownSketchOps = map[string]bool{
	"add_layer":       true,
	"add_patch":       true,
	"wire":            true,
	"set_gesture":     true,
	"edit_patch_body": true,
}

func (s *server) sketchUpdateHandler(ctx context.Context, args json.RawMessage) (any, *rpcError) {
	var p struct {
		Name      string          `json:"name"`
		Operation string          `json:"operation"`
		Payload   json.RawMessage `json:"payload"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, &rpcError{Code: errInvalidParams, Message: err.Error()}
	}
	if p.Name == "" || p.Operation == "" {
		return nil, &rpcError{Code: errInvalidParams, Message: "name and operation are required"}
	}
	// Validate the operation name BEFORE touching disk. Spec requires
	// "no snapshot is written" for unknown operations.
	if !knownSketchOps[p.Operation] {
		return nil, &rpcError{
			Code:    errSketchOpUnknown,
			Message: "unknown sketch operation: " + p.Operation,
		}
	}
	if !sketchExists(p.Name) {
		return nil, &rpcError{
			Code:    errSketchNotFound,
			Message: "sketch not found: " + p.Name,
		}
	}

	sketch, err := readSketch(p.Name)
	if err != nil {
		return nil, &rpcError{Code: errSketchFilesystem, Message: err.Error()}
	}

	// Snapshot BEFORE mutation (spec requirement). If the snapshot write
	// fails, bail out and leave the sketch untouched.
	snapPath, err := snapshotSketch(p.Name, sketch)
	if err != nil {
		return nil, &rpcError{Code: errSketchFilesystem, Message: "snapshot: " + err.Error()}
	}

	// Apply the mutation in memory. applySketchMutation may still reject
	// a malformed payload — in that case the snapshot is kept (the spec
	// only requires no-snapshot for UNKNOWN operation, not for invalid
	// payload of a known operation; the snapshot is cheap and is a useful
	// audit record of the attempted state).
	if rpcErr := applySketchMutation(p.Name, sketch, p.Operation, p.Payload); rpcErr != nil {
		return nil, rpcErr
	}

	// Persist atomically.
	if err := writeSketch(p.Name, sketch); err != nil {
		return nil, &rpcError{Code: errSketchFilesystem, Message: "write sketch: " + err.Error()}
	}

	// Prune old snapshots (best-effort).
	if perr := pruneHistory(p.Name); perr != nil {
		s.logger.Printf("warn: prune history for %s: %v", p.Name, perr)
	}

	if err := updateMCPState(p.Name); err != nil {
		s.logger.Printf("warn: mcp-state update after sketchbook.update: %v", err)
	}

	rel, _ := filepath.Rel(projectRoot(), snapPath)
	if rel == "" {
		rel = snapPath
	}
	return map[string]any{
		"ok":       true,
		"snapshot": rel,
		"sketch":   sketch,
	}, nil
}

func applySketchMutation(name string, sketch map[string]any, op string, payload json.RawMessage) *rpcError {
	switch op {
	case "add_layer":
		var layer map[string]any
		if err := json.Unmarshal(payload, &layer); err != nil {
			return &rpcError{Code: errInvalidParams, Message: "add_layer payload: " + err.Error()}
		}
		if id, _ := layer["id"].(string); id == "" {
			return &rpcError{Code: errInvalidParams, Message: "add_layer: id is required"}
		}
		if t, _ := layer["type"].(string); t != "text" && t != "rect" && t != "image" {
			return &rpcError{Code: errInvalidParams, Message: "add_layer: type must be text|rect|image"}
		}
		sketch["layers"] = append(asSlice(sketch["layers"]), layer)

	case "add_patch":
		var patch map[string]any
		if err := json.Unmarshal(payload, &patch); err != nil {
			return &rpcError{Code: errInvalidParams, Message: "add_patch payload: " + err.Error()}
		}
		id, _ := patch["id"].(string)
		src, _ := patch["source_file"].(string)
		if id == "" || src == "" {
			return &rpcError{Code: errInvalidParams, Message: "add_patch: id and source_file are required"}
		}
		// Copy the top-level patches/<src> to the sketch's patches/<src> if the
		// sketch does not yet have its own copy. Never symlink.
		sketchPatchPath := filepath.Join(sketchPatchesDir(name), src)
		if _, err := os.Stat(sketchPatchPath); errors.Is(err, os.ErrNotExist) {
			topPath := filepath.Join(projectRoot(), "patches", src)
			if _, terr := os.Stat(topPath); terr == nil {
				if data, rerr := os.ReadFile(topPath); rerr == nil {
					_ = os.MkdirAll(sketchPatchesDir(name), 0o755)
					_ = atomicWrite(sketchPatchPath, data)
				}
			} else {
				// Seed with an empty patch file the caller can edit via edit_patch_body.
				_ = os.MkdirAll(sketchPatchesDir(name), 0o755)
				_ = atomicWrite(sketchPatchPath, []byte("export default { evaluate({ inputs, outputs, state, feel }) {} };\n"))
			}
		}
		sketch["patches"] = append(asSlice(sketch["patches"]), patch)

	case "wire":
		var wire map[string]any
		if err := json.Unmarshal(payload, &wire); err != nil {
			return &rpcError{Code: errInvalidParams, Message: "wire payload: " + err.Error()}
		}
		from, _ := wire["from"].(string)
		to, _ := wire["to"].(string)
		if from == "" || to == "" {
			return &rpcError{Code: errInvalidParams, Message: "wire: from and to are required"}
		}
		sketch["wiring"] = append(asSlice(sketch["wiring"]), wire)

	case "set_gesture":
		var gesture map[string]any
		if err := json.Unmarshal(payload, &gesture); err != nil {
			return &rpcError{Code: errInvalidParams, Message: "set_gesture payload: " + err.Error()}
		}
		id, _ := gesture["id"].(string)
		gType, _ := gesture["type"].(string)
		target, _ := gesture["target"].(string)
		if id == "" || gType == "" || target == "" {
			return &rpcError{Code: errInvalidParams, Message: "set_gesture: id, type, target are required"}
		}
		allowed := map[string]bool{"pan": true, "pinch": true, "rotate": true, "tap": true, "long-press": true, "wheel": true}
		if !allowed[gType] {
			return &rpcError{Code: errInvalidParams, Message: "set_gesture: type must be one of pan|pinch|rotate|tap|long-press|wheel"}
		}
		// set_gesture = upsert by id.
		gestures := asSlice(sketch["gestures"])
		found := false
		for i, g := range gestures {
			if m, ok := g.(map[string]any); ok {
				if existingID, _ := m["id"].(string); existingID == id {
					gestures[i] = gesture
					found = true
					break
				}
			}
		}
		if !found {
			gestures = append(gestures, gesture)
		}
		sketch["gestures"] = gestures

	case "edit_patch_body":
		var body struct {
			ID     string `json:"id"`
			Source string `json:"source"`
		}
		if err := json.Unmarshal(payload, &body); err != nil {
			return &rpcError{Code: errInvalidParams, Message: "edit_patch_body payload: " + err.Error()}
		}
		if body.ID == "" || body.Source == "" {
			return &rpcError{Code: errInvalidParams, Message: "edit_patch_body: id and source are required"}
		}
		// Find the patch's source_file so we can write the file.
		patches := asSlice(sketch["patches"])
		var src string
		for _, pp := range patches {
			if m, ok := pp.(map[string]any); ok {
				if id, _ := m["id"].(string); id == body.ID {
					src, _ = m["source_file"].(string)
					break
				}
			}
		}
		if src == "" {
			return &rpcError{Code: errInvalidParams, Message: "edit_patch_body: patch id not found in sketch: " + body.ID}
		}
		target := filepath.Join(sketchPatchesDir(name), src)
		_ = os.MkdirAll(filepath.Dir(target), 0o755)
		if err := atomicWrite(target, []byte(body.Source)); err != nil {
			return &rpcError{Code: errSketchFilesystem, Message: "edit_patch_body write: " + err.Error()}
		}

	default:
		return &rpcError{
			Code:    errSketchOpUnknown,
			Message: "unknown sketch operation: " + op,
		}
	}
	return nil
}

func asSlice(v any) []any {
	if v == nil {
		return []any{}
	}
	s, ok := v.([]any)
	if !ok {
		return []any{}
	}
	return s
}

// --- Handlers: sketchbook.annotate ---------------------------------------

func (s *server) sketchAnnotateHandler(ctx context.Context, args json.RawMessage) (any, *rpcError) {
	var p struct {
		Name string `json:"name"`
		Note string `json:"note"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, &rpcError{Code: errInvalidParams, Message: err.Error()}
	}
	if p.Name == "" || p.Note == "" {
		return nil, &rpcError{Code: errInvalidParams, Message: "name and note are required"}
	}
	if !sketchExists(p.Name) {
		return nil, &rpcError{Code: errSketchNotFound, Message: "sketch not found: " + p.Name}
	}
	line := fmt.Sprintf("%s — %s\n",
		time.Now().UTC().Format("2006-01-02 15:04"),
		strings.ReplaceAll(p.Note, "\n", " "),
	)
	// Append-only: open with O_APPEND, not atomicWrite (which would truncate).
	f, err := os.OpenFile(sketchNotesPath(p.Name), os.O_WRONLY|os.O_APPEND|os.O_CREATE, 0o644)
	if err != nil {
		return nil, &rpcError{Code: errSketchFilesystem, Message: err.Error()}
	}
	defer f.Close()
	if _, err := f.WriteString(line); err != nil {
		return nil, &rpcError{Code: errSketchFilesystem, Message: err.Error()}
	}
	if err := updateMCPState(p.Name); err != nil {
		s.logger.Printf("warn: mcp-state update after sketchbook.annotate: %v", err)
	}
	return map[string]any{
		"ok":    true,
		"name":  p.Name,
		"line":  strings.TrimRight(line, "\n"),
	}, nil
}

// --- Handlers: sketchbook.resume -----------------------------------------

func (s *server) sketchResumeHandler(ctx context.Context, args json.RawMessage) (any, *rpcError) {
	st, err := readMCPState()
	if err != nil {
		return nil, &rpcError{Code: errSketchFilesystem, Message: err.Error()}
	}
	unwrapList := func(ctx context.Context) []sketchListEntry {
		res, rpcErr := s.sketchListHandler(ctx, nil)
		if rpcErr != nil {
			return []sketchListEntry{}
		}
		if m, ok := res.(map[string]any); ok {
			if arr, ok := m["sketches"].([]sketchListEntry); ok {
				return arr
			}
		}
		return []sketchListEntry{}
	}
	if st.LastSketch == "" {
		return map[string]any{
			"resumed":  false,
			"sketches": unwrapList(ctx),
			"hint":     "no prior session; pick a sketch with sketchbook.open(name)",
		}, nil
	}
	if !sketchExists(st.LastSketch) {
		return map[string]any{
			"resumed":  false,
			"error":    "last sketch " + st.LastSketch + " no longer exists",
			"sketches": unwrapList(ctx),
			"hint":     "pick a sketch with sketchbook.open(name)",
		}, nil
	}
	// Delegate to open, then annotate the result so callers can tell the
	// difference between a direct open and a resumed open.
	openArgs, _ := json.Marshal(map[string]string{"name": st.LastSketch})
	openResult, rpcErr := s.sketchOpenHandler(ctx, openArgs)
	if rpcErr != nil {
		return nil, rpcErr
	}
	if m, ok := openResult.(map[string]any); ok {
		m["resumed"] = true
		return m, nil
	}
	return openResult, nil
}
