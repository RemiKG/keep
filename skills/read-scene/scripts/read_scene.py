#!/usr/bin/env python3
"""read-scene - ground a face-blurred pet keyframe into one careful sentence.

Part of Keep's cloud cortex. Calls Qwen3-VL (qwen3-vl-plus) on Qwen Cloud
(DashScope International, OpenAI-compatible endpoint) to describe ONLY the pet -
posture, ears, tail, gaze, and any nearby bowl/door/window. It never describes
or identifies a person: on a home camera the pet is the subject and people stay
private (the app also blurs faces before a frame ever leaves the device).

Stdlib only (urllib, json, os, sys, base64) - no pip installs. The API key is
read from the DASHSCOPE_API_KEY env var and is never hardcoded. If that key is
unset the script degrades honestly: it prints a note and exits 0, because the
live app keeps working on-device without the cloud read.

Usage:
    python scripts/read_scene.py <image-path> [hint]
"""
import os
import sys
import json
import base64
import urllib.request
import urllib.error

BASE = os.environ.get("DASHSCOPE_BASE_URL", "https://dashscope-intl.aliyuncs.com/compatible-mode/v1")
VL_MODEL = os.environ.get("QWEN_VL_MODEL", "qwen3-vl-plus")
KEY = os.environ.get("DASHSCOPE_API_KEY", "")

MIME = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg",
        "webp": "image/webp", "gif": "image/gif", "bmp": "image/bmp"}


def data_url(path):
    ext = os.path.splitext(path)[1].lower().lstrip(".")
    with open(path, "rb") as f:
        raw = f.read()
    b64 = base64.b64encode(raw).decode("ascii")
    return "data:%s;base64,%s" % (MIME.get(ext, "image/jpeg"), b64)


def post(url, payload, timeout=30):
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST")
    req.add_header("Content-Type", "application/json")
    req.add_header("Authorization", "Bearer " + KEY)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main():
    if not KEY:
        print("DASHSCOPE_API_KEY is not set - Keep's cloud eye (Qwen3-VL) is offline.")
        print("Nothing was sent anywhere. The live app degrades honestly here: the")
        print("on-device perception + local rule-based read keep working without a")
        print("cloud scene read. Set an sk- key from Qwen Cloud to enable this helper.")
        return 0

    args = sys.argv[1:]
    if not args:
        print("usage: python scripts/read_scene.py <image-path> [hint]", file=sys.stderr)
        return 2
    img = args[0]
    hint = args[1] if len(args) > 1 else ""
    if not os.path.isfile(img):
        print("image not found: %s" % img, file=sys.stderr)
        return 2

    prompt = ("You observe a pet on a home camera. In ONE sentence, describe only "
              "the pet's posture, ears, tail, gaze, and any nearby bowl/door/window. "
              "%s Never describe or identify any person." % hint).strip()
    content = [{"type": "text", "text": prompt},
               {"type": "image_url", "image_url": {"url": data_url(img)}}]
    payload = {"model": VL_MODEL,
               "messages": [{"role": "user", "content": content}],
               "max_tokens": 160, "temperature": 0.2}

    try:
        j = post(BASE + "/chat/completions", payload)
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:200] if hasattr(e, "read") else ""
        print("Qwen3-VL call failed (HTTP %s): %s" % (e.code, detail), file=sys.stderr)
        return 1
    except (urllib.error.URLError, OSError) as e:
        print("Could not reach Qwen Cloud: %s" % e, file=sys.stderr)
        return 1

    text = ""
    try:
        text = (j["choices"][0]["message"]["content"] or "").strip()
    except (KeyError, IndexError, AttributeError, TypeError):
        pass
    if not text:
        print("Qwen3-VL returned no grounding.", file=sys.stderr)
        return 1
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
