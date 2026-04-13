#!/usr/bin/env python3
"""Drive the origami-mcp Go server end-to-end the way an LLM agent would.

Spawns the MCP server, runs the full lifecycle:
    initialize → notifications/initialized → list_patches → generate_patch → write_patch

Reports each step's outcome and the final backup path. Use it as a smoke
test before exposing the server to a real MCP client.

Usage:
    python3 backend/python/mcp_smoketest.py "your prompt here"
    python3 backend/python/mcp_smoketest.py  # uses the default easeOutBack prompt
"""

import json
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SERVER = REPO / "backend" / "go" / "mcp" / "mcp"

DEFAULT_PROMPT = (
    "easeOutBack easing curve: clamp Input to [0,1], then return "
    "1 + 2.70158 * Math.pow(Input - 1, 3) + 1.70158 * Math.pow(Input - 1, 2)"
)


def send(proc: subprocess.Popen, payload: dict) -> dict | None:
    line = json.dumps(payload) + "\n"
    proc.stdin.write(line)
    proc.stdin.flush()
    if "id" not in payload:
        return None
    raw = proc.stdout.readline()
    if not raw:
        sys.exit("server closed pipe before response")
    return json.loads(raw)


def must_ok(label: str, resp: dict) -> dict:
    if "error" in resp and resp["error"]:
        sys.exit(f"{label} failed: {json.dumps(resp['error'], indent=2)}")
    return resp.get("result", {})


def extract_inner(result: dict) -> dict:
    content = result.get("content") or []
    if not content:
        return {}
    text = content[0].get("text") or ""
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return {"raw": text}


def main() -> int:
    prompt = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_PROMPT

    if not SERVER.exists():
        sys.exit(f"server binary not found: {SERVER}\nrun: cd backend/go/mcp && go build")

    print(f"[1/5] spawning {SERVER.name}")
    proc = subprocess.Popen(
        [str(SERVER)],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        bufsize=1,
    )

    try:
        print("[2/5] initialize handshake")
        resp = send(proc, {
            "jsonrpc": "2.0", "id": 1, "method": "initialize",
            "params": {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": {"name": "mcp-smoketest", "version": "0.1.0"},
            },
        })
        info = must_ok("initialize", resp)
        print(f"      server: {info['serverInfo']['name']} v{info['serverInfo']['version']}")
        send(proc, {"jsonrpc": "2.0", "method": "notifications/initialized"})

        print("[3/5] origami.list_patches")
        resp = send(proc, {
            "jsonrpc": "2.0", "id": 2, "method": "tools/call",
            "params": {"name": "origami.list_patches", "arguments": {}},
        })
        listed = extract_inner(must_ok("list_patches", resp))
        patches = listed.get("patches", [])
        print(f"      found {len(patches)} open patches")
        for p in patches:
            ins = ", ".join(f"{x['name']}:{x['type']}" for x in p.get("declared_inputs") or [])
            outs = ", ".join(f"{x['name']}:{x['type']}" for x in p.get("declared_outputs") or [])
            print(f"        - {p['name'][:60]!r}")
            print(f"          inputs=[{ins}] outputs=[{outs}]")

        target = next(
            (p for p in patches if "hot-reload" in p.get("name", "").lower()
             or "smoothstep" in p.get("name", "").lower()
             or "easeout" in p.get("name", "").lower()
             or "sigmoid" in p.get("name", "").lower()
             or len(p.get("declared_inputs") or []) == 1),
            None,
        )
        if target is None:
            sys.exit("no single-input patch found to overwrite. Open one in Origami first.")
        print(f"      target node_id: {Path(target['path']).name}")

        print(f"[4/5] origami.generate_patch (prompt: {prompt[:60]}...)")
        resp = send(proc, {
            "jsonrpc": "2.0", "id": 3, "method": "tools/call",
            "params": {
                "name": "origami.generate_patch",
                "arguments": {
                    "prompt": prompt,
                    "io_spec": {
                        "inputs": [{"name": "Input", "type": "NUMBER"}],
                        "outputs": [{"name": "Output", "type": "NUMBER"}],
                    },
                    "max_tokens": 4000,
                },
            },
        })
        gen = extract_inner(must_ok("generate_patch", resp))
        code = gen.get("code", "")
        meta = gen.get("meta") or {}
        if not code:
            sys.exit(f"generate_patch returned empty code: {gen}")
        print(f"      generated {len(code)} bytes via {meta.get('model')} "
              f"in {meta.get('elapsed_ms')}ms "
              f"(content={meta.get('content_tokens')} reasoning={meta.get('reasoning_tokens')})")
        print("      ── generated code ──")
        for line in code.splitlines():
            print(f"      | {line}")
        print("      ────────────────────")

        print(f"[5/5] origami.write_patch → {Path(target['path']).name}")
        resp = send(proc, {
            "jsonrpc": "2.0", "id": 4, "method": "tools/call",
            "params": {
                "name": "origami.write_patch",
                "arguments": {"node_id": target["path"], "code": code},
            },
        })
        written = extract_inner(must_ok("write_patch", resp))
        print(f"      ok={written.get('ok')} bytes={written.get('bytes')}")
        print(f"      backup: {written.get('backup_path')}")

        send(proc, {"jsonrpc": "2.0", "id": 99, "method": "shutdown"})
        proc.stdin.close()
        proc.wait(timeout=5)

        print()
        print("✅ FULL CHAIN OK — go look at Origami's patch editor.")
        print("   The target patch should now contain the generated code")
        print("   and Origami should have hot-reloaded its evaluation.")
        return 0
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=2)


if __name__ == "__main__":
    raise SystemExit(main())
