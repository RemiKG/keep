// vision.ts — the on-device eyes. Real neural inference in the browser: a
// COCO-SSD detector (TensorFlow.js, WebGPU→WebGL→WASM/CPU) runs on the live
// camera and reports pet presence + a bounding box; from that we derive the
// room-zone and a coarse posture. Dumb on purpose: it emits signals, not meaning.
import * as tf from '@tensorflow/tfjs';
import type { ObjectDetection } from '@tensorflow-models/coco-ssd';
import type { Zone, PetPose } from '../lib/types';

let model: ObjectDetection | null = null;
let backend = '';
let loading: Promise<void> | null = null;

const ANIMALS = new Set(['dog', 'cat', 'bird', 'horse', 'sheep', 'cow', 'bear', 'teddy bear']);

export function visionBackend() { return backend; }

export async function loadVision(): Promise<boolean> {
  if (model) return true;
  if (!loading) {
    loading = (async () => {
      try { await import('@tensorflow/tfjs-backend-webgpu'); await tf.setBackend('webgpu'); await tf.ready(); backend = 'webgpu'; }
      catch { try { await tf.setBackend('webgl'); await tf.ready(); backend = 'webgl'; } catch { await tf.setBackend('cpu'); await tf.ready(); backend = 'cpu'; } }
      const cocoSsd = await import('@tensorflow-models/coco-ssd');
      model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
    })().catch((e) => { console.warn('vision load failed', e); model = null; });
  }
  await loading;
  return !!model;
}

export interface VisionRead {
  present: boolean;
  petClass?: string;
  conf?: number;
  bbox?: [number, number, number, number]; // normalized
  zone?: Zone;
  pose?: PetPose;
}

export async function detect(video: HTMLVideoElement, motion: number): Promise<VisionRead> {
  if (!model || !video.videoWidth) return { present: false };
  const preds = await model.detect(video, 8, 0.3);
  const vw = video.videoWidth, vh = video.videoHeight;
  let best: { c: string; s: number; b: [number, number, number, number] } | null = null;
  for (const p of preds) {
    if (!ANIMALS.has(p.class)) continue;
    if (!best || p.score > best.s) best = { c: p.class, s: p.score, b: p.bbox as [number, number, number, number] };
  }
  if (!best) return { present: false };
  const [x, y, w, h] = best.b;
  const nb: [number, number, number, number] = [x / vw, y / vh, w / vw, h / vh];
  const cx = nb[0] + nb[2] / 2, cy = nb[1] + nb[3] / 2;
  const zone = zoneOf(cx, cy);
  const pose = poseOf(zone, nb[2], nb[3], motion);
  return { present: true, petClass: best.c, conf: best.s, bbox: nb, zone, pose };
}

function zoneOf(cx: number, cy: number): Zone {
  if (cx > 0.62) return 'door';
  if (cx < 0.34 && cy < 0.55) return 'window';
  if (cy > 0.6) return cx < 0.5 ? 'bowl' : 'bed';
  return 'room';
}
function poseOf(zone: Zone, w: number, h: number, motion: number): PetPose {
  if (zone === 'door') return 'door';
  const aspect = w / Math.max(0.001, h);
  if (aspect > 1.35 && motion < 0.18) return 'nap';
  if (aspect < 0.85) return 'sit';
  return 'stand';
}
