// store.tsx — Keep's brain. Wires the on-device reflex → the deterministic edge
// policy → the cloud (or local) cortex → the human-in-the-loop nod → the local
// act (speak + owner alert) → the append-only timeline. Also runs offline
// degradation (queue + instant local crash alert + reconnect back-fill) and the
// clearly-labelled pre-seeded demo.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Meters, ReflexEvent, Settings, Situation, TimelineEvent, PetPose } from './types';
import { DEFAULT_SETTINGS } from './types';
import { getHealth, cloudChat, cloudReason, sendAlert, type Health } from './api';
import { appendEvent, drainQueue, enqueue, getSettings, listEvents, pruneRetention, queueDepth, saveSettings, uid } from './db';
import { blessedAutoSoothe, isInteresting, isSafety, shouldPing, underQuota } from '../reflex/policy';
import { localInterpret, pickSpokenLine, summarizeQueue } from './interpret';
import { speak, type SpokenVia } from './speak';
import { woodClack } from './sound';
import { COPY } from '../art/palette';
import { runDemo, type DemoHooks } from '../reflex/demo';
import type { ReflexEngine } from '../reflex/engine';

type Mode = 'idle' | 'live' | 'demo';
type KeeperPose = 'watch' | 'ask' | 'raise' | 'settle';

interface StoreState {
  settings: Settings; health: Health; online: boolean; mode: Mode;
  meters: Meters; status: string; situation: Situation | null; keeperPose: KeeperPose;
  ask: { prompt: string; note: string } | null;
  speaking: { line: string; via: SpokenVia } | null;
  timeline: TimelineEvent[];
  crash: { title: string; latency: number } | null;
  toast: string | null; camera: 'off' | 'video' | 'audio' | 'both' | 'denied';
  demoPose: PetPose; safetyGlow: boolean; ready: boolean; heard: string | null;
}
interface StoreActions {
  updateSettings: (patch: Partial<Settings>) => void;
  startLive: () => Promise<void>;
  startDemo: () => void;
  stopAll: () => void;
  nod: () => void; dismissAsk: () => void;
  askKeeper: (question: string) => Promise<string>;
  clearToast: () => void; setDemoPose: (p: PetPose) => void;
  triggerReasonManual: () => void;
  attachCanvas: (el: HTMLCanvasElement | null) => void;
}
type Store = StoreState & StoreActions;
const Ctx = createContext<Store | null>(null);
export const useStore = () => { const c = useContext(Ctx); if (!c) throw new Error('no store'); return c; };

function notify(title: string, body: string) {
  try { if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body, icon: '/icons/icon-192.png' }); } catch { /* */ }
}
export async function requestNotify() { try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); } catch { /* */ } }
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const shortNeed = (n: string) => n.split(/[—·-]/)[0].trim().toLowerCase();

