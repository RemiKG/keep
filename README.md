# Keep — a keeper for your pet

> **Track 5 · EdgeAgent** — Qwen Cloud Global AI Hackathon
> *Keep an eye on the ones who keep you company.*
> **Your pet has been telling you things all day. Now you'll finally hear them.**

**Keep turns any spare phone or laptop into an edge guardian for your pet.** Prop it up
facing the room and open the URL. From then on it **perceives** on the device
(always-on, in-browser — raw A/V never leaves), **reasons** in the cloud only when
something's up (Qwen), **acts** locally through the phone (it speaks in your voice and
pings you), and **degrades gracefully** offline (it keeps watching, queues, and a crash
still fires an instant local alert with zero cloud).

**All the understanding. None of the footage.** Even the picture you see is a warm
two-tone *shadow-puppet* — a real, on-device transform of the camera frame — so nothing
about your home is ever exposed. That's why it has to live on the edge.

---

## How it fits together

Keep is one product shaped like its own architecture — **perceive → reason → act →
degrade**, the same left-to-right story as the UI.

```
  YOUR PHONE (in-browser, raw A/V never leaves)          QWEN CLOUD (only when it matters)
  ────────────────────────────────────────────          ────────────────────────────────
  getUserMedia(cam+mic)                                   qwen3-vl-plus   ground a blurred keyframe
    → shadow transform (luminance → two-tone)             qwen3.7-plus    situation report (JSON)
    → vision: COCO-SSD (TF.js, WebGPU/WASM)               qwen3.7-max     owner chat + decision
    → audio: real DSP event classifier + VAD              qwen3-tts-flash speak (preset / cloned)
    → distilled EVENTS                                    text-embedding-v4  per-pet calibration
        │  deterministic edge policy                             ▲
        │  (only "interesting" escalates; crash/alarm            │  distilled event (+ opt-in
        │   fires LOCALLY, instantly, no cloud)                  │  face-blurred keyframe)
        ▼                                                        │
  ACT locally: speak through the speaker + owner alert  ─────────┘
  (Web Speech fallback · comms-MCP: Telegram / email / second device)
        ▼
  append-only PAPER TIMELINE (IndexedDB, NDJSON)   ·   offline queue + reconnect back-fill
```

### Repository layout (one repo, components as subfolders)

| Path | What it is |
|---|---|
| **`web/`** | The PWA (Vite + React + TS). The whole edge node runs here in the browser. |
| `web/src/reflex/` | The on-device reflex: `engine` (camera/mic loop + meters), `vision` (COCO-SSD), `audio` (DSP sound-event classifier + VAD), `shadow` (the two-tone silhouette transform), `faceblur` (BlazeFace keyframe blur), `policy` (the deterministic escalation/safety rules), `demo` (the pre-seeded sample). |
| `web/src/art/` | The hand-vector design system, ported 1:1 from the design package — palette, SVG `defs`, the parametric meerkat `keeper`, the shadow-puppet `stage`, split-flap numerals, the wordmark. Deterministic SVG, never diffusion. |
| `web/src/lib/` | `store` (the brain: reflex → policy → cortex → nod → act → timeline), `db` (IndexedDB persistence), `api` (backend client), `interpret` (the honest local read), `speak`/`sound` (the local actuator). |
| `web/src/screens.tsx` | Stage · Timeline · Ask · Settings, plus first-run Setup and the second-device Alert. |
| **`server/`** | A thin Node/Express backend: serves the built PWA, **proxies Qwen** (`src/qwen.mjs` — keys stay server-side), runs the comms transports, and relays the narrated moment to a second device over SSE. |
| **`mcp/`** | `comms-MCP` — a Model Context Protocol server (SSE) exposing `send_owner_alert` / `nudge_home`, the tools Keep's Qwen agent calls to reach you. |
| **`skills/`** | Qwen custom Skills (`read-scene · interpret-behaviour · soothe · brief-owner`) — the cloud pipeline as reusable, triggerable units (the same steps `server/src/qwen.mjs` runs live). |

The **`dashscope-intl` base URL** lives in `server/src/qwen.mjs` (the eligibility-gate code
file). All Qwen inference is on Qwen Cloud's managed API — **no self-hosted Qwen**; the
on-device models are open-source, non-Qwen building blocks.

---

## Run it

Requires Node ≥ 20.

```bash
npm install          # installs web + server + mcp (workspaces)
npm run build        # builds the PWA into web/dist
npm start            # serves the app + /api on http://localhost:8787
```

Then open the URL on any phone or laptop. (Camera + mic need a **secure context** —
`localhost` is fine; in production serve over **HTTPS**.)

Development (hot-reload web on :5173, API on :8787):

```bash
npm run dev
```

Docker (the Alibaba Cloud ECS/SAS target — one container):

```bash
docker build -t keep .
docker run -p 8787:8787 --env-file .env keep
```

comms-MCP server (optional, for the Qwen Responses-API MCP surface):

```bash
