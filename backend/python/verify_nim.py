#!/usr/bin/env python3
"""Verify NIM Kimi K2.5 inference end-to-end.

Reads NIM_API_KEY from ../../.env.local, hits NVIDIA NIM's
OpenAI-compatible chat completions endpoint with the same model
default Kami uses (moonshotai/kimi-k2.5), and streams the response.

Exits 0 on success with the first ~200 chars of the completion.
Exits 1 on failure with the error body.

Usage:
    python3 backend/python/verify_nim.py
    python3 backend/python/verify_nim.py --model moonshotai/kimi-k2-instruct
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

NIM_URL = "https://integrate.api.nvidia.com/v1/chat/completions"
DEFAULT_MODEL = "moonshotai/kimi-k2.5"
DEFAULT_PROMPT = (
    "Write a one-line Origami Studio JavaScript Patch body that "
    "returns inputs.x clamped to [0, 1]. No markdown fences."
)


def load_api_key() -> str:
    env_path = Path(__file__).resolve().parents[2] / ".env.local"
    if not env_path.exists():
        sys.exit(f"error: {env_path} not found")
    for line in env_path.read_text().splitlines():
        if line.startswith("NIM_API_KEY="):
            value = line.split("=", 1)[1].strip().strip('"').strip("'")
            if value:
                return value
    sys.exit(f"error: NIM_API_KEY missing from {env_path}")


def stream_completion(api_key: str, model: str, prompt: str) -> int:
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": "You are a terse Origami Studio JavaScript Patch assistant."},
            {"role": "user", "content": prompt},
        ],
        "stream": True,
        "max_tokens": 1024,
        "temperature": 0.2,
    }
    request = urllib.request.Request(
        NIM_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "text/event-stream",
        },
        method="POST",
    )
    try:
        response = urllib.request.urlopen(request, timeout=60)
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")
        print(f"HTTP {err.code}: {body}", file=sys.stderr)
        return 1
    except urllib.error.URLError as err:
        print(f"URL error: {err}", file=sys.stderr)
        return 1

    content_parts: list[str] = []
    reasoning_parts: list[str] = []
    content_tokens = 0
    reasoning_tokens = 0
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
        choice = (chunk.get("choices") or [{}])[0] if chunk.get("choices") else {}
        delta = choice.get("delta") or {}
        token = delta.get("content") or ""
        reason = delta.get("reasoning") or ""
        if token:
            content_parts.append(token)
            content_tokens += 1
        if reason:
            reasoning_parts.append(reason)
            reasoning_tokens += 1

    completion = "".join(content_parts).strip()
    reasoning = "".join(reasoning_parts).strip()

    if not completion and not reasoning:
        print("error: empty completion + reasoning stream", file=sys.stderr)
        return 1
    if not completion:
        print(
            f"warn: model={model} produced reasoning ({reasoning_tokens} tokens) "
            f"but no content. raise max_tokens or pick a non-reasoning model.",
            file=sys.stderr,
        )
        preview = reasoning[:200].replace("\n", "\\n")
        print(f"REASONING_ONLY model={model} preview={preview!r}", file=sys.stderr)
        return 2

    preview = completion[:200].replace("\n", "\\n")
    print(
        f"OK model={model} content_tokens={content_tokens} "
        f"reasoning_tokens={reasoning_tokens} preview={preview!r}"
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--prompt", default=DEFAULT_PROMPT)
    args = parser.parse_args()

    api_key = load_api_key()
    return stream_completion(api_key, args.model, args.prompt)


if __name__ == "__main__":
    raise SystemExit(main())
