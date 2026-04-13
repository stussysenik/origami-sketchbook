package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

const metaDelimiter = "\n---META---\n"

func nimWorkerPath() string {
	_, file, _, _ := runtime.Caller(0)
	return filepath.Join(filepath.Dir(file), "..", "..", "python", "nim_worker.py")
}

func (s *server) registerTools() {
	s.tools["origami.list_patches"] = toolHandler{
		def: toolDefinition{
			Name:        "origami.list_patches",
			Description: "Discover every JavaScript Patch across every open Origami Studio document and return its current source plus declared input/output schema.",
			InputSchema: map[string]any{
				"type":       "object",
				"properties": map[string]any{},
				"additionalProperties": false,
			},
		},
		handler: s.listPatchesHandler,
	}

	s.tools["origami.generate_patch"] = toolHandler{
		def: toolDefinition{
			Name:        "origami.generate_patch",
			Description: "Generate a complete Origami JavaScript Patch via Kimi K2.5 over NIM. Streams content tokens, returns the final source string after Lua type-shape validation.",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"prompt": map[string]any{
						"type":        "string",
						"description": "Natural language description of what the patch should compute.",
					},
					"io_spec": map[string]any{
						"type": "object",
						"properties": map[string]any{
							"inputs": map[string]any{
								"type": "array",
								"items": map[string]any{
									"type": "object",
									"properties": map[string]any{
										"name": map[string]any{"type": "string"},
										"type": map[string]any{"type": "string", "enum": []string{"NUMBER", "BOOLEAN", "COLOR", "STRING", "POINT2D", "POINT3D"}},
									},
									"required": []string{"name", "type"},
								},
							},
							"outputs": map[string]any{
								"type": "array",
								"items": map[string]any{
									"type": "object",
									"properties": map[string]any{
										"name": map[string]any{"type": "string"},
										"type": map[string]any{"type": "string", "enum": []string{"NUMBER", "BOOLEAN", "COLOR", "STRING", "POINT2D", "POINT3D"}},
									},
									"required": []string{"name", "type"},
								},
							},
						},
						"required": []string{"inputs", "outputs"},
					},
				},
				"required": []string{"prompt", "io_spec"},
			},
		},
		handler: s.generatePatchHandler,
	}

	s.tools["origami.write_patch"] = toolHandler{
		def: toolDefinition{
			Name:        "origami.write_patch",
			Description: "Atomically write JavaScript Patch source to a node previously returned by origami.list_patches. Backs up the existing content first; Origami hot-reloads the patch in place.",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"node_id": map[string]any{
						"type":        "string",
						"description": "Absolute file path returned as node_id by origami.list_patches.",
					},
					"code": map[string]any{
						"type":        "string",
						"description": "Validated JavaScript Patch source.",
					},
				},
				"required": []string{"node_id", "code"},
			},
		},
		handler: s.writePatchHandler,
	}

	// --- sketchbook.* tools (origami-sketchbook-v1-single-screen) ---------
	// These six handlers operate on prototypes/<name>/ — the sketchbook
	// platform's own content surface. They are unrelated to the origami.*
	// Studio-bridge tools above: different data, different responsibility,
	// same binary. See backend/go/mcp/tools_sketch.go.
	s.tools["sketchbook.create"] = toolHandler{def: sketchCreateTool(), handler: s.sketchCreateHandler}
	s.tools["sketchbook.list"] = toolHandler{def: sketchListTool(), handler: s.sketchListHandler}
	s.tools["sketchbook.open"] = toolHandler{def: sketchOpenTool(), handler: s.sketchOpenHandler}
	s.tools["sketchbook.update"] = toolHandler{def: sketchUpdateTool(), handler: s.sketchUpdateHandler}
	s.tools["sketchbook.annotate"] = toolHandler{def: sketchAnnotateTool(), handler: s.sketchAnnotateHandler}
	s.tools["sketchbook.resume"] = toolHandler{def: sketchResumeTool(), handler: s.sketchResumeHandler}
}

func (s *server) listPatchesHandler(ctx context.Context, args json.RawMessage) (any, *rpcError) {
	docs, err := s.adapter.Discover(ctx)
	if err != nil {
		return nil, &rpcError{Code: errAdapterFailed, Message: err.Error()}
	}
	all := []CodeNode{}
	for _, doc := range docs {
		nodes, err := s.adapter.ListNodes(ctx, doc)
		if err != nil {
			return nil, &rpcError{Code: errAdapterFailed, Message: err.Error()}
		}
		all = append(all, nodes...)
	}
	return map[string]any{"patches": all, "count": len(all)}, nil
}

