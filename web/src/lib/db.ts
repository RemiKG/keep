// db.ts — on-device persistence (IndexedDB). The paper timeline is an append-only
// log (exportable as NDJSON); settings + per-pet calibration + the offline queue
// live here too. Raw audio/video is NEVER stored — only distilled records.
import { openDB, type IDBPDatabase } from 'idb';
import type { Settings, TimelineEvent, ReflexEvent, CalibItem } from './types';
import { DEFAULT_SETTINGS } from './types';

const DB_NAME = 'keep';
const DB_VER = 1;
let _db: Promise<IDBPDatabase> | null = null;

function db() {
  if (!_db) {
    _db = openDB(DB_NAME, DB_VER, {
      upgrade(d) {
        d.createObjectStore('kv');
        const tl = d.createObjectStore('timeline', { keyPath: 'id' });
        tl.createIndex('ts', 'ts');
        d.createObjectStore('queue', { keyPath: 'id' });
        d.createObjectStore('calib', { keyPath: 'id' });
      },
    });
  }
  return _db;
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

// ---- settings -------------------------------------------------------------
export async function getSettings(): Promise<Settings> {
  const s = (await (await db()).get('kv', 'settings')) as Settings | undefined;
  const merged = { ...DEFAULT_SETTINGS, ...(s || {}) };
  // lift quotas saved under an older, tighter default so nobody stays capped below it
  if (merged.guards.maxCloudPerHour < DEFAULT_SETTINGS.guards.maxCloudPerHour) merged.guards = { ...merged.guards, maxCloudPerHour: DEFAULT_SETTINGS.guards.maxCloudPerHour };
  return merged;
}
export async function saveSettings(s: Settings): Promise<void> {
  await (await db()).put('kv', s, 'settings');
}

// ---- timeline (append-only) -----------------------------------------------
export async function appendEvent(e: TimelineEvent): Promise<void> {
  await (await db()).put('timeline', e);
}
export async function listEvents(limit = 500): Promise<TimelineEvent[]> {
  const all = (await (await db()).getAllFromIndex('timeline', 'ts')) as TimelineEvent[];
  return all.slice(-limit).reverse(); // newest first
}
export async function timelineNDJSON(): Promise<string> {
  const all = (await (await db()).getAllFromIndex('timeline', 'ts')) as TimelineEvent[];
  return all.map((e) => JSON.stringify(e)).join('\n');
}
export async function pruneRetention(retention: Settings['retention']): Promise<void> {
  if (retention === 'forever') return;
  const days = retention === '7d' ? 7 : 30;
  const cutoff = Date.now() - days * 864e5;
  const d = await db();
  const all = (await d.getAllFromIndex('timeline', 'ts')) as TimelineEvent[];
  const tx = d.transaction('timeline', 'readwrite');
  for (const e of all) if (e.ts < cutoff) await tx.store.delete(e.id);
  await tx.done;
}

// ---- offline queue --------------------------------------------------------
export async function enqueue(e: ReflexEvent): Promise<void> {
  await (await db()).put('queue', e);
}
export async function queueDepth(): Promise<number> {
  return (await db()).count('queue');
}
export async function drainQueue(): Promise<ReflexEvent[]> {
  const d = await db();
  const items = (await d.getAll('queue')) as ReflexEvent[];
  await d.clear('queue');
  return items.sort((a, b) => a.ts - b.ts);
}

// ---- per-pet calibration (this pet's "out" whine vs "hungry" whine) -------
export async function saveCalib(item: CalibItem): Promise<void> {
  await (await db()).put('calib', item);
}
export async function allCalib(): Promise<CalibItem[]> {
  return (await (await db()).getAll('calib')) as CalibItem[];
}
export function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}
/** Match a fresh feature/vector against this pet's labeled history. */
export async function matchCalib(vector: number[] | null, feat: number[]): Promise<{ label: string; score: number } | null> {
  const items = await allCalib();
  if (!items.length) return null;
  let best: { label: string; score: number } | null = null;
  for (const it of items) {
    const a = vector && it.vector ? vector : feat;
    const b = vector && it.vector ? it.vector : it.feat;
    const s = cosine(a, b);
    if (!best || s > best.score) best = { label: it.label, score: s };
  }
  return best;
}

// ---- wipe (everything, from the device) -----------------------------------
export async function wipeAll(): Promise<void> {
  const d = await db();
  await Promise.all([d.clear('timeline'), d.clear('queue'), d.clear('calib'), d.delete('kv', 'settings')]);
}

export function downloadNDJSON(text: string, name = 'keep-timeline.ndjson'): void {
  const blob = new Blob([text], { type: 'application/x-ndjson' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
