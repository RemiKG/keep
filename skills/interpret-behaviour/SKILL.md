---
name: interpret-behaviour
description: Fuse a short stream of on-device reflex events (plus optional vision grounding) into one honest situation report — behaviour, need, mood, urgency (0-3), confidence (0-100), and a why — using Qwen3.7-plus structured JSON output. Hedges; not a vet.
TRIGGER: Use after reflex events have accumulated (and optionally after read-scene) to decide what is actually going on with the pet. Produces the situation JSON that soothe and brief-owner consume. Not for latency-critical crash/alarm — those fire on-device.
---

# interpret-behaviour

**What it does.** Keep's "read." It turns a small, time-ordered list of
on-device reflex events (vision zones/poses + audio cues) and an optional
grounding sentence into ONE structured situation report. It fuses signals across
modality and time, prefers low urgency, and cites its evidence.

**Not a vet.** It never diagnoses illness — at most "seems off, and here's why."
Urgency only rises with clear cross-modal / temporal evidence.

**Inputs**
- `pet-name` (required).
- `events.json` (required) — a JSON list of reflex events, or `-` to read from
  stdin. Each event is either audio (`{modality:"audio", sound, audioConf, ts}`)
  or vision (`{present, petClass, pose, zone, motion, ts}`).
- `grounding` (optional) — the sentence from `read-scene`.

**Output** — the situation JSON:
```json
{"behaviour": "...", "need": "...", "mood": "...", "urgency": 0, "confidence": 72, "why": "..."}
```
`urgency` is clamped to 0-3 and `confidence` to 0-100.

**Model & endpoint**
- Model: `qwen3.7-plus` with `response_format: {"type":"json_object"}` (the schema
  is pinned in the system prompt).
- Endpoint: `POST https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions`
- Auth: `Authorization: Bearer $DASHSCOPE_API_KEY` (read from env, never hardcoded)

**Honest degradation.** If `DASHSCOPE_API_KEY` is unset it prints a clear note and
exits 0. The live app falls back to its local rule-based read and says so.

## Usage
```bash
python scripts/interpret.py "Biscuit" ./events.json
python scripts/interpret.py "Biscuit" - "Dog sitting alert by an empty bowl." < events.json
```

Mirrors `situationReport()` in `server/src/qwen.mjs`, used by the live product.
