// policy.ts — the deterministic edge policy: "reflex proposes, cloud reasons,
// you dispose." Only interesting moments escalate to the cloud; latency-critical
// safety (crash/alarm) fires LOCALLY and instantly with the LLM kept out of the
// loop; a quota caps cloud calls/hour. All plain, auditable rules — no model.
import type { ReflexEvent, Settings } from '../lib/types';

const SAFETY_SOUNDS = new Set(['crash', 'alarm']);

/** Latency-critical: must fire an instant local alert with zero cloud. */
export function isSafety(ev: ReflexEvent): boolean {
  return ev.modality === 'audio' && !!ev.sound && SAFETY_SOUNDS.has(ev.sound);
}

/** Should this event escalate to the cloud cortex at all? Keeps bandwidth ~KB/hr. */
export function isInteresting(ev: ReflexEvent, prev: ReflexEvent | null, s: Settings): boolean {
  if (ev.modality === 'audio') {
    if (!ev.sound) return false;
    if (!s.sounds[ev.sound]) return false; // owner muted this class
    return (ev.audioConf ?? 0) >= 0.4;
  }
  // vision: escalate on a meaningful change, not every frame
  if (!ev.present) return false;
  const zoneChanged = prev?.zone !== ev.zone;
  const poseChanged = prev?.pose !== ev.pose;
  const atDoor = ev.zone === 'door';
  const restless = (ev.motion ?? 0) > 0.35;
  return zoneChanged || poseChanged || atDoor || restless;
}

/** Quota guard: honest cost/latency cap. Caller tracks the timestamps. */
export function underQuota(callTimestamps: number[], maxPerHour: number): boolean {
  const cutoff = Date.now() - 3600_000;
  return callTimestamps.filter((t) => t > cutoff).length < maxPerHour;
}

/** Whether an owner ping is warranted, given urgency + threshold + quiet hours. */
export function shouldPing(urgency: number, s: Settings, now = new Date()): boolean {
  if (urgency < s.urgencyThreshold) return false;
  const h = now.getHours();
  const [qs, qe] = s.quietHours;
  const inQuiet = qs <= qe ? h >= qs && h < qe : h >= qs || h < qe;
  // urgency 3 overrides quiet hours; otherwise quiet hours suppress
  return urgency >= 3 ? true : !inQuiet;
}

/** Is a blessed auto-soothe pattern active for this situation? (→ act without asking) */
export function blessedAutoSoothe(need: string, mood: string, s: Settings): string | null {
  const n = (need + ' ' + mood).toLowerCase();
  if (s.autoSoothe.storm && /anxious|storm|thunder|scared/.test(n)) return 'storm';
  if (s.autoSoothe.door && /out|door|walk/.test(n)) return 'door';
  return null;
}
