// engine.ts — the always-on reflex. Owns the (hidden) camera + mic, runs the
// shadow transform every animation frame, the vision detector ~15–18×/s, and the
// audio classifier ~25×/s, and emits distilled ReflexEvents + live meters. The
// raw <video> is created off-DOM and never rendered or uploaded; only the
// silhouette (on the caller's canvas) and distilled events ever exist elsewhere.
import type { ReflexEvent } from '../lib/types';
import { uid } from '../lib/db';
import { createSilhouette } from './shadow';
import { AudioReflex } from './audio';
import { loadVision, detect, visionBackend, type VisionRead } from './vision';
import { blurredKeyframe } from './faceblur';

export interface EngineCbs {
  onReflex: (ev: ReflexEvent) => void;
  onMeters: (m: { fps?: number; latMs?: number; backend?: string; motion?: number; rms?: number }) => void;
  onStatus: (s: string) => void;
}

const ZONE_LABEL: Record<string, string> = { door: 'at the door', window: 'by the window', bowl: 'at the bowl', bed: 'on the bed', room: 'in the room' };
const POSE_LABEL: Record<string, string> = { nap: 'napping', sit: 'sitting', stand: 'standing', door: 'at the door' };

export class ReflexEngine {
  private video = document.createElement('video');
  private canvas: HTMLCanvasElement | null = null;
  private stream: MediaStream | null = null;
  private sil = createSilhouette();
  private audio = new AudioReflex();
  private raf = 0;
  private audioTimer = 0;
  private meterTimer = 0;
  private running = false;
  private lastDetect = 0;
  private frames = 0;
  private lastFpsAt = 0;
  private lats: number[] = [];
  private last: VisionRead | null = null;
  private lastEmitAt = 0;
  hasVideo = false;
  hasAudio = false;

  constructor(private cbs: EngineCbs) {
    this.video.muted = true; this.video.playsInline = true; this.video.autoplay = true;
    this.video.setAttribute('playsinline', ''); this.video.style.display = 'none';
  }

  setCanvas(c: HTMLCanvasElement | null) { this.canvas = c; }
  getVideo() { return this.video; }
  privacyOk() { return this.hasVideo; }

  async start(): Promise<{ video: boolean; audio: boolean; error?: string }> {
    if (this.running) return { video: this.hasVideo, audio: this.hasAudio };
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch {
      // try one at a time (a device may lack a camera OR deny one track)
      try { this.stream = await navigator.mediaDevices.getUserMedia({ video: true }); } catch { /* */ }
      if (!this.stream) { try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { /* */ } }
    }
    if (!this.stream) { this.cbs.onStatus('Camera & microphone are off — grant access to keep watch.'); return { video: false, audio: false, error: 'denied' }; }
    this.hasVideo = this.stream.getVideoTracks().length > 0;
    this.hasAudio = this.stream.getAudioTracks().length > 0;
    // Start the loops IMMEDIATELY so the shadow comes alive at once; the neural
    // detector warms up in the background (detect() no-ops until it's ready).
    if (this.hasVideo) { this.video.srcObject = this.stream; try { await this.video.play(); } catch { /* */ } void loadVision(); }
    if (this.hasAudio) { await this.audio.start(this.stream); }
    this.running = true;
    this.loop();
    this.audioTimer = window.setInterval(() => this.pollAudio(), 40);
    this.meterTimer = window.setInterval(() => this.pushMeters(), 500);
    this.cbs.onMeters({ backend: visionBackend() });
    return { video: this.hasVideo, audio: this.hasAudio };
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    clearInterval(this.audioTimer); clearInterval(this.meterTimer);
    this.audio.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }

  /** Resume a suspended AudioContext (call from a user gesture). */
  async resumeAudio() { try { await (this.audio as any).ctx?.resume?.(); } catch { /* */ } }

  private curMotion = 0;
  private loop = () => {
    if (!this.running) return;
    const now = performance.now();
    if (this.canvas && this.hasVideo) {
      const ctx = this.canvas.getContext('2d');
      if (ctx) { this.curMotion = this.sil.draw(this.video, ctx); }
      this.frames++;
    }
    // detection at ~18/s
    if (this.hasVideo && now - this.lastDetect > 55) {
      this.lastDetect = now;
      const t0 = performance.now();
      detect(this.video, this.curMotion).then((read) => {
        const dt = performance.now() - t0;
        this.lats.push(dt); if (this.lats.length > 30) this.lats.shift();
        this.onVision(read);
      }).catch(() => { /* */ });
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private onVision(read: VisionRead) {
    const prev = this.last;
    this.last = read;
    // status line
    if (read.present) this.cbs.onStatus(`${cap(POSE_LABEL[read.pose || 'stand'])} ${ZONE_LABEL[read.zone || 'room']}`);
    else this.cbs.onStatus('Keeping watch — no pet in frame right now');
    // emit on meaningful change or every 5s heartbeat
    const changed = !prev || prev.present !== read.present || prev.zone !== read.zone || prev.pose !== read.pose;
    const heartbeat = Date.now() - this.lastEmitAt > 5000;
    if (!changed && !heartbeat) return;
    this.lastEmitAt = Date.now();
    if (!read.present) { this.emit({ modality: 'vision', present: false, motion: this.curMotion, label: 'no pet in frame' }); return; }
    this.emit({
      modality: 'vision', present: true, petClass: read.petClass, zone: read.zone, pose: read.pose,
      motion: this.curMotion, conf: read.conf, bbox: read.bbox,
      label: `${POSE_LABEL[read.pose || 'stand']} ${ZONE_LABEL[read.zone || 'room']}`,
    });
  }

  private pollAudio() {
    if (!this.hasAudio) return;
    const r = this.audio.poll();
    if (r.sound) this.emit({ modality: 'audio', sound: r.sound, audioConf: r.conf, loud: true, label: soundLabel(r.sound) });
  }

  private pushMeters() {
    const now = performance.now();
    if (this.lastFpsAt) {
      const fps = Math.round((this.frames * 1000) / (now - this.lastFpsAt));
      this.cbs.onMeters({ fps: this.hasVideo ? fps : 0, latMs: this.lats.length ? Math.round(median(this.lats)) : 0, motion: this.curMotion });
    }
    this.frames = 0; this.lastFpsAt = now;
  }

  private emit(partial: Omit<ReflexEvent, 'id' | 'ts'>) {
    this.cbs.onReflex({ id: uid(), ts: Date.now(), ...partial });
  }

  /** Opt-in only: a downscaled, face-blurred keyframe for cloud VL grounding. */
  async keyframe(): Promise<string | null> {
    if (!this.hasVideo) return null;
    return blurredKeyframe(this.video);
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
function soundLabel(sound: string): string {
  return ({ bark: 'a bark', whine: 'a low whine', meow: 'a meow', crash: 'a crash', alarm: 'the smoke alarm', doorbell: 'the doorbell' } as Record<string, string>)[sound] || sound;
}
