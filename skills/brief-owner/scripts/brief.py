#!/usr/bin/env python3
"""brief-owner - the owner-facing voice: one-line alert + offline back-fill.

Part of Keep's cloud cortex. Calls Qwen3.7-max (qwen3.7-max) on Qwen Cloud
(DashScope International, OpenAI-compatible) to:
  1. compose ONE short owner alert in the shape:  <Pet> needs <need> - <why>
  2. (optional) if given a list of events the owner missed while offline,
     write a short plain-language back-fill summary of what happened.

Keep is warm, brief, and honest - it hedges and is not a vet.

Stdlib only (urllib, json, os, sys, datetime). The API key is read from
DASHSCOPE_API_KEY and is never hardcoded. If unset, the script degrades
honestly: it prints a local templated alert built straight from the situation
and exits 0 (exactly what the app falls back to on-device).

Usage:
    python scripts/brief.py <pet-name> <situation.json|-> [offline-events.json]
"""
import os
import sys
import json
import urllib.request
import urllib.error
from datetime import datetime

BASE = os.environ.get("DASHSCOPE_BASE_URL", "https://dashscope-intl.aliyuncs.com/compatible-mode/v1")
CHAT_MODEL = os.environ.get("QWEN_CHAT_MODEL", "qwen3.7-max")
KEY = os.environ.get("DASHSCOPE_API_KEY", "")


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
        return "- %s heard %s (%d%%)" % (fmt_ts(e.get("ts")), e.get("sound"), conf)
    if e.get("present"):
        return "- %s saw %s %s in %s" % (
            fmt_ts(e.get("ts")), e.get("petClass") or "pet",
            e.get("pose") or "", e.get("zone") or "room")
    return "- %s saw no pet in frame" % fmt_ts(e.get("ts"))


def local_alert(s, pet):
    need = s.get("need") or "nothing pressing"
    why = (s.get("why") or "").strip()
    base = "%s needs %s" % (pet, need)
    return "%s - %s" % (base, why) if why else base


def post(url, payload, timeout=30):
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST")
    req.add_header("Content-Type", "application/json")
    req.add_header("Authorization", "Bearer " + KEY)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def chat(system, user, max_tokens=220, temperature=0.5):
    payload = {"model": CHAT_MODEL,
               "messages": [{"role": "system", "content": system},
                            {"role": "user", "content": user}],
               "max_tokens": max_tokens, "temperature": temperature}
    j = post(BASE + "/chat/completions", payload)
    return (j["choices"][0]["message"]["content"] or "").strip()


def load_json_arg(arg):
    if arg == "-":
        return json.loads(sys.stdin.read())
    with open(arg, "r", encoding="utf-8") as f:
        return json.loads(f.read())


def main():
    args = sys.argv[1:]
    if len(args) < 2:
        print("usage: python scripts/brief.py <pet-name> <situation.json|-> [offline-events.json]", file=sys.stderr)
        return 2
    pet = args[0]
    try:
        situation = load_json_arg(args[1])
    except (OSError, ValueError) as e:
        print("could not read situation JSON: %s" % e, file=sys.stderr)
        return 2
    if not isinstance(situation, dict):
        situation = {}

    offline = []
    if len(args) > 2:
        try:
            offline = load_json_arg(args[2])
        except (OSError, ValueError) as e:
            print("could not read offline events: %s" % e, file=sys.stderr)
            return 2
        if isinstance(offline, dict):
            offline = offline.get("events", [])

    if not KEY:
        print(local_alert(situation, pet))
        if offline:
            print()
            print("While you were offline (local summary - cloud writer offline):")
            for e in offline:
                print(event_line(e))
        print()
        print("(DASHSCOPE_API_KEY is not set - Qwen3.7-max did not write this. The")
        print("live app degrades honestly to this local templated alert on-device.)")
        return 0

    sys_alert = ("You are Keep, the keeper watching %s. Write ONE line to the owner, "
                 "warm and factual, in exactly this shape: \"%s needs <need> - <one "
                 "short reason>\". No greeting, no emoji, no diagnosis (you are not a "
                 "vet). Ground it in the situation JSON." % (pet, pet))
    try:
        alert = chat(sys_alert, "Situation: %s" % json.dumps(situation, ensure_ascii=False),
                     max_tokens=90, temperature=0.4)
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:200] if hasattr(e, "read") else ""
        print("Owner-alert call failed (HTTP %s): %s" % (e.code, detail), file=sys.stderr)
        return 1
    except (urllib.error.URLError, OSError, KeyError, IndexError, TypeError) as e:
        print("Could not reach Qwen Cloud: %s" % e, file=sys.stderr)
        return 1

    print(alert)

    if offline:
        lines = "\n".join(event_line(e) for e in offline)
        sys_bf = ("You are Keep, watching %s. In 2-4 plain sentences, tell the owner "
                  "what happened while they were offline. Warm, honest, no diagnosis; "
                  "group similar events; note anything mildly unusual without alarm." % pet)
        try:
            summary = chat(sys_bf, "Events the owner missed:\n%s" % lines,
                           max_tokens=260, temperature=0.5)
            print()
            print("While you were offline:")
            print(summary)
        except (urllib.error.HTTPError, urllib.error.URLError, OSError, KeyError, IndexError, TypeError) as e:
            print("(back-fill summary unavailable: %s)" % e, file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
