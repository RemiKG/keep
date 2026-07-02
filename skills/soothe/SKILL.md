---
name: soothe
description: Choose one short, warm, honest line to say to the pet from the situation report, then synthesize it as speech with Qwen3-TTS (qwen3-tts-flash). Returns the chosen line and an audio URL the app streams to the room.
TRIGGER: Use when a situation report suggests the pet would settle with a familiar voice (mild loneliness, waiting for food, restlessness). Not for emergencies — crash/alarm are handled on-device. Skip if urgency is 0 and the pet is plainly content.
---

# soothe

**What it does.** Keep's "voice." From the situation report it picks ONE calming
line — grounded in `need`, `mood`, and `urgency` — and speaks it with Qwen's fast
TTS. The line choice is deliberately local and predictable so Keep never promises
something it can't keep, and never pretends to be a vet.

**Inputs**
- `pet-name` (required).
- `situation.json` (required) — the JSON from `interpret-behaviour`, or `-` for
  stdin.
- `voice` (optional) — a Qwen TTS voice name; defaults to `Cherry`.

**Output** — JSON with the chosen line and the audio URL:
```json
{"line": "Hey Biscuit, I'm right here with you...", "voice": "Cherry", "audioUrl": "https://..."}
```
The live app fetches that URL and streams the audio to the room's speaker.

**Model & endpoint**
- Model: `qwen3-tts-flash` (native voice endpoint)
- Endpoint: `POST https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation`
  with body `{"model":"qwen3-tts-flash","input":{"text":"...","voice":"Cherry"}}` →
  the audio link comes back at `output.audio.url`
- Auth: `Authorization: Bearer $DASHSCOPE_API_KEY` (read from env, never hardcoded)

**Honest degradation.** If `DASHSCOPE_API_KEY` is unset it still prints the line it
WOULD say, notes the audio is unavailable, and exits 0. On-device the app can
speak the same line with the browser's local Web Speech voice.

## Usage
```bash
python scripts/soothe.py "Biscuit" ./situation.json           # default voice: Cherry
python scripts/soothe.py "Biscuit" - Cherry < situation.json  # explicit voice
```

Mirrors the line-choice + `tts()` path in `server/src/qwen.mjs`.
