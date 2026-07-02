#!/usr/bin/env python3
"""interpret-behaviour - turn reflex events into one honest situation report.

Part of Keep's cloud cortex. Calls Qwen3.7-plus (qwen3.7-plus) with JSON-object
structured output on Qwen Cloud (DashScope International, OpenAI-compatible) to
fuse a short stream of on-device reflex events (+ optional vision grounding)
into a single situation report:

    {"behaviour", "need", "mood", "urgency" 0-3, "confidence" 0-100, "why"}

Keep is NOT a vet. It hedges, prefers low urgency, and only raises urgency with
clear cross-modal/temporal evidence. Crash/alarm are latency-critical and are
handled ON-DEVICE - never here.

Stdlib only (urllib, json, os, sys, datetime). The API key is read from
DASHSCOPE_API_KEY and is never hardcoded. If unset, the script degrades honestly
(prints a note, exits 0) - the live app falls back to its local rule-based read.

Usage:
    python scripts/interpret.py <pet-name> <events.json|-> [grounding]
    #  events.json is a list of reflex events, or use - to read them from stdin
"""
import os
import sys
import json
import urllib.request
import urllib.error
from datetime import datetime

BASE = os.environ.get("DASHSCOPE_BASE_URL", "https://dashscope-intl.aliyuncs.com/compatible-mode/v1")
REPORT_MODEL = os.environ.get("QWEN_REPORT_MODEL", "qwen3.7-plus")
KEY = os.environ.get("DASHSCOPE_API_KEY", "")

SYS_REPORT = (
    "You are Keep - a careful, warm, HEDGING pet keeper. From a stream of "
    "on-device reflex events (and optional vision grounding), infer one honest "
    "situation report about the pet. You are NOT a vet: never diagnose illness "
    "- at most say \"seems off, and here's why\". Prefer low urgency; only raise "
    "it with clear cross-modal/temporal evidence. Return STRICT JSON only, with "
    "keys:\n"
    "{\"behaviour\": string, \"need\": string, \"mood\": string, "
    "\"urgency\": 0|1|2|3, \"confidence\": 0-100, \"why\": string}\n"
    "\"why\" must cite the concrete evidence (zone, sound, timing) in one short "
    "sentence."
)


def fmt_ts(ts):
    try:
        if isinstance(ts, (int, float)):
            return datetime.fromtimestamp(ts / 1000.0).strftime("%I:%M:%S %p")
        return str(ts)
    except Exception:
        return str(ts)


def event_line(e):
    if e.get("modality") == "audio":
        conf = round((e.get("audioConf") or 0) * 100)
        return "- %s HEARD %s (%d%%)" % (fmt_ts(e.get("ts")), e.get("sound"), conf)
    if e.get("present"):
        motion = float(e.get("motion") or 0)
        return "- %s SAW %s %s in %s (motion %.2f)" % (
            fmt_ts(e.get("ts")), e.get("petClass") or "pet", e.get("pose") or "",
            e.get("zone") or "room", motion)
    return "- %s SAW no pet in frame" % fmt_ts(e.get("ts"))


def clamp(n, lo, hi, default):
    try:
        return max(lo, min(hi, round(float(n))))
    except (TypeError, ValueError):
        return default


def parse_situation(raw):
    txt = str(raw).strip()
    if txt.startswith("```"):
        txt = txt.split("\n", 1)[-1]        # drop the ```json fence line
    txt = txt.replace("```", "").strip()
    start, end = txt.find("{"), txt.rfind("}")
    if start != -1 and end != -1:
        txt = txt[start:end + 1]
    o = json.loads(txt)
    return {
        "behaviour": str(o.get("behaviour") or "In the room")[:80],
        "need": str(o.get("need") or "Nothing pressing")[:80],
        "mood": str(o.get("mood") or "Calm")[:40],
        "urgency": clamp(o.get("urgency", 1), 0, 3, 1),
        "confidence": clamp(o.get("confidence", 60), 0, 100, 60),
        "why": str(o.get("why") or "")[:240],
    }


def post(url, payload, timeout=30):
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST")
    req.add_header("Content-Type", "application/json")
    req.add_header("Authorization", "Bearer " + KEY)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def load_json_arg(arg):
    if arg == "-":
        return json.loads(sys.stdin.read())
    with open(arg, "r", encoding="utf-8") as f:
        return json.loads(f.read())


def main():
    if not KEY:
        print("DASHSCOPE_API_KEY is not set - the cloud read (Qwen3.7-plus) is offline.")
        print("The live app degrades honestly here: it falls back to its local,")
        print("rule-based situation read on-device and clearly labels it as such.")
        print("Set an sk- key from Qwen Cloud to enable this structured read.")
        return 0

    args = sys.argv[1:]
    if len(args) < 2:
        print("usage: python scripts/interpret.py <pet-name> <events.json|-> [grounding]", file=sys.stderr)
        return 2
    pet = args[0]
    try:
        events = load_json_arg(args[1])
    except (OSError, ValueError) as e:
        print("could not read events JSON: %s" % e, file=sys.stderr)
        return 2
    if isinstance(events, dict):
        events = events.get("events", [])
    grounding = args[2] if len(args) > 2 else ""

    lines = "\n".join(event_line(e) for e in events) if events else "(no events)"
    user = "Pet: %s\nReflex events (oldest->newest):\n%s\n%sReturn ONLY the JSON." % (
        pet, lines, ("Vision grounding: %s\n" % grounding) if grounding else "")

    payload = {
        "model": REPORT_MODEL,
        "messages": [{"role": "system", "content": SYS_REPORT},
                     {"role": "user", "content": user}],
        "response_format": {"type": "json_object"},
        "max_tokens": 380, "temperature": 0.3,
    }
    try:
        j = post(BASE + "/chat/completions", payload)
        raw = j["choices"][0]["message"]["content"]
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:200] if hasattr(e, "read") else ""
        print("Situation-report call failed (HTTP %s): %s" % (e.code, detail), file=sys.stderr)
        return 1
    except (urllib.error.URLError, OSError) as e:
        print("Could not reach Qwen Cloud: %s" % e, file=sys.stderr)
        return 1
    except (KeyError, IndexError, TypeError):
        print("Unexpected response shape from Qwen3.7-plus.", file=sys.stderr)
        return 1

    try:
        situation = parse_situation(raw)
    except ValueError:
        print("Model did not return parseable JSON:\n%s" % raw, file=sys.stderr)
        return 1
    print(json.dumps(situation, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
