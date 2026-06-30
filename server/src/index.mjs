// index.mjs — Keep's thin backend. Serves the built PWA and proxies Qwen Cloud
// (keys server-side), runs the comms-MCP alert transports, and relays the
// narrated moment to the owner's second device over SSE (a room = a pair code;
// no account). Every cloud call degrades honestly: no key → { cloudless:true }.
import './env.mjs';
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { cloudEnabled, MODELS, DASHSCOPE_BASE_URL, groundKeyframe, situationReport, chatReply, tts, embed, enroll } from './qwen.mjs';
import { commsStatus, sendEmail, sendTelegram, homeWebhook } from './comms.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json({ limit: '8mb' }));

const qwenVoice = (label) => {
  const preset = process.env.QWEN_TTS_VOICE || 'Cherry';
  if (label === 'You (cloned)') return process.env.QWEN_CLONE_VOICE || preset;
  return process.env[`QWEN_VOICE_${String(label).toUpperCase()}`] || preset;
};

// ---- health (drives the client's honest-degrade UI) ----
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, cloud: cloudEnabled(), comms: commsStatus(), models: MODELS, baseUrl: DASHSCOPE_BASE_URL });
});

// ---- reason: VL grounding (opt-in blurred keyframe) → structured situation ----
app.post('/api/reason', async (req, res) => {
  if (!cloudEnabled()) return res.json({ cloudless: true, reason: 'no-key' });
  try {
    const { events = [], pet = 'your pet', privacy = 'local', keyframe } = req.body || {};
    let grounding = '';
    if (privacy === 'blur' && keyframe) { try { grounding = await groundKeyframe(keyframe); } catch (e) { console.warn('[vl]', e.message); } }
    const situation = await situationReport(events, pet, grounding);
    res.json({ situation });
  } catch (e) { console.warn('[reason]', e.message); res.json({ cloudless: true, reason: 'error' }); }
});

// ---- chat: the owner conversation (qwen3.7-max) ----
app.post('/api/chat', async (req, res) => {
  if (!cloudEnabled()) return res.json({ cloudless: true });
  try {
    const { messages = [], ctx = {} } = req.body || {};
    const reply = await chatReply(messages, ctx);
    res.json({ reply });
  } catch (e) { console.warn('[chat]', e.message); res.json({ cloudless: true }); }
});

// ---- tts: speak the line (qwen3-tts-flash); returns audio/wav bytes ----
app.post('/api/tts', async (req, res) => {
  if (!cloudEnabled()) return res.json({ cloudless: true });
  try {
    const { text, voice } = req.body || {};
    const { buffer, contentType } = await tts(text, qwenVoice(voice));
    res.set('content-type', contentType); res.send(buffer);
  } catch (e) { console.warn('[tts]', e.message); res.json({ cloudless: true }); }
});

// ---- embeddings: per-pet calibration vectors ----
app.post('/api/embed', async (req, res) => {
  if (!cloudEnabled()) return res.json({ cloudless: true });
  try { res.json({ vectors: await embed((req.body || {}).texts || []) }); }
  catch (e) { console.warn('[embed]', e.message); res.json({ cloudless: true }); }
});

// ---- enroll: opt-in owner voice clone ----
app.post('/api/enroll', async (req, res) => {
  if (!cloudEnabled()) return res.json({ cloudless: true });
  try { res.json({ voiceId: await enroll((req.body || {}).sample) }); }
  catch (e) { console.warn('[enroll]', e.message); res.json({ cloudless: true }); }
});

// ---- owner alert: comms-MCP channels + SSE to the second device ----
const subs = new Map(); // pairCode -> Set<res>
function publish(pair, data) {
  const set = pair && subs.get(pair);
  if (set) for (const r of set) { try { r.write(`event: alert\ndata: ${JSON.stringify(data)}\n\n`); } catch { /* */ } }
  return !!(set && set.size);
}
app.post('/api/alert', async (req, res) => {
  const { pair, title, why, pose, channels = {} } = req.body || {};
  const text = `🐾 ${title}\n${why}`;
  const delivered = [];
  if (channels.telegram && (await sendTelegram(text))) delivered.push('Telegram');
  if (channels.email && (await sendEmail(title, why))) delivered.push('Email');
  const sse = publish(pair, { title, why, pose, ts: Date.now() });
  res.json({ delivered, sse });
});
app.post('/api/home', async (req, res) => { res.json({ ok: await homeWebhook(req.body || {}) }); });

app.get('/api/alerts/stream', (req, res) => {
  const pair = String(req.query.pair || '');
  res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
  res.flushHeaders?.();
  res.write('event: hello\ndata: {}\n\n');
  const set = subs.get(pair) || new Set();
  set.add(res); subs.set(pair, set);
  const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* */ } }, 25_000);
  req.on('close', () => { clearInterval(ping); set.delete(res); if (!set.size) subs.delete(pair); });
});

// ---- static PWA + SPA fallback ----
const dist = resolve(here, '../../web/dist');
if (existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(resolve(dist, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => res.type('text').send('Keep backend is running. Build the web app first: `npm run build`.'));
}

const PORT = Number(process.env.PORT || 8787);
app.listen(PORT, () => {
  console.log(`\n  Keep — the keeper is listening on http://localhost:${PORT}`);
  console.log(`  cloud cortex: ${cloudEnabled() ? 'LIVE (Qwen key set)' : 'off (on-device only — set DASHSCOPE_API_KEY to enable)'}`);
  const c = commsStatus();
  console.log(`  comms: telegram=${c.telegram} email=${c.email} home-webhook=${c.webhook}  ·  base=${DASHSCOPE_BASE_URL}\n`);
});
