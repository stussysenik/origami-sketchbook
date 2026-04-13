package main

import (
	"context"
	"errors"
	"log"
)

type origamiAdapter struct {
	logger *log.Logger
}

func NewOrigamiAdapter(logger *log.Logger) VisualToolAdapter {
	return &origamiAdapter{logger: logger}
}

func (a *origamiAdapter) Name() string { return "origami" }

func (a *origamiAdapter) Discover(ctx context.Context) ([]Document, error) {
	return nil, errors.New("not yet implemented")
}

func (a *origamiAdapter) ListNodes(ctx context.Context, doc Document) ([]CodeNode, error) {
	return nil, errors.New("not yet implemented")
}

func (a *origamiAdapter) Read(ctx context.Context, node CodeNode) (string, error) {
	return "", errors.New("not yet implemented")
}

func (a *origamiAdapter) Write(ctx context.Context, node CodeNode, code string) (string, error) {
	return "", errors.New("not yet implemented")
}

func (a *origamiAdapter) Watch(ctx context.Context) (<-chan Event, error) {
	return nil, errors.New("not yet implemented")
}
