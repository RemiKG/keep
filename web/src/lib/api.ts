// api.ts — the browser's thin client for Keep's backend (the cloud cortex + comms).
// Base is same-origin ("/api") in production (the server serves this app); a build
// can point elsewhere via VITE_API_BASE. The browser NEVER holds a Qwen key.
// Every call degrades honestly: when the cloud is off, callers fall back on-device.
import type { ReflexEvent, Situation } from './types';

const BASE = (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '');
export const api = (p: string) => `${BASE}/api${p}`;

export interface Health {
  ok: boolean;
  cloud: boolean; // Qwen key present → cortex live
  comms: { telegram: boolean; email: boolean; webhook: boolean };
  models: Record<string, string>;
  baseUrl: string;
}

export async function getHealth(): Promise<Health> {
  try {
    const r = await fetch(api('/health'), { cache: 'no-store' });
    if (!r.ok) throw new Error('bad');
    return await r.json();
  } catch {
    return { ok: false, cloud: false, comms: { telegram: false, email: false, webhook: false }, models: {}, baseUrl: '' };
  }
}

type ReasonReq = {
  events: ReflexEvent[];
  pet: string;
  privacy: 'local' | 'blur';
  keyframe?: string; // face-blurred data URL, only when privacy === 'blur'
  patterns?: { label: string; score: number } | null;
};
export type ReasonRes = { situation: Situation } | { cloudless: true; reason?: string };

export async function cloudReason(body: ReasonReq): Promise<ReasonRes> {
  try {
    const r = await fetch(api('/reason'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json();
    if (j && j.situation) return { situation: { ...j.situation, source: 'qwen', ts: Date.now() } };
    return { cloudless: true, reason: j?.reason };
  } catch {
    return { cloudless: true, reason: 'network' };
  }
}

export type ChatMsg = { role: 'user' | 'assistant'; content: string };
export async function cloudChat(messages: ChatMsg[], ctx: { pet: string; situation?: Situation | null }): Promise<{ reply: string } | { cloudless: true }> {
  try {
    const r = await fetch(api('/chat'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages, ctx }) });
    const j = await r.json();
    if (j && typeof j.reply === 'string') return { reply: j.reply };
    return { cloudless: true };
  } catch {
    return { cloudless: true };
  }
}

/** Qwen TTS. Returns an object URL for the spoken WAV, or {cloudless} to fall back to Web Speech. */
