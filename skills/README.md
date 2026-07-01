# Keep — Qwen Cloud skills

These are Keep's **cloud cortex** skills: small, self-contained helpers that run
the same four steps the live product runs, so a judge (or a teammate) can drive
each stage from the command line. Keep is a pet-keeper edge app — its perception
and instant reflexes run on-device; these skills add the optional, hedged
"thinking" layer in the cloud. Keep is never a vet, and latency-critical
crash/alarm are handled on-device, never here.

## The pipeline

On-device reflex emits events → the cloud skills run in order:

1. **read-scene** (`qwen3-vl-plus`) — ground one face-blurred keyframe into a
   single careful sentence about the pet (never people).
2. **interpret-behaviour** (`qwen3.7-plus`, JSON output) — fuse the reflex
   events (+ that grounding) into one situation report:
   `{behaviour, need, mood, urgency 0-3, confidence 0-100, why}`.
3. **soothe** (`qwen3-tts-flash`) — choose one calming line from the situation
   and speak it; returns the line + an audio URL.
4. **brief-owner** (`qwen3.7-max`) — write the owner's one-line alert and, when
   given the events they missed, a plain offline back-fill summary.

Each stage pipes into the next: grounding → situation → line / alert.

## Running

Every script is Python 3, standard-library only (no `pip install`). All Qwen
inference is on **Qwen Cloud (DashScope International)**; the key is read from
`DASHSCOPE_API_KEY` (an `sk-` key) and is never hardcoded or sent to the browser.
With no key set each skill degrades honestly (prints a clear note, exits 0) — it
never fakes a cloud answer.

```bash
export DASHSCOPE_API_KEY=sk-...
python read-scene/scripts/read_scene.py ./keyframe.jpg
```

The live product implements these exact steps in **`server/src/qwen.mjs`**
(`groundKeyframe` → `situationReport` → `tts` → `chatReply`); these skills are
the runnable, documented mirror of that code.
