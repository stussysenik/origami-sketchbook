package main

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"os"
	"os/signal"
	"syscall"
)

const (
	serverName    = "origami-mcp"
	serverVersion = "0.1.0"
	mcpProtocol   = "2024-11-05"
)

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Result  any             `json:"result,omitempty"`
	Error   *rpcError       `json:"error,omitempty"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    any    `json:"data,omitempty"`
}

const (
	errParseError     = -32700
	errInvalidRequest = -32600
	errMethodNotFound = -32601
	errInvalidParams  = -32602
	errInternal       = -32603

	errValidationFailed = -32001
	errAdapterFailed    = -32002
	errNIMUpstream      = -32003
	errReasoningOnly    = -32004
)

type server struct {
	out     io.Writer
	logger  *log.Logger
	tools   map[string]toolHandler
	encMu   chan struct{}
	adapter VisualToolAdapter
}

type toolHandler struct {
	def     toolDefinition
	handler func(ctx context.Context, args json.RawMessage) (any, *rpcError)
}

type toolDefinition struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

func newServer(out io.Writer, logger *log.Logger) *server {
	s := &server{
		out:     out,
		logger:  logger,
		tools:   map[string]toolHandler{},
		encMu:   make(chan struct{}, 1),
		adapter: NewOrigamiAdapter(logger),
	}
	s.registerTools()
	return s
}

func (s *server) writeResponse(resp rpcResponse) {
	resp.JSONRPC = "2.0"
	s.encMu <- struct{}{}
	defer func() { <-s.encMu }()
	enc := json.NewEncoder(s.out)
	if err := enc.Encode(resp); err != nil {
		s.logger.Printf("encode response: %v", err)
	}
}

func (s *server) handle(ctx context.Context, req rpcRequest) {
	if req.JSONRPC != "2.0" {
		s.writeResponse(rpcResponse{ID: req.ID, Error: &rpcError{
			Code: errInvalidRequest, Message: "jsonrpc must be 2.0",
		}})
		return
	}

	switch req.Method {
	case "initialize":
		s.handleInitialize(req)
	case "notifications/initialized":
	case "tools/list":
		s.handleToolsList(req)
	case "tools/call":
		s.handleToolsCall(ctx, req)
	case "shutdown":
		s.writeResponse(rpcResponse{ID: req.ID, Result: map[string]any{}})
	default:
		if req.ID == nil {
			return
		}
		s.writeResponse(rpcResponse{ID: req.ID, Error: &rpcError{
			Code: errMethodNotFound, Message: "method not found", Data: req.Method,
		}})
	}
}

func (s *server) handleInitialize(req rpcRequest) {
	s.writeResponse(rpcResponse{
		ID: req.ID,
		Result: map[string]any{
			"protocolVersion": mcpProtocol,
			"serverInfo": map[string]any{
				"name":    serverName,
				"version": serverVersion,
			},
			"capabilities": map[string]any{
				"tools": map[string]any{"listChanged": false},
			},
		},
	})
}

func (s *server) handleToolsList(req rpcRequest) {
	defs := make([]toolDefinition, 0, len(s.tools))
	for _, t := range s.tools {
		defs = append(defs, t.def)
	}
	s.writeResponse(rpcResponse{
		ID:     req.ID,
		Result: map[string]any{"tools": defs},
	})
}

func (s *server) handleToolsCall(ctx context.Context, req rpcRequest) {
	var params struct {
		Name      string          `json:"name"`
		Arguments json.RawMessage `json:"arguments"`
	}
	if err := json.Unmarshal(req.Params, &params); err != nil {
		s.writeResponse(rpcResponse{ID: req.ID, Error: &rpcError{
			Code: errInvalidParams, Message: err.Error(),
		}})
		return
	}
	tool, ok := s.tools[params.Name]
	if !ok {
		s.writeResponse(rpcResponse{ID: req.ID, Error: &rpcError{
			Code: errMethodNotFound, Message: "tool not found", Data: params.Name,
		}})
		return
	}
	result, rpcErr := tool.handler(ctx, params.Arguments)
	if rpcErr != nil {
		s.writeResponse(rpcResponse{ID: req.ID, Error: rpcErr})
		return
	}
	s.writeResponse(rpcResponse{
		ID: req.ID,
		Result: map[string]any{
			"content": []map[string]any{
				{"type": "text", "text": jsonString(result)},
			},
		},
	})
}

func jsonString(v any) string {
	b, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return fmt.Sprintf("error: %v", err)
	}
	return string(b)
}

func (s *server) run(ctx context.Context, in io.Reader) error {
	scanner := bufio.NewScanner(in)
	scanner.Buffer(make([]byte, 1<<20), 1<<24)

	for scanner.Scan() {
		select {
		case <-ctx.Done():
			return ctx.Err()
		default:
		}
		line := scanner.Bytes()
		if len(line) == 0 {
			continue
		}
		var req rpcRequest
		if err := json.Unmarshal(line, &req); err != nil {
			s.writeResponse(rpcResponse{Error: &rpcError{
				Code: errParseError, Message: err.Error(),
			}})
			continue
		}
		s.handle(ctx, req)
	}
	return scanner.Err()
}

func main() {
	logger := log.New(os.Stderr, "[origami-mcp] ", log.LstdFlags|log.Lmsgprefix)
	logger.Printf("starting %s v%s (mcp protocol %s)", serverName, serverVersion, mcpProtocol)

	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancel()

	s := newServer(os.Stdout, logger)
	if err := s.run(ctx, os.Stdin); err != nil && err != io.EOF {
		logger.Printf("server exited with error: %v", err)
		os.Exit(1)
	}
	logger.Printf("clean shutdown")
}
