---
name: read-scene
description: Ground one face-blurred pet keyframe into a single careful sentence — the pet's posture, ears, tail, gaze, and any nearby bowl/door/window — using Qwen3-VL. Never describes or identifies people.
TRIGGER: Use when a reflex event points at a saved keyframe and you want a concrete visual read of the pet before interpreting behaviour. One image in, one grounded sentence out. Skip it when no frame is available or the pet isn't in view.
---

# read-scene

**What it does.** Keep's "eye." It sends one face-blurred keyframe to Qwen's
vision model and asks for a single, concrete sentence about the pet only —
posture, ears, tail, gaze, and any nearby bowl, door, or window. It is a
description, not a judgement: behaviour is inferred later by `interpret-behaviour`.

**Privacy.** On a home camera the pet is the subject and people are not. Faces
are blurred on-device before any frame leaves, and the prompt hard-forbids
describing or identifying a person.

**Inputs**
- `image-path` (required) — a face-blurred keyframe (png / jpg / webp).
- `hint` (optional) — a short nudge, e.g. `"near the back door"`.

**Output**
- One sentence to stdout, ready to pass to `interpret-behaviour` as grounding.

**Model & endpoint**
- Model: `qwen3-vl-plus`
- Endpoint: `POST https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions`
  (the image is sent inline as a base64 `data:` URL in an `image_url` content part)
- Auth: `Authorization: Bearer $DASHSCOPE_API_KEY` (an `sk-` key, read from the
  env var, never hardcoded)

**Honest degradation.** If `DASHSCOPE_API_KEY` is unset the script prints a clear
note and exits 0 — nothing is sent. The live app keeps working on-device (local
perception + rule-based read); it never fakes a cloud answer.

## Usage
```bash
export DASHSCOPE_API_KEY=sk-...            # server-side only; the browser never sees it
python scripts/read_scene.py ./keyframe.jpg
python scripts/read_scene.py ./keyframe.jpg "just after a doorbell"
```

Mirrors `groundKeyframe()` in `server/src/qwen.mjs`, which the live product uses.
