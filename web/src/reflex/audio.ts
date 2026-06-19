// audio.ts — the on-device ears. Real signal processing on the live microphone:
// per-frame RMS energy (VAD), spectral centroid, band energies, spectral flux
// and flatness, accumulated across a detected sound and classified into the six
// event classes. It computes from the actual mic — never scripted. Imperfect on
// purpose (which is WHY Keep hedges + asks); crash/alarm short-circuit to safety.
import type { SoundClass } from '../art/palette';

const GATE = 0.028; // VAD energy gate (RMS 0..1)

export interface AudioRead { loud: boolean; rms: number; sound?: SoundClass; conf?: number; }

type FrameFeat = { rms: number; centroid: number; low: number; mid: number; high: number; vhigh: number; flat: number; flux: number };

export class AudioReflex {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private src: MediaStreamAudioSourceNode | null = null;
  private freq!: Uint8Array<ArrayBuffer>;
  private time!: Uint8Array<ArrayBuffer>;
  private prevMag: Float32Array | null = null;
  private inEvent = false;
  private frames: FrameFeat[] = [];
  private silence = 0;
  sampleRate = 48000;

  async start(stream: MediaStream) {
    this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    this.sampleRate = this.ctx.sampleRate;
    this.src = this.ctx.createMediaStreamSource(stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.4;
    this.src.connect(this.analyser);
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    this.time = new Uint8Array(this.analyser.fftSize);
    if (this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch { /* needs a gesture */ } }
  }
  stop() { try { this.src?.disconnect(); this.analyser?.disconnect(); this.ctx?.close(); } catch { /* */ } this.ctx = null; }

  private feat(): FrameFeat {
    const a = this.analyser!;
    a.getByteTimeDomainData(this.time);
    a.getByteFrequencyData(this.freq);
    // RMS from time domain (centered at 128)
    let sum = 0;
    for (let i = 0; i < this.time.length; i++) { const v = (this.time[i] - 128) / 128; sum += v * v; }
    const rms = Math.sqrt(sum / this.time.length);
    // spectral features
    const bins = this.freq.length;
    const nyq = this.sampleRate / 2;
    const hzPer = nyq / bins;
    let mag = 0, wsum = 0, low = 0, mid = 0, high = 0, vhigh = 0, geo = 0, arith = 0, flux = 0;
    for (let i = 0; i < bins; i++) {
      const m = this.freq[i] / 255;
      const hz = i * hzPer;
      mag += m; wsum += m * hz;
      if (hz < 500) low += m; else if (hz < 2000) mid += m; else if (hz < 6000) high += m; else vhigh += m;
      geo += Math.log(m + 1e-6); arith += m;
      if (this.prevMag) flux += Math.max(0, m - this.prevMag[i]);
      if (!this.prevMag) this.prevMag = new Float32Array(bins);
      this.prevMag[i] = m;
    }
    const centroid = mag > 0 ? wsum / mag : 0;
    const flat = arith > 0 ? Math.exp(geo / bins) / (arith / bins) : 0; // 0 tonal .. 1 noisy
    const norm = low + mid + high + vhigh || 1;
    return { rms, centroid, low: low / norm, mid: mid / norm, high: high / norm, vhigh: vhigh / norm, flat, flux: flux / bins };
  }

  /** Call ~25×/s. Returns instantaneous VAD + a classified event when one just ended. */
  poll(): AudioRead {
    if (!this.analyser) return { loud: false, rms: 0 };
    const f = this.feat();
    const loud = f.rms > GATE;
    if (loud) {
      this.inEvent = true; this.silence = 0; this.frames.push(f);
      if (this.frames.length > 90) this.frames.shift(); // ~3.5s cap
      return { loud, rms: f.rms };
    }
    if (this.inEvent) {
      this.silence++;
      if (this.silence > 6 && this.frames.length >= 2) { // ~250ms of quiet ends the event
        const ev = classify(this.frames, this.frames.length / 25);
        this.inEvent = false; this.frames = [];
        return { loud: false, rms: f.rms, sound: ev.sound, conf: ev.conf };
      }
    }
    return { loud, rms: f.rms };
  }
}

function classify(frames: FrameFeat[], durSec: number): { sound?: SoundClass; conf: number } {
  const n = frames.length;
  const avg = (k: keyof FrameFeat) => frames.reduce((s, f) => s + (f[k] as number), 0) / n;
  const peakRms = Math.max(...frames.map((f) => f.rms));
  const centroid = avg('centroid');
  const flat = avg('flat'); // high = noisy/broadband, low = tonal
  const flux = avg('flux');
  const high = avg('high'), vhigh = avg('vhigh'), mid = avg('mid');
  const scores: Record<SoundClass, number> = { bark: 0, whine: 0, meow: 0, crash: 0, alarm: 0, doorbell: 0 };

  // crash: brief, very loud, impulsive, broadband
  scores.crash = (durSec < 0.6 ? 1 : 0.2) + (peakRms > 0.28 ? 1 : 0) + flat * 1.4 + flux * 3;
  // alarm: long, tonal, high-frequency, steady
  scores.alarm = (durSec > 0.7 ? 1.2 : 0) + (centroid > 2600 ? 1.2 : 0) + (1 - flat) + vhigh * 1.6;
  // doorbell: short-medium tonal ding, mid-high
  scores.doorbell = (durSec > 0.25 && durSec < 1.3 ? 1 : 0) + (1 - flat) * 1.1 + (centroid > 900 && centroid < 2600 ? 1 : 0);
  // bark: short, loud, broadband, low-mid
  scores.bark = (durSec < 0.7 ? 1 : 0) + (peakRms > 0.16 ? 0.9 : 0) + flat + (mid + avg('low')) * 1.2;
  // whine: sustained, tonal, mid-high, moderate energy
  scores.whine = (durSec > 0.35 ? 1.1 : 0) + (1 - flat) + (high + mid > 0.6 ? 1 : 0) + (peakRms < 0.28 ? 0.5 : 0);
  // meow: short, tonal, mid
  scores.meow = (durSec > 0.15 && durSec < 0.8 ? 1 : 0) + (1 - flat) + (mid > 0.4 ? 1 : 0) + (centroid > 500 && centroid < 1800 ? 0.8 : 0);

  let bestK: SoundClass = 'bark', bestV = -1, total = 0;
  (Object.keys(scores) as SoundClass[]).forEach((k) => { total += scores[k]; if (scores[k] > bestV) { bestV = scores[k]; bestK = k; } });
  const conf = total > 0 ? Math.min(0.97, 0.42 + (bestV / total) * 0.6) : 0.3;
  return { sound: bestK, conf };
}
