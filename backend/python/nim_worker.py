#!/usr/bin/env python3
"""NIM streaming worker for the origami-mcp Go server.

Reads a JSON request from stdin, hits NVIDIA NIM with a Kimi K2.5
default, and streams the generated Origami JavaScript Patch source on
stdout. After the [DONE] marker (or transport close), emits a
`---META---` trailer line followed by a JSON object with token counts
and timing so the Go server can surface structured telemetry to the
agent.

Stdin schema:
    {
      "prompt": "...",
      "io_spec": {
        "inputs":  [{"name": "...", "type": "NUMBER"|...}, ...],
        "outputs": [{"name": "...", "type": "NUMBER"|...}, ...]
      },
      "model": "moonshotai/kimi-k2.5",   # optional
      "max_tokens": 4000                  # optional
    }

Exit codes:
    0  - real content streamed (token count > 0)
    1  - transport error (HTTP, URL, malformed JSON)
    2  - reasoning-only stream (raise max_tokens or change model)
"""

import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

NIM_URL = "https://integrate.api.nvidia.com/v1/chat/completions"
DEFAULT_MODEL = "moonshotai/kimi-k2.5"
DEFAULT_MAX_TOKENS = 4000
META_DELIMITER = "\n---META---\n"

ALLOWED_TYPES = {"NUMBER", "BOOLEAN", "COLOR", "STRING", "POINT2D", "POINT3D"}


def load_api_key() -> str:
    env_path = Path(__file__).resolve().parents[2] / ".env.local"
    if not env_path.exists():
        sys.exit(f"error: {env_path} not found")
    for line in env_path.read_text().splitlines():
        if line.startswith("NIM_API_KEY="):
            value = line.split("=", 1)[1].strip().strip('"').strip("'")
            if value:
                return value
    sys.exit("error: NIM_API_KEY missing from .env.local")


SYSTEM_PROMPT = """You generate Origami Studio JavaScript Patches.

The Origami Studio JavaScript Patch API is a constrained DSL. Every patch:

1. Starts by constructing the patch object:
       var patch = new Patch();

2. Optionally sets evaluation mode (default false):
       patch.alwaysNeedsToEvaluate = false;

3. Declares inputs as an array of PatchInput:
       patch.inputs = [
         new PatchInput("Name", types.NUMBER, defaultValue),
         ...
       ];

4. Declares outputs as an array of PatchOutput:
       patch.outputs = [
         new PatchOutput("Name", types.NUMBER),
         ...
       ];

5. Defines the evaluate function. Read inputs via
   `patch.inputs[index].value`, write outputs via
   `patch.outputs[index].value = ...`:
       patch.evaluate = function() {
         var x = patch.inputs[0].value;
         patch.outputs[0].value = x * 2;
       }

6. Returns the patch object on the last line:
       return patch;

Allowed type constants:
    types.NUMBER, types.BOOLEAN, types.COLOR,
    types.STRING, types.POINT2D, types.POINT3D

Hard rules:
- The runtime is JavaScriptCore. There is no `fetch`, no `XMLHttpRequest`,
  no `require`, no `import`, no `console`, no `setTimeout`, no Node APIs.
- The runtime is sandboxed: no file I/O, no networking.
- Use only `Math.*` and the patch DSL.
- Do NOT wrap the response in markdown code fences.
- Do NOT include explanations, headers, or trailing prose.
- Output the patch source ONLY, ready to write directly to a .js file.
- Match the requested input and output names + types EXACTLY.
"""


def build_user_prompt(prompt: str, io_spec: dict) -> str:
    inputs = io_spec.get("inputs", []) or []
    outputs = io_spec.get("outputs", []) or []
    bad = [
        p["type"]
        for p in (inputs + outputs)
        if p.get("type") not in ALLOWED_TYPES
    ]
    if bad:
        raise ValueError(f"unsupported io types: {sorted(set(bad))}")
    in_lines = "\n".join(
        f"  - {p['name']}: types.{p['type']}" for p in inputs
    ) or "  (none)"
    out_lines = "\n".join(
        f"  - {p['name']}: types.{p['type']}" for p in outputs
    ) or "  (none)"
    return (
        f"{prompt}\n\n"
        f"Required input ports (declare in this exact order):\n{in_lines}\n\n"
        f"Required output ports (declare in this exact order):\n{out_lines}\n\n"
        f"Generate the complete patch source now. Source only — no fences, no prose."
    )


def stream(api_key: str, request: dict) -> int:
    prompt = request.get("prompt") or ""
    io_spec = request.get("io_spec") or {}
    model = request.get("model") or DEFAULT_MODEL
    max_tokens = int(request.get("max_tokens") or DEFAULT_MAX_TOKENS)

    if not prompt:
        print("error: prompt is required", file=sys.stderr)
        return 1

    try:
        user_prompt = build_user_prompt(prompt, io_spec)
    except ValueError as e:
        print(f"error: {e}", file=sys.stderr)
        return 1

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
        "stream": True,
        "max_tokens": max_tokens,
        "temperature": 0.2,
    }
    req = urllib.request.Request(
        NIM_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "text/event-stream",
        },
        method="POST",
    )

    started = time.monotonic()
    try:
        response = urllib.request.urlopen(req, timeout=120)
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")
        print(f"HTTP {err.code}: {body}", file=sys.stderr)
        return 1
    except urllib.error.URLError as err:
        print(f"URL error: {err}", file=sys.stderr)
        return 1

    content_tokens = 0
    reasoning_tokens = 0
    content_chunks: list[str] = []

    for raw in response:
        line = raw.decode("utf-8", errors="replace").rstrip()
        if not line.startswith("data: "):
            continue
        data = line[len("data: "):]
        if data == "[DONE]":
            break
        try:
            chunk = json.loads(data)
        except json.JSONDecodeError:
            continue
        choices = chunk.get("choices") or []
        if not choices:
            continue
        delta = choices[0].get("delta") or {}
        token = delta.get("content") or ""
        reason = delta.get("reasoning") or ""
        if token:
            content_tokens += 1
            content_chunks.append(token)
            sys.stdout.write(token)
            sys.stdout.flush()
        if reason:
            reasoning_tokens += 1

    elapsed_ms = int((time.monotonic() - started) * 1000)
    full = "".join(content_chunks).strip()

    if not full and reasoning_tokens > 0:
        print(
            f"REASONING_ONLY reasoning_tokens={reasoning_tokens} "
            f"raise max_tokens or pick non-reasoning model",
            file=sys.stderr,
        )
        meta = {
            "ok": False,
            "reason": "reasoning_only",
            "content_tokens": 0,
            "reasoning_tokens": reasoning_tokens,
            "model": model,
            "elapsed_ms": elapsed_ms,
        }
        sys.stdout.write(META_DELIMITER + json.dumps(meta) + "\n")
        sys.stdout.flush()
        return 2

    if not full:
        print("error: empty content stream", file=sys.stderr)
        return 1

    meta = {
        "ok": True,
        "content_tokens": content_tokens,
        "reasoning_tokens": reasoning_tokens,
        "model": model,
        "elapsed_ms": elapsed_ms,
    }
    sys.stdout.write(META_DELIMITER + json.dumps(meta) + "\n")
    sys.stdout.flush()
    return 0


def main() -> int:
    try:
        request = json.load(sys.stdin)
    except json.JSONDecodeError as e:
        print(f"error: malformed json on stdin: {e}", file=sys.stderr)
        return 1
    api_key = load_api_key()
    return stream(api_key, request)


if __name__ == "__main__":
    raise SystemExit(main())