func (s *server) generatePatchHandler(ctx context.Context, args json.RawMessage) (any, *rpcError) {
	var p struct {
		Prompt    string          `json:"prompt"`
		IOSpec    json.RawMessage `json:"io_spec"`
		Model     string          `json:"model,omitempty"`
		MaxTokens int             `json:"max_tokens,omitempty"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, &rpcError{Code: errInvalidParams, Message: err.Error()}
	}
	if p.Prompt == "" || len(p.IOSpec) == 0 {
		return nil, &rpcError{Code: errInvalidParams, Message: "prompt and io_spec are required"}
	}
	if p.MaxTokens == 0 {
		p.MaxTokens = 4000
	}

	reqJSON, err := json.Marshal(map[string]any{
		"prompt":     p.Prompt,
		"io_spec":    json.RawMessage(p.IOSpec),
		"model":      p.Model,
		"max_tokens": p.MaxTokens,
	})
	if err != nil {
		return nil, &rpcError{Code: errInternal, Message: err.Error()}
	}

	worker := nimWorkerPath()
	cmd := exec.CommandContext(ctx, "python3", worker)
	cmd.Stdin = bytes.NewReader(reqJSON)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	if err := cmd.Run(); err != nil {
		var exitErr *exec.ExitError
		if errors.As(err, &exitErr) {
			switch exitErr.ExitCode() {
			case 2:
				return nil, &rpcError{
					Code:    errReasoningOnly,
					Message: "NIM returned reasoning-only stream; raise max_tokens or pick a non-reasoning model",
					Data:    map[string]any{"stderr": stderr.String()},
				}
			default:
				return nil, &rpcError{
					Code:    errNIMUpstream,
					Message: fmt.Sprintf("nim_worker exited %d", exitErr.ExitCode()),
					Data:    map[string]any{"stderr": stderr.String()},
				}
			}
		}
		return nil, &rpcError{Code: errInternal, Message: err.Error()}
	}

	out := stdout.String()
	idx := strings.LastIndex(out, metaDelimiter)
	var code, metaRaw string
	if idx >= 0 {
		code = strings.TrimSpace(out[:idx])
		metaRaw = strings.TrimSpace(out[idx+len(metaDelimiter):])
	} else {
		code = strings.TrimSpace(out)
	}
	var meta map[string]any
	if metaRaw != "" {
		if err := json.Unmarshal([]byte(metaRaw), &meta); err != nil {
			s.logger.Printf("warn: meta unmarshal: %v", err)
		}
	}
	return map[string]any{
		"code": code,
		"meta": meta,
	}, nil
}

func (s *server) writePatchHandler(ctx context.Context, args json.RawMessage) (any, *rpcError) {
	var p struct {
		NodeID string `json:"node_id"`
		Code   string `json:"code"`
	}
	if err := json.Unmarshal(args, &p); err != nil {
		return nil, &rpcError{Code: errInvalidParams, Message: err.Error()}
	}
	if p.NodeID == "" || p.Code == "" {
		return nil, &rpcError{Code: errInvalidParams, Message: "node_id and code are required"}
	}
	docs, err := s.adapter.Discover(ctx)
	if err != nil {
		return nil, &rpcError{Code: errAdapterFailed, Message: err.Error()}
	}
	var match *CodeNode
	for _, doc := range docs {
		nodes, err := s.adapter.ListNodes(ctx, doc)
		if err != nil {
			return nil, &rpcError{Code: errAdapterFailed, Message: err.Error()}
		}
		for i := range nodes {
			if nodes[i].Path == p.NodeID {
				match = &nodes[i]
				break
			}
		}
		if match != nil {
			break
		}
	}
	if match == nil {
		return nil, &rpcError{Code: errValidationFailed, Message: "node_id not found among open Origami patches"}
	}
	backup, err := s.adapter.Write(ctx, *match, p.Code)
	if err != nil {
		return nil, &rpcError{Code: errAdapterFailed, Message: err.Error()}
	}
	return map[string]any{
		"ok":          true,
		"node_id":     match.Path,
		"backup_path": backup,
		"bytes":       len(p.Code),
	}, nil
}
