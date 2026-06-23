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