export function StoreProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [health, setHealth] = useState<Health>({ ok: false, cloud: false, comms: { telegram: false, email: false, webhook: false }, models: {}, baseUrl: '' });
  const [online, setOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [mode, setMode] = useState<Mode>('idle');
  const [meters, setMeters] = useState<Meters>({ fps: 0, latMs: 0, kbCloud: 0, cloudCalls: 0, queue: 0, crashLat: 0, e2e: 0, backfillLat: 0 });
  const [status, setStatus] = useState('Keeping watch.');
  const [situation, setSituation] = useState<Situation | null>(null);
  const [keeperPose, setKeeperPose] = useState<KeeperPose>('watch');
  const [ask, setAsk] = useState<StoreState['ask']>(null);
  const [speaking, setSpeaking] = useState<StoreState['speaking']>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [crash, setCrash] = useState<StoreState['crash']>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [camera, setCamera] = useState<StoreState['camera']>('off');
  const [demoPose, setDemoPose] = useState<PetPose>('nap');
  const [safetyGlow, setSafetyGlow] = useState(false);
  const [ready, setReady] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const heardTimer = useRef<number>(0);

  // refs mirror latest values for use inside stable callbacks / timers
  const sRef = useRef(settings); sRef.current = settings;
  const hRef = useRef(health); hRef.current = health;
  const onRef = useRef(online); onRef.current = online;
  const modeRef = useRef(mode); modeRef.current = mode;
  const prevReflex = useRef<ReflexEvent | null>(null);
  const recent = useRef<ReflexEvent[]>([]);
  const cloudLog = useRef<{ ts: number; kb: number }[]>([]);
  const lastReasonAt = useRef(0);
  const lastSoundReason = useRef<Record<string, number>>({});
  const lastAudioReasonAt = useRef(0);
  const pendingAct = useRef<(() => void) | null>(null);
  const engineRef = useRef<ReflexEngine | null>(null);
  const demoStop = useRef<null | (() => void)>(null);

  const hourly = () => { const c = Date.now() - 3600_000; const l = cloudLog.current.filter((x) => x.ts > c); return { kb: l.reduce((s, x) => s + x.kb, 0), calls: l.length }; };
  const refreshCloudMeters = () => { const { kb, calls } = hourly(); setMeters((m) => ({ ...m, kbCloud: Math.round(kb * 10) / 10, cloudCalls: calls })); };

  const addTimeline = useCallback((e: Omit<TimelineEvent, 'id' | 'ts'> & { ts?: number }) => {
    const full: TimelineEvent = { id: uid(), ts: e.ts ?? Date.now(), ...e } as TimelineEvent;
    appendEvent(full).catch(() => { });
    setTimeline((t) => [full, ...t].slice(0, 80));
  }, []);

  // ---- init ----
  useEffect(() => {
    (async () => {
      const s = await getSettings();
      if (!s.pairCode) { s.pairCode = Math.random().toString(36).slice(2, 8).toUpperCase(); await saveSettings(s); }
      setSettings(s); sRef.current = s;
      await pruneRetention(s.retention).catch(() => { });
      setTimeline(await listEvents(80));
      const q = await queueDepth().catch(() => 0); setMeters((m) => ({ ...m, queue: q }));
      setHealth(await getHealth());
      setReady(true);
    })();
    const on = () => { setOnline(true); onReconnect(); };
    const off = () => { setOnline(false); };
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const poll = setInterval(async () => setHealth(await getHealth()), 60000);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); clearInterval(poll); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // toasts are transient narrator lines — auto-dismiss
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(null), 5200); return () => clearTimeout(t); }, [toast]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => { const next = { ...prev, ...patch }; sRef.current = next; saveSettings(next).catch(() => { }); return next; });
  }, []);

  // ---- the core reflex handler ----
  const handleReflex = useCallback((ev: ReflexEvent) => {
    const s = sRef.current;
    recent.current = [...recent.current, ev].slice(-16);

    // 1) latency-critical safety fires locally, instantly — zero cloud
    if (isSafety(ev)) {
      const latency = Math.max(0.02, (Date.now() - ev.ts) / 1000);
      woodClack(); setSafetyGlow(true); setTimeout(() => setSafetyGlow(false), 6000);
      setCrash({ title: `${cap(ev.label)} heard`, latency });
      setMeters((m) => ({ ...m, crashLat: Math.round(latency * 100) / 100 }));
      notify(`${s.pet}: ${cap(ev.label)}`, `Instant local alert — ${latency.toFixed(2)}s, no cloud`);
      addTimeline({ type: 'alert', title: `${cap(ev.label)} — instant local alert`, meta: `${latency.toFixed(2)}s · no cloud`, pose: 'door' });
      setStatus(`${cap(ev.label)} — alerting you locally`);
    }

    // the "HEARD:" chip on the stage
    if (ev.modality === 'audio' && ev.sound) {
      setHeard(cap(ev.label)); clearTimeout(heardTimer.current);
      heardTimer.current = window.setTimeout(() => setHeard(null), 5000);
    }

    // 2) light timeline breadcrumbs
    const interesting = isInteresting(ev, prevReflex.current, s);
    if (ev.modality === 'audio' && ev.sound && !isSafety(ev)) addTimeline({ type: 'sound', title: `Heard ${ev.label}`, meta: `${ev.sound} · ${Math.round((ev.audioConf || 0) * 100)}%` });
    else if (interesting && ev.pose) addTimeline({ type: 'sighting', pose: ev.pose, title: cap(ev.label), meta: ev.zone });
    prevReflex.current = ev;
    if (!interesting) return;

    // demo drives its own scripted situation; skip auto-escalation there
    if (modeRef.current === 'demo') return;

    // 3) offline → queue (reflex never blinks); handled locally, story waits for cloud
    if (!onRef.current) {
      enqueue(ev).catch(() => { });
      queueDepth().then((q) => setMeters((m) => ({ ...m, queue: q })));
      return;
    }

    // 4) escalate — but only on a strong trigger, debounced, under quota
    const strong = (ev.modality === 'audio') || ev.zone === 'door' || (ev.motion || 0) > 0.5;
    if (!strong) return;
    if (Date.now() - lastReasonAt.current < 3000) return;
    // a repeating sound (a beeping alarm, a barking spell) reads the cloud once,
    // not once per beep — safety already fired locally above
    if (ev.modality === 'audio') {
      const key = ev.sound || ev.label;
      const cool = isSafety(ev) ? 300_000 : 120_000;
      if (Date.now() - (lastSoundReason.current[key] || 0) < cool) return;
      // ambient noise flipping between classes still reads the cloud at most once a minute
      if (Date.now() - lastAudioReasonAt.current < 60_000) return;
      lastSoundReason.current[key] = Date.now();
      lastAudioReasonAt.current = Date.now();
    }
    if (!underQuota(cloudLog.current.map((x) => x.ts), s.guards.maxCloudPerHour)) { setToast('Cloud quota reached this hour — watching on-device.'); return; }
    lastReasonAt.current = Date.now();
    void reasonNow(ev.ts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addTimeline]);

  const handleMeters = useCallback((m: { fps?: number; latMs?: number; backend?: string; motion?: number }) => {
    setMeters((prev) => ({ ...prev, ...(m.fps !== undefined ? { fps: m.fps } : {}), ...(m.latMs !== undefined ? { latMs: m.latMs } : {}) }));
  }, []);

  // ---- reasoning (cloud → else local) ----
  const reasonNow = useCallback(async (triggerTs: number) => {
    const s = sRef.current; const h = hRef.current;
    const events = recent.current.slice(-12);
    let keyframe: string | undefined;
    let kb = Math.max(0.2, JSON.stringify(events).length / 1024);
    if (s.privacy === 'blur' && engineRef.current) {
      const kf = await engineRef.current.keyframe().catch(() => null);
      if (kf) { keyframe = kf; kb += (kf.length * 0.75) / 1024; }
    }
    let sit: Situation;
    if (onRef.current && h.cloud) {
      cloudLog.current.push({ ts: Date.now(), kb }); refreshCloudMeters();
      const res = await cloudReason({ events, pet: s.pet, privacy: s.privacy, keyframe });
      sit = 'situation' in res ? res.situation : localInterpret(events, s.pet);
      if (!('situation' in res)) setToast('Cloud read unavailable — using the on-device read.');
    } else {
      sit = localInterpret(events, s.pet);
    }
    presentSituation(sit, triggerTs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const presentSituation = useCallback((sit: Situation, triggerTs: number) => {
    const s = sRef.current;
    setSituation(sit);
    addTimeline({ type: 'reading', title: sit.behaviour, meta: `${sit.mood} · urgency ${sit.urgency} · ${sit.confidence}%${sit.source === 'local' ? ' · local' : ''}`, situation: sit, pose: sit.urgency >= 2 ? 'door' : 'stand' });
    const isDemo = modeRef.current === 'demo';
    // The demo always shows the nod (the money shot). Live respects the urgency
    // gate, quiet hours, and any blessed auto-soothe pattern.
    const gate = isDemo || (sit.urgency >= s.urgencyThreshold && shouldPing(sit.urgency, s));
    if (gate) {
      const blessed = isDemo ? null : blessedAutoSoothe(sit.need, sit.mood, s);
      if (blessed) {
        addTimeline({ type: 'system', title: `Auto-soothe (${blessed}) — you blessed this pattern`, meta: 'acting without asking' });
        void act(sit, triggerTs);
      } else {
        const h = hRef.current;
        const canReach = (h.comms.telegram && s.comms.telegram) || (h.comms.email && s.comms.email) || s.comms.secondPhone;
        setKeeperPose('ask'); woodClack();
        setAsk({ prompt: `Want me to tell ${s.pet} you're coming?`, note: canReach ? 'Speak · ping you · log it' : 'Speak · log it (no alert channel set up)' });
        pendingAct.current = () => void act(sit, triggerTs);
      }
    } else {
      // never suppress silently: if only quiet hours held the ping, say so
      if (!isDemo && sit.urgency >= s.urgencyThreshold && !shouldPing(sit.urgency, s)) {
        setToast('Quiet hours — holding pings unless urgency hits 3.');
        addTimeline({ type: 'system', title: 'Quiet hours — held the ping', meta: `urgency ${sit.urgency} · acts at urgency 3` });
      }
      setKeeperPose('watch');
    }
  }, [addTimeline]);

  const act = useCallback(async (sit: Situation, triggerTs: number) => {
    const s = sRef.current; const h = hRef.current;
    setAsk(null); setKeeperPose('raise');
    const line = pickSpokenLine(sit, s.pet);
    setSpeaking({ line, via: 'none' });
    const via = await speak(line, s.voice, h.cloud);
    setSpeaking({ line, via });
    addTimeline({ type: 'message', title: `Spoke to ${s.pet}: "${line}"`, meta: via === 'qwen' ? `${s.voice} · Qwen TTS` : via === 'speech' ? 'device voice' : 'muted' });
    // owner alert (real): comms-MCP channels + SSE second device + local notification
    const res = await sendAlert({ pair: s.pairCode, title: `${s.pet} needs ${shortNeed(sit.need)}`, why: sit.why, pose: 'door', channels: s.comms });
    const delivered = [...res.delivered]; if (res.sse) delivered.push('second device');
    notify(`${s.pet} — ${sit.behaviour}`, sit.why);
    addTimeline({ type: 'alert', title: `Told you: ${s.pet} needs ${shortNeed(sit.need)}`, meta: delivered.length ? `sent · ${delivered.join(', ')}` : 'logged (no channel configured)' });
    const e2e = Math.max(0.4, (Date.now() - triggerTs) / 1000);
    setMeters((m) => ({ ...m, e2e: Math.round(e2e * 10) / 10 }));
    setTimeout(() => { setKeeperPose('settle'); setSpeaking(null); }, 4500);
    setTimeout(() => setKeeperPose('watch'), 7000);
  }, [addTimeline]);

  const nod = useCallback(() => { const a = pendingAct.current; pendingAct.current = null; setAsk(null); a?.(); }, []);
  const dismissAsk = useCallback(() => { pendingAct.current = null; setAsk(null); setKeeperPose('watch'); addTimeline({ type: 'system', title: 'You chose "Not now" — nothing sent', meta: 'human-in-the-loop' }); }, [addTimeline]);

  // ---- reconnect back-fill ----
  const onReconnect = useCallback(async () => {
    const s = sRef.current; const h = hRef.current;
    const q = await drainQueue().catch(() => [] as ReflexEvent[]);
    setMeters((m) => ({ ...m, queue: 0 }));
    if (!q.length) return;
    const t0 = performance.now();
    let title = summarizeQueue(q, s.pet).title;
    if (h.cloud) {
      cloudLog.current.push({ ts: Date.now(), kb: Math.max(0.3, JSON.stringify(q).length / 1024) }); refreshCloudMeters();
      const res = await cloudReason({ events: q, pet: s.pet, privacy: s.privacy });
      if ('situation' in res) title = `While you were offline: ${res.situation.behaviour.toLowerCase()} — ${res.situation.why}`;
    }
    const backfillLat = Math.round(((performance.now() - t0) / 1000) * 10) / 10;
    setMeters((m) => ({ ...m, backfillLat }));
    addTimeline({ type: 'backfill', offline: true, pose: 'offline', title, meta: `${h.cloud ? 'Qwen back-fill' : 'reconciled on-device'} · queued ${q.length}` });
    setToast(h.cloud ? 'Back online — Qwen back-filled the missed story.' : 'Back online — reconciled the offline stretch on-device.');
  }, [addTimeline]);

  // ---- lifecycle ----
  const startLive = useCallback(async () => {
    stopAll();
    await requestNotify();
    const { ReflexEngine } = await import('../reflex/engine');
    const eng = new ReflexEngine({ onReflex: handleReflex, onMeters: handleMeters, onStatus: setStatus });
    engineRef.current = eng;
    const r = await eng.start();
    setCamera(r.video && r.audio ? 'both' : r.video ? 'video' : r.audio ? 'audio' : 'denied');
    if (!r.video && !r.audio) { setMode('idle'); return; }
    setMode('live'); setKeeperPose('watch');
    addTimeline({ type: 'system', title: `Started keeping watch over ${sRef.current.pet}`, meta: `${r.video ? 'camera' : ''}${r.video && r.audio ? ' + ' : ''}${r.audio ? 'mic' : ''} · on-device` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleReflex, handleMeters, addTimeline]);

  const startDemo = useCallback(() => {
    stopAll();
    setMode('demo'); setCamera('off'); setStatus('DEMO — sample pet');
    const hooks: DemoHooks = {
      setPose: setDemoPose, setStatus,
      pushReflex: handleReflex,
      forceSituation: (sit, ts) => presentSituation({ ...sit, ts: Date.now() }, ts),
      autoNod: () => nod(),
      meters: (m) => setMeters((prev) => ({ ...prev, ...m })),
      toast: setToast,
    };
    demoStop.current = runDemo(hooks, sRef.current.pet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleReflex, presentSituation, nod]);

  const stopAll = useCallback(() => {
    engineRef.current?.stop(); engineRef.current = null;
    demoStop.current?.(); demoStop.current = null;
    setMode('idle'); setSituation(null); setAsk(null); setSpeaking(null); setKeeperPose('watch'); setCrash(null);
  }, []);

  const askKeeper = useCallback(async (question: string): Promise<string> => {
    const s = sRef.current; const h = hRef.current;
    addTimeline({ type: 'message', title: `You asked: "${question}"` });
    if (onRef.current && h.cloud) {
      const res = await cloudChat([{ role: 'user', content: question }], { pet: s.pet, situation });
      if ('reply' in res) return res.reply;
    }
    // local answer from the current read
    if (situation) return `${situation.behaviour}. ${situation.why} (On-device read — cloud chat is off right now.)`;
    return `I'm keeping watch on ${s.pet} — nothing notable right now. (On-device read; cloud chat is off.)`;
  }, [addTimeline, situation]);

  useEffect(() => () => stopAll(), [stopAll]);

  const value: Store = {
    settings, health, online, mode, meters, status, situation, keeperPose, ask, speaking, timeline, crash, toast, camera, demoPose, safetyGlow, ready, heard,
    updateSettings, startLive, startDemo, stopAll, nod, dismissAsk, askKeeper, clearToast: () => setToast(null), setDemoPose, triggerReasonManual: () => void reasonNow(Date.now()),
    attachCanvas: (el) => engineRef.current?.setCanvas(el),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
