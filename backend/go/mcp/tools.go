package main

import (
	"context"
	"encoding/json"
	"errors"
)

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
	return nil, &rpcError{Code: errInternal, Message: errors.New("generate_patch not yet implemented (task 4 of 9)").Error()}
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
