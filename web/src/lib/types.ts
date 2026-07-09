// types.ts — the shared data model. The reflex emits ReflexEvents on-device;
// the (deterministic) policy escalates some to a Situation (cloud Qwen, or the
// honest local interpreter offline); everything is written to the Timeline.
import type { SoundClass } from '../art/palette';

export type Zone = 'door' | 'bed' | 'bowl' | 'window' | 'room';
export type PetPose = 'stand' | 'sit' | 'nap' | 'door';

export interface ReflexEvent {
  id: string;
  ts: number;
  modality: 'vision' | 'audio';
  // vision
  present?: boolean;
  petClass?: string; // 'dog' | 'cat' | ...
  zone?: Zone;
  pose?: PetPose;
  motion?: number; // 0..1 frame-diff energy
  conf?: number; // detector confidence 0..1
  bbox?: [number, number, number, number]; // normalized x,y,w,h
  // audio
  sound?: SoundClass;
  audioConf?: number;
  loud?: boolean; // above VAD/energy gate
  label: string; // short human summary
  interesting?: boolean; // policy: should this escalate?
  safety?: boolean; // policy: latency-critical (crash/alarm) → local instant alert
}

export interface Situation {
  behaviour: string;
  need: string;
  mood: string;
  urgency: 0 | 1 | 2 | 3;
  confidence: number; // %
  why: string;
  source: 'qwen' | 'local';
  ts: number;
}

export type TimelineType =
  | 'sighting' | 'sound' | 'reading' | 'message' | 'action'
  | 'offline' | 'backfill' | 'alert' | 'system';

export interface TimelineEvent {
  id: string;
  ts: number;
  type: TimelineType;
  pose?: PetPose | 'offline';
  title: string;
  meta?: string;
  offline?: boolean;
  situation?: Situation;
  data?: Record<string, unknown>;
}

export interface AutoSoothe { storm: boolean; door: boolean; feeder: boolean; }
export interface Comms { telegram: boolean; email: boolean; secondPhone: boolean; }
export interface Guards { neverVet: true; needNod: true; maxCloudPerHour: number; }

export interface Settings {
  pet: string;
  voice: string;
  privacy: 'local' | 'blur';
  blurFaces: true; // locked ON
  autoSoothe: AutoSoothe;
  sounds: Record<SoundClass, boolean>;
  urgencyThreshold: 1 | 2 | 3;
  quietHours: [number, number]; // [startHour, endHour]
  comms: Comms;
  guards: Guards;
  retention: '7d' | '30d' | 'forever';
  onboarded: boolean;
  pairCode: string;
}

export interface Meters {
  fps: number;
  latMs: number;
  kbCloud: number; // KB sent to cloud this hour
  cloudCalls: number; // cloud calls this hour
  queue: number; // offline events queued
  crashLat: number; // last local crash-alert latency, s
  e2e: number; // last event→alert latency, s
  backfillLat: number; // last reconnect back-fill latency, s
}

export interface CalibItem { id: string; label: string; vector: number[] | null; feat: number[]; ts: number; }

export const DEFAULT_SETTINGS: Settings = {
  pet: 'Biscuit',
  voice: 'Hearth',
  privacy: 'local',
  blurFaces: true,
  autoSoothe: { storm: true, door: true, feeder: false },
  sounds: { bark: true, whine: true, meow: true, crash: true, alarm: true, doorbell: true },
  urgencyThreshold: 2,
  quietHours: [22, 7],
  comms: { telegram: true, email: true, secondPhone: false },
  guards: { neverVet: true, needNod: true, maxCloudPerHour: 30 },
  retention: '30d',
  onboarded: false,
  pairCode: '',
};
