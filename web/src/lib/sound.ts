// sound.ts — the local audio cues. Urgency is a soft WOODEN CLACK, never a
// siren (a THW + care-spine rule). Also plays a returned TTS WAV through the
// phone speaker (the local actuator).
let actx: AudioContext | null = null;

export function ensureAudio(): AudioContext {
  if (!actx) actx = new (window.AudioContext || (window as any).webkitAudioContext)();
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  return actx;
}

/** A short, warm wooden clack (two woody blips + a soft knock) — the urgency cue. */
export function woodClack(): void {
  try {
    const ctx = ensureAudio();
    const t0 = ctx.currentTime;
    const knock = (t: number, f: number, dur: number, g: number) => {
      const o = ctx.createOscillator();
      const gain = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + dur);
      gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(g, t + 0.004); gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gain).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
    };
    knock(t0, 220, 0.09, 0.18);
    knock(t0 + 0.12, 180, 0.12, 0.14);
  } catch { /* ignore */ }
}

export async function playWav(url: string): Promise<HTMLAudioElement> {
  const a = new Audio(url);
  a.crossOrigin = 'anonymous';
  await a.play();
  return a;
}
