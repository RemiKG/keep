// qwen.mjs — Keep's cloud cortex client. ALL Qwen inference runs on Qwen Cloud's
// managed API (DashScope International) — never a self-hosted model. The API key
// stays server-side; the browser never sees it. This is the code file that shows
// the dashscope-intl base URL for the deployment-proof / Stage-One gate.
//
//   Base URL:  https://dashscope-intl.aliyuncs.com/compatible-mode/v1   (OpenAI-compatible)
//   Native:    https://dashscope-intl.aliyuncs.com/api/v1               (TTS / voice)
//   Auth:      Authorization: Bearer $DASHSCOPE_API_KEY   (an "sk-" key)

export const DASHSCOPE_BASE_URL = process.env.DASHSCOPE_BASE_URL || 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1';
export const DASHSCOPE_NATIVE_BASE = process.env.DASHSCOPE_NATIVE_BASE || 'https://dashscope-intl.aliyuncs.com/api/v1';

const KEY = () => process.env.DASHSCOPE_API_KEY || '';
export const cloudEnabled = () => KEY().length > 0;

export const MODELS = {
  vl: process.env.QWEN_VL_MODEL || 'qwen3-vl-plus',
  report: process.env.QWEN_REPORT_MODEL || 'qwen3.7-plus',
  chat: process.env.QWEN_CHAT_MODEL || 'qwen3.7-max',
  tts: process.env.QWEN_TTS_MODEL || 'qwen3-tts-flash',
  embed: process.env.QWEN_EMBED_MODEL || 'text-embedding-v4',
};

const TIMEOUT = 120_000;
const headers = () => ({ 'content-type': 'application/json', authorization: `Bearer ${KEY()}` });

async function chat(model, messages, { json = false, max_tokens = 700, temperature = 0.4 } = {}) {
  // every call here is interactive (a person is watching) — skip the thinking phase
  const body = { model, messages, max_tokens, temperature, enable_thinking: false };
  if (json) body.response_format = { type: 'json_object' }; // qwen3.7-plus structured output
  const r = await fetch(`${DASHSCOPE_BASE_URL}/chat/completions`, { method: 'POST', headers: headers(), body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT) });
  if (!r.ok) throw new Error(`qwen ${model} ${r.status}: ${(await r.text().catch(() => '')).slice(0, 200)}`);
  const j = await r.json();
  return j.choices?.[0]?.message?.content ?? '';
}

/** qwen3-vl-plus — ground a face-blurred keyframe into fine detail. */
export async function groundKeyframe(dataUrl, hint = '') {
  const content = [{ type: 'text', text: `You observe a pet on a home camera. In ONE sentence, describe only the pet's posture, ears, tail, gaze, and any nearby bowl/door/window. ${hint} Never describe or identify any person.` }];
  if (dataUrl) content.push({ type: 'image_url', image_url: { url: dataUrl } });
  return chat(MODELS.vl, [{ role: 'user', content }], { max_tokens: 160, temperature: 0.2 });
}

const SYS_REPORT = `You are Keep — a careful, warm, HEDGING pet keeper. From a stream of on-device reflex events (and optional vision grounding), infer one honest situation report about the pet. You are NOT a vet: never diagnose illness — at most say "seems off, and here's why". Prefer low urgency; only raise it with clear cross-modal/temporal evidence. Return STRICT JSON only, with keys:
{"behaviour": string, "need": string, "mood": string, "urgency": 0|1|2|3, "confidence": 0-100, "why": string}
"why" must cite the concrete evidence (zone, sound, timing) in one short sentence.`;

