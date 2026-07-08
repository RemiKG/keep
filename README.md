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
node mcp/src/index.mjs      # SSE on http://localhost:8790/sse
```

### Configuration (everything degrades honestly)

Copy `.env.example` → `.env`. **The entire core runs with none of it set** — on-device
perception, the shadow transform, the local rule-based read, the local voice (Web Speech),
local alerts, the timeline, the offline queue + instant crash alert. The variables light up
the **optional** cloud cortex and owner comms; when a value is absent the app says so and
keeps working on-device. It never fakes a cloud answer.

| Variable | Enables |
|---|---|
| `DASHSCOPE_API_KEY` | The Qwen cloud cortex (VL grounding, situation report, chat, TTS, embeddings). Server-side only. |
| `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` | Telegram owner alerts (via comms-MCP). |
| `SMTP_URL` + `ALERT_EMAIL_TO` | Email owner alerts. |
| `HOME_WEBHOOK_URL` | The optional smart-home nudge (never the core action). |

`/api/health` reports which capabilities are live; the UI adapts to it.

---

## What is REAL

Everything below genuinely works on a stranger's own phone and their own pet, with no
account. A clearly-labelled pre-seeded demo (`DEMO — sample pet`) sits on top; the real
path is the product.

- **Their device's camera + mic** (`getUserMedia`) → the on-device reflex runs **real
  in-browser inference**: COCO-SSD vision (presence / room-zone / posture / motion, on
  WebGPU→WebGL→WASM) + a real acoustic **sound-event classifier + VAD** (bark · whine ·
  meow · crash · alarm · doorbell) computed from the live mic. Not scripted.
- **The shadow-puppet picture is a real on-device transform** of the frame (luminance →
  two-tone silhouette). The **raw feed is never shown and never uploaded** — the
  silhouette is all anyone sees. Privacy by construction.
- **Qwen Cloud reasoning is real API traffic** (when a key is set) to `dashscope-intl`
  through the backend. What escalates is a tiny distilled event (+ at most one **opt-in,
  face-blurred** still) — never video.
- **The action is real:** the phone speaks through its speaker (Web Speech always works;
  Qwen TTS + opt-in owner voice-clone when the key is set) and the owner alert is a real
  push (Telegram / email / a paired second device over SSE / a local Web Notification).
- **The live meters read real values:** on-device FPS, per-frame latency, **bytes → cloud
  this hour**, cloud-calls/hour, offline **queue depth**, and the measured local-alert
  latency.
- **Offline is real:** cut the network and the reflex keeps running and **queues** events;
  a crash/alarm fires an **instant local alert with zero cloud** (measured ~0.02s here);
  reconnect reconciles the missed stretch (Qwen back-fill when a key is set, on-device
  otherwise).
- **Persistence is real:** the paper timeline is append-only in **IndexedDB** (export as
  NDJSON); per-pet calibration + settings persist locally. Raw A/V persists nowhere.

### Honest limitations
The detectors sometimes mis-see — which is *why* Keep hedges, gates every action behind
your nod (unless you've blessed a pattern), and asks you when unsure. **Keep is not a vet**
(it never diagnoses illness — a locked guard). Low light / tiny / chaotic multi-pet scenes
are harder. Offline means local-only (dumber) until reconnect — shown live, not hidden. The
in-browser audio classifier is classical DSP (real, always-on, works offline); a neural
YAMNet-class model is a drop-in upgrade behind the same interface.

---

## Track fit
A **Qwen-powered edge device** (a spare phone as the node) that **perceives via edge
sensors** (in-browser vision + audio), **reasons via cloud APIs / Skills / MCP** (Qwen), and
**acts locally** (spoken TTS + on-device alerts) — with real **edge-cloud orchestration**
under bandwidth/latency constraints, **privacy-by-construction**, and **graceful offline
degradation** proven live by the airplane-mode flip.

## License
MIT — see [LICENSE](LICENSE).
