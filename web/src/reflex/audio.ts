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
