#!/usr/bin/env python3
"""soothe - choose one calming line and speak it in the pet's home.

Part of Keep's cloud cortex. Given a situation report (from interpret-behaviour)
it chooses ONE short, warm, honest line to say out loud to the pet, then
synthesizes speech with Qwen3-TTS (qwen3-tts-flash) on Qwen Cloud's NATIVE
endpoint. It prints the chosen line and the returned audio URL; the live app
streams that audio to the room's speaker.

The line is chosen locally from the situation (need/mood/urgency) so it stays
predictable and calming - Keep never invents a promise it can't keep, and it is
not a vet. Latency-critical crash/alarm are handled on-device, never here.

Stdlib only (urllib, json, os, sys). The API key is read from DASHSCOPE_API_KEY
and is never hardcoded. If unset, degrades honestly (prints the line it WOULD
say + a note, exits 0) - on-device the app can still speak via local Web Speech.

Usage:
    python scripts/soothe.py <pet-name> <situation.json|-> [voice]
    #  voice defaults to Cherry
"""
import os
import sys
import json
import urllib.request
import urllib.error

NATIVE = os.environ.get("DASHSCOPE_NATIVE_BASE", "https://dashscope-intl.aliyuncs.com/api/v1")
TTS_MODEL = os.environ.get("QWEN_TTS_MODEL", "qwen3-tts-flash")
KEY = os.environ.get("DASHSCOPE_API_KEY", "")


def choose_line(s, pet):
    p = pet or "you"
    need = (s.get("need") or "").lower()
    mood = (s.get("mood") or "").lower()
    try:
        u = int(s.get("urgency") or 0)
    except (TypeError, ValueError):
        u = 0
    if u >= 2:
        return "Easy now, %s. You're safe. I've let your person know, and they're checking in." % p
    if any(w in mood for w in ("lonel", "anx", "stress")) or any(w in need for w in ("compan", "alone", "reassur")):
        return "Hey %s, I'm right here with you. Settle in - your person will be home soon." % p
    if any(w in need for w in ("food", "hungr", "bowl", "water")):
        return "I know, %s. Mealtime's coming. Let's wait together - good %s." % (p, p)
    if any(w in need for w in ("out", "door", "walk", "bathroom", "outside")):
        return "I see you by the door, %s. Hang tight - someone will let you out soon." % p
    if any(w in mood for w in ("bore", "restless", "playful")) or "play" in need:
        return "Good %s. Let's take it easy for a bit - I'm keeping you company." % p
    return "You're alright, %s. I'm watching over you - nice and calm now." % p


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
    args = sys.argv[1:]
    if len(args) < 2:
        print("usage: python scripts/soothe.py <pet-name> <situation.json|-> [voice]", file=sys.stderr)
        return 2
    pet = args[0]
    try:
        situation = load_json_arg(args[1])
    except (OSError, ValueError) as e:
        print("could not read situation JSON: %s" % e, file=sys.stderr)
        return 2
    voice = args[2] if len(args) > 2 else "Cherry"
    line = choose_line(situation if isinstance(situation, dict) else {}, pet)

    if not KEY:
        print("Line: %s" % line)
        print("(audio URL: unavailable - DASHSCOPE_API_KEY is not set)")
        print("Qwen3-TTS is offline, so nothing was synthesized in the cloud. The")
        print("live app degrades honestly: on-device it can still speak this line")
        print("with the browser's local Web Speech voice.")
        return 0

    payload = {"model": TTS_MODEL, "input": {"text": line[:590], "voice": voice}}
    try:
        j = post(NATIVE + "/services/aigc/multimodal-generation/generation", payload)
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:200] if hasattr(e, "read") else ""
        print("TTS call failed (HTTP %s): %s" % (e.code, detail), file=sys.stderr)
        return 1
    except (urllib.error.URLError, OSError) as e:
        print("Could not reach Qwen Cloud: %s" % e, file=sys.stderr)
        return 1

    out = j.get("output") or {}
    audio = out.get("audio") or {}
    url = audio.get("url") or out.get("audio_url") or out.get("url")
    print(json.dumps({"line": line, "voice": voice, "audioUrl": url}, indent=2, ensure_ascii=False))
    if not url:
        print("(no audio URL in TTS response)", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
