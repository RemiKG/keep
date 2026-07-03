---
name: brief-owner
description: Compose the owner-facing message with Qwen3.7-max — one short alert in the shape "<Pet> needs <need> — <why>", plus (optionally) a plain-language back-fill summary of the events the owner missed while offline. Warm, brief, honest; not a vet.
TRIGGER: Use when a situation report should reach the owner (urgency warrants a nudge) or when the owner comes back online and needs a digest of what they missed. It is the last step in the pipeline — the human-facing voice.
---

# brief-owner

**What it does.** Keep's "messenger." It writes the message the owner actually
reads: a single, calm alert line, and — if you pass the events they missed while
offline — a short plain-language back-fill of what happened. It stays warm and
factual, groups similar events, and never diagnoses illness.

**Inputs**
- `pet-name` (required).
- `situation.json` (required) — the JSON from `interpret-behaviour`, or `-` for
  stdin.
- `offline-events.json` (optional) — a JSON list of reflex events the owner
  missed; passing it triggers the back-fill summary.

**Output**
- Line 1: the alert, e.g. `Biscuit needs company — waited by the door for 20 min.`
- If offline events were given: a `While you were offline:` block of 2-4 plain
  sentences.

**Model & endpoint**
- Model: `qwen3.7-max`
- Endpoint: `POST https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions`
- Auth: `Authorization: Bearer $DASHSCOPE_API_KEY` (read from env, never hardcoded)

**Honest degradation.** If `DASHSCOPE_API_KEY` is unset it prints a LOCAL templated
alert built straight from the situation (and lists the missed events plainly),
then exits 0 — exactly what the app falls back to on-device.

## Usage
```bash
python scripts/brief.py "Biscuit" ./situation.json
python scripts/brief.py "Biscuit" ./situation.json ./offline-events.json
```

Mirrors the owner-facing use of `chatReply()` (`qwen3.7-max`) in `server/src/qwen.mjs`.
