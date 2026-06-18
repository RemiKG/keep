// demo.ts — the pre-seeded DEMO path (clearly labelled "DEMO — sample pet"),
// so a visitor can watch the whole perceive→reason→ask→act loop in ~30s without
// their own pet. It is scripted and self-authored (no third-party clip). The
// REAL path — a stranger's own camera + mic — needs none of this and is the product.
import type { Meters, PetPose, ReflexEvent, Situation } from '../lib/types';
import { uid } from '../lib/db';

export interface DemoHooks {
  setPose: (p: PetPose) => void;
  setStatus: (s: string) => void;
  pushReflex: (ev: ReflexEvent) => void;
  forceSituation: (sit: Situation, triggerTs: number) => void;
  autoNod: () => void;
  meters: (m: Partial<Meters>) => void;
  toast: (t: string) => void;
}

const ev = (p: Partial<ReflexEvent>): ReflexEvent => ({ id: uid(), ts: Date.now(), modality: 'vision', label: '', ...p } as ReflexEvent);

/** Canonical demo read (the money moment). Scripted for the sample pet only. */
function demoSituation(pet: string): Situation {
  return {
    behaviour: 'At the door, low whine',
    need: 'Out — and a little reassurance',
    mood: 'Anxious',
    urgency: 2,
    confidence: 78,
    why: `Past his 5:40 walk-time · that's his 'out' whine, not 'hungry' · thunder outside`,
    source: 'qwen',
    ts: Date.now(),
  };
}

export function runDemo(h: DemoHooks, pet: string): () => void {
  let stopped = false;
  const timers: number[] = [];
  const at = (ms: number, fn: () => void) => { timers.push(window.setTimeout(() => { if (!stopped) fn(); }, ms)); };

  function cycle(base: number) {
    // calm
    at(base + 0, () => { h.setPose('nap'); h.setStatus('Napping on his bed — calm · 2h 14m'); h.meters({ fps: 18, latMs: 24, cloudCalls: 0, kbCloud: 0 }); h.pushReflex(ev({ present: true, pose: 'nap', zone: 'bed', motion: 0.05, conf: 0.9, label: 'napping on the bed' })); });
    // stir + move
    at(base + 3200, () => { h.setPose('stand'); h.setStatus('Up — moving about'); h.pushReflex(ev({ present: true, pose: 'stand', zone: 'room', motion: 0.4, conf: 0.86, label: 'standing in the room' })); });
    // to the door
    at(base + 5200, () => { h.setPose('door'); h.setStatus('At the door'); h.pushReflex(ev({ present: true, pose: 'door', zone: 'door', motion: 0.35, conf: 0.83, label: 'at the door' })); });
    // the whine (audio event)
    at(base + 6600, () => { h.pushReflex(ev({ modality: 'audio', sound: 'whine', audioConf: 0.72, loud: true, label: 'a low whine' })); h.meters({ cloudCalls: 1, kbCloud: 0.3 }); });
    // the situation card flips out
    at(base + 7600, () => { h.forceSituation(demoSituation(pet), Date.now() - 1000); });
    // if the visitor doesn't tap ✓ themselves, auto-nod so the money shot always lands
    at(base + 12000, () => { h.autoNod(); });
    // settle back to calm and loop
    at(base + 19000, () => { h.setPose('nap'); h.setStatus('Settled again — calm'); });
  }

  h.toast('DEMO — a sample pet, so you can see the whole loop. The real path uses your own camera.');
  cycle(400);
  const loop = window.setInterval(() => { if (!stopped) cycle(0); }, 22000);
  timers.push(loop as unknown as number);

  return () => { stopped = true; timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); };
}