/** qwen3.7-plus (structured output) — the situation report. */
export async function situationReport(events, pet, grounding = '') {
  const lines = events.map((e) => {
    if (e.modality === 'audio') return `- ${new Date(e.ts).toLocaleTimeString()} HEARD ${e.sound} (${Math.round((e.audioConf || 0) * 100)}%)`;
    return `- ${new Date(e.ts).toLocaleTimeString()} SAW ${e.present ? `${e.petClass || 'pet'} ${e.pose || ''} in ${e.zone || 'room'} (motion ${(e.motion || 0).toFixed(2)})` : 'no pet in frame'}`;
  }).join('\n');
  const user = `Pet: ${pet}\nReflex events (oldest→newest):\n${lines}\n${grounding ? `Vision grounding: ${grounding}\n` : ''}Return ONLY the JSON.`;
  const raw = await chat(MODELS.report, [{ role: 'system', content: SYS_REPORT }, { role: 'user', content: user }], { json: true, max_tokens: 380, temperature: 0.3 });
  return parseSituation(raw);
}

/** qwen3.7-max — the owner chat / decision voice. */
export async function chatReply(messages, ctx) {
  const sys = `You are Keep, the keeper watching ${ctx.pet}. Answer the owner warmly and briefly (2-3 sentences), grounded in the current read. Hedge honestly; you are not a vet.${ctx.situation ? ` Current read: ${JSON.stringify(ctx.situation)}` : ''}`;
  return chat(MODELS.chat, [{ role: 'system', content: sys }, ...messages], { max_tokens: 260, temperature: 0.6 });
}

/** qwen3-tts-flash (native) — speak the line; returns { buffer, contentType }. */
export async function tts(text, voice) {
  const r = await fetch(`${DASHSCOPE_NATIVE_BASE}/services/aigc/multimodal-generation/generation`, {
    method: 'POST', headers: headers(), signal: AbortSignal.timeout(TIMEOUT),
    body: JSON.stringify({ model: MODELS.tts, input: { text: String(text).slice(0, 590), voice } }),
  });
  if (!r.ok) throw new Error(`tts ${r.status}: ${(await r.text().catch(() => '')).slice(0, 160)}`);
  const j = await r.json();
  const url = j.output?.audio?.url || j.output?.audio_url || j.output?.url;
  if (!url) throw new Error('tts: no audio url in response');
  const a = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
  const buf = Buffer.from(await a.arrayBuffer());
  return { buffer: buf, contentType: a.headers.get('content-type') || 'audio/wav' };
}

/** text-embedding-v4 — per-pet calibration vectors. */
export async function embed(texts) {
  const r = await fetch(`${DASHSCOPE_BASE_URL}/embeddings`, { method: 'POST', headers: headers(), signal: AbortSignal.timeout(TIMEOUT), body: JSON.stringify({ model: MODELS.embed, input: texts }) });
  if (!r.ok) throw new Error(`embed ${r.status}`);
  const j = await r.json();
  return (j.data || []).sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

/** qwen-voice-enrollment — opt-in owner voice clone (best-effort; preset stays default). */
export async function enroll(sampleUrl) {
  const r = await fetch(`${DASHSCOPE_NATIVE_BASE}/services/audio/tts/customization`, {
    method: 'POST', headers: headers(), signal: AbortSignal.timeout(TIMEOUT),
    body: JSON.stringify({ model: 'qwen-voice-enrollment', input: { action: 'create_voice', target_model: MODELS.tts, audio: { data: sampleUrl } } }),
  });
  if (!r.ok) throw new Error(`enroll ${r.status}`);
  const j = await r.json();
  const voiceId = j.output?.voice_id || j.output?.voice || null;
  if (!voiceId) throw new Error('enroll: no voice id');
  return voiceId;
}

function parseSituation(raw) {
  let txt = String(raw).trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();
  const m = txt.match(/\{[\s\S]*\}/);
  if (m) txt = m[0];
  const o = JSON.parse(txt);
  const clampU = Math.max(0, Math.min(3, Math.round(Number(o.urgency ?? 1))));
  return {
    behaviour: String(o.behaviour || 'In the room').slice(0, 80),
    need: String(o.need || 'Nothing pressing').slice(0, 80),
    mood: String(o.mood || 'Calm').slice(0, 40),
    urgency: clampU,
    confidence: Math.max(0, Math.min(100, Math.round(Number(o.confidence ?? 60)))),
    why: String(o.why || '').slice(0, 240),
  };
}
