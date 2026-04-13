## ADDED Requirements

### Requirement: NIM API key is loaded from local env file

The verification script SHALL read `NIM_API_KEY` from
`origami-playground/.env.local` and SHALL exit non-zero with a clear error
message if the file is missing or the key is empty. The script MUST NOT
echo the key value to stdout, stderr, or any log.

#### Scenario: Missing env file
- **WHEN** `.env.local` does not exist at the repo root
- **THEN** the script exits 1 with `error: <path> not found` on stderr
- **AND** no key value is printed

#### Scenario: Present env file with valid key
- **WHEN** `.env.local` contains a non-empty `NIM_API_KEY=...` line
- **THEN** the script proceeds to the streaming request
- **AND** the key is sent only via the `Authorization: Bearer` header

### Requirement: Verifier hits the NIM chat completions endpoint with the Kami default model

The verification script SHALL POST a streaming chat completion request to
`https://integrate.api.nvidia.com/v1/chat/completions` using
`moonshotai/kimi-k2.5` as the default model, mirroring `DEFAULT_MODEL` in
`Kami/Constants.swift`. The script SHALL accept a `--model` override so other
models in the Kami picker (Kimi K2 Thinking, Qwen3 Coder 480B, Llama 3.3 70B,
Nemotron Super 49B, GPT-OSS 120B) can be verified with the same harness.

#### Scenario: Default model invocation
- **WHEN** the script is invoked with no arguments
- **THEN** it sends `{"model": "moonshotai/kimi-k2.5", "stream": true, ...}`
- **AND** it streams the SSE response until `[DONE]` or transport close

#### Scenario: Override model via flag
- **WHEN** the script is invoked with `--model qwen/qwen3-coder-480b-a35b-instruct`
- **THEN** it sends that exact model identifier in the payload
- **AND** the rest of the request shape is unchanged

### Requirement: Verifier distinguishes content tokens from reasoning tokens

The verification script SHALL parse SSE deltas from the NIM response and
SHALL count `delta.content` tokens and `delta.reasoning` tokens separately.
The script SHALL surface a clear "reasoning only" warning when a stream
produces reasoning tokens but zero content tokens, because that signals
either an insufficient `max_tokens` budget for a reasoning model or a model
that needs a non-reasoning variant.

#### Scenario: Mixed content + reasoning stream (Kimi K2.5 default case)
- **WHEN** the stream returns N reasoning chunks followed by M content chunks
- **THEN** the script exits 0
- **AND** stdout includes `content_tokens=M reasoning_tokens=N`
- **AND** stdout includes a `preview=...` of the first 200 chars of content

#### Scenario: Reasoning-only stream (insufficient budget)
- **WHEN** the stream returns reasoning chunks but no content chunks
- **THEN** the script exits 2
- **AND** stderr explicitly says reasoning-only and recommends raising
  `max_tokens` or picking a non-reasoning model

#### Scenario: HTTP error from NIM
- **WHEN** NIM returns a non-2xx status (e.g. 401 invalid key, 429 quota)
- **THEN** the script exits 1
- **AND** stderr includes the HTTP code and the response body
