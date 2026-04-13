package main

import "context"

type Document struct {
	ID        string `json:"id"`
	Path      string `json:"path"`
	BundleDir string `json:"bundle_dir"`
	NodesDir  string `json:"nodes_dir"`
}

type CodeNode struct {
	ID         string   `json:"id"`
	DocID      string   `json:"doc_id"`
	Path       string   `json:"path"`
	Name       string   `json:"name"`
	Language   string   `json:"language"`
	IOSchemaIn []IOPort `json:"declared_inputs,omitempty"`
	IOSchemaOu []IOPort `json:"declared_outputs,omitempty"`
}

type IOPort struct {
	Name string `json:"name"`
	Type string `json:"type"`
}

type Event struct {
	Kind string   `json:"kind"`
	Node CodeNode `json:"node"`
}

type VisualToolAdapter interface {
	Name() string
	Discover(ctx context.Context) ([]Document, error)
	ListNodes(ctx context.Context, doc Document) ([]CodeNode, error)
	Read(ctx context.Context, node CodeNode) (string, error)
	Write(ctx context.Context, node CodeNode, code string) (backupPath string, err error)
	Watch(ctx context.Context) (<-chan Event, error)
}
