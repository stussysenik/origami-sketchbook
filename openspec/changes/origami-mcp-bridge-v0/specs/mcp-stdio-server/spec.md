## ADDED Requirements

### Requirement: Server speaks JSON-RPC 2.0 over line-delimited stdio

The Go MCP server SHALL read newline-delimited JSON-RPC 2.0 requests on
stdin and write newline-delimited JSON-RPC 2.0 responses on stdout. The
server SHALL NOT write any non-protocol output to stdout (logs go to
stderr) so that any MCP-conforming client can parse the stream without
synchronization tricks.

#### Scenario: tools/list request returns the registered tool catalog
- **WHEN** the client sends
  `{"jsonrpc":"2.0","id":1,"method":"tools/list"}` followed by `\n`
- **THEN** the server writes a single JSON-RPC response on stdout whose
  `result.tools` array contains entries for `origami.list_patches`,
  `origami.generate_patch`, and `origami.write_patch`
- **AND** each tool entry includes `name`, `description`, and
  `inputSchema` (a valid JSON Schema document)

#### Scenario: Logs do not pollute stdout
- **WHEN** the server logs a startup message or an error
- **THEN** the message is written to stderr only
- **AND** stdout receives only valid JSON-RPC frames

### Requirement: Server implements the MCP initialize handshake

The server SHALL respond to the MCP `initialize` method with a result
that declares its protocol version, server name, and supported
capabilities (`tools` capability with `listChanged: false`).

#### Scenario: Initialize handshake
- **WHEN** the client sends an `initialize` request with its supported
  protocol version
- **THEN** the server responds with
  `{result: {protocolVersion: "<version>", serverInfo: {name: "origami-mcp",
  version: "0.1.0"}, capabilities: {tools: {listChanged: false}}}}`
- **AND** subsequent `tools/list` and `tools/call` requests are accepted

### Requirement: tools/call dispatches to the registered handler and surfaces structured errors

The server SHALL look up the requested tool in its registry, invoke its
handler with the provided `arguments`, and return either a successful
`result` or a structured JSON-RPC error. Tool errors SHALL use distinct
error codes for "validation failed" (-32001), "adapter error" (-32002),
"NIM upstream error" (-32003), and "reasoning-only response" (-32004) so
the agent can react meaningfully.

#### Scenario: Successful tool call
- **WHEN** the client calls `tools/call` with
  `{"name": "origami.list_patches", "arguments": {}}`
- **THEN** the server invokes the registered handler
- **AND** returns `{result: {content: [...]}}` per the MCP spec

#### Scenario: Tool not found
- **WHEN** the client calls `tools/call` with an unknown tool name
- **THEN** the server returns JSON-RPC error `-32601 method not found`
  (per JSON-RPC convention) with the unknown tool name in `data`

#### Scenario: NIM reasoning-only stream surfaces as a typed error
- **WHEN** `origami.generate_patch` invokes the Python NIM worker and
  the worker exits with code 2 (reasoning-only)
- **THEN** the server returns JSON-RPC error `-32004 reasoning-only
  response from NIM`
- **AND** `error.data` includes the reasoning token count and a
  recommendation to raise `max_tokens` or pick a non-reasoning model

### Requirement: Server shuts down cleanly on stdin EOF

When the client closes its stdin (EOF on the server's stdin reader), the
server SHALL drain any in-flight tool calls, close the file watcher and
any subprocess handles, and exit with code 0.

#### Scenario: Clean shutdown on EOF
- **GIVEN** the server is running with one in-flight `origami.generate_patch`
  call streaming NIM tokens
- **WHEN** the client closes the stdin pipe
- **THEN** the server allows the in-flight call to complete
- **AND** then closes the fsnotify watcher
- **AND** then exits with code 0
- **AND** no orphan Python or Lua subprocesses remain
