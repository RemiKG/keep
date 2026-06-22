// interpret.ts — the deterministic LOCAL read, used offline or when the cloud
// cortex is off. It is honest about being dumber than Qwen: it reasons only over
// what the on-device reflex actually saw/heard, and says so. This is graceful
// degradation, clearly labelled 'local' — never a stand-in dressed up as Qwen.
import type { ReflexEvent, Situation } from './types';

export function localInterpret(events: ReflexEvent[], pet: string): Situation {
  const vis = [...events].reverse().find((e) => e.modality === 'vision' && e.present);
  const snd = [...events].reverse().find((e) => e.modality === 'audio' && e.sound);
  const zone = vis?.zone;
  const pose = vis?.pose;
  const sound = snd?.sound;
  const conf = Math.round(60 + (vis?.conf ? vis.conf * 20 : 0));

  let behaviour = 'Resting in the room';
  let need = 'Nothing right now';
  let mood = 'Calm';
  let urgency: Situation['urgency'] = 0;
  let why = 'On-device read only (cloud off): calm, low movement.';

  if (sound === 'crash' || sound === 'alarm') {
    behaviour = sound === 'alarm' ? 'The smoke alarm is sounding' : 'A loud crash';
    need = 'Check in now'; mood = 'Startled'; urgency = 3;
    why = `${sound} detected on-device — fired a local alert instantly, no cloud needed.`;
  } else if (zone === 'door' || pose === 'door') {
    behaviour = sound === 'whine' ? 'At the door, low whine' : 'Waiting at the door';
    need = 'Out — and a little reassurance'; mood = sound === 'whine' ? 'Restless' : 'Alert'; urgency = 2;
    why = `${pet} is at the door${sound === 'whine' ? ' with a whine' : ''}, and keeps returning there — likely needs out. (Local read: no time-of-day or weather context offline.)`;
  } else if (sound === 'whine') {
    behaviour = 'A low whine'; need = 'Wants something — unsure what'; mood = 'Unsettled'; urgency = 1;
    why = "Heard a whine but can't place the cause offline — I'd ask you which whine this is.";
  } else if (sound === 'bark') {
    behaviour = 'One bark'; need = 'Something caught his attention'; mood = 'Alert'; urgency = 1;
    why = 'A brief bark — likely a passer-by or a noise outside.';
  } else if (sound === 'doorbell') {
    behaviour = 'The doorbell rang'; need = 'Someone at the door'; mood = 'Alert'; urgency = 1;
    why = 'Doorbell detected on-device.';
  } else if (sound === 'meow') {
    behaviour = 'A meow'; need = 'Wants attention or food'; mood = 'Chatty'; urgency = 1;
    why = 'A meow — often attention or the bowl.';
  } else if (pose === 'nap') {
    behaviour = `Napping${zone === 'bed' ? ' on the bed' : ''}`; need = 'Nothing right now'; mood = 'Calm'; urgency = 0;
    why = 'Lying still for a while — resting.';
  } else if (vis?.present) {
    behaviour = `Moving around the room`; need = 'Just pottering'; mood = 'Content'; urgency = 0;
    why = 'Up and about, no distress signals.';
  }
  return { behaviour, need, mood, urgency, confidence: Math.min(88, conf), why, source: 'local', ts: Date.now() };
}

/** The spoken line for the ACT step. Canonical for the door/out beat. */
export function pickSpokenLine(sit: Situation, pet: string): string {
  const n = (sit.need + ' ' + sit.mood + ' ' + sit.behaviour).toLowerCase();
  if (/out|door|walk/.test(n)) return `I'm coming home soon, ${pet}.`;
  if (/anxious|storm|thunder|startled|scared/.test(n)) return `It's okay, ${pet}. I'm right here.`;
  if (/food|bowl|hungry/.test(n)) return `Dinner's coming, ${pet}. Hang tight.`;
  return `Good ${pet}. I'll be home soon.`;
}

/** A plain-language back-fill summary of what was queued while offline. */
export function summarizeQueue(events: ReflexEvent[], pet: string): { title: string; from?: string; to?: string } {
  if (!events.length) return { title: 'Nothing to report — quiet while offline.' };
  const times = events.map((e) => e.ts).sort((a, b) => a - b);
  const barks = events.filter((e) => e.sound === 'bark').length;
  const whines = events.filter((e) => e.sound === 'whine').length;
  const naps = events.filter((e) => e.pose === 'nap').length;
  const parts: string[] = [];
  if (naps) parts.push('napped a while');
  if (barks) parts.push(`${barks} bark${barks > 1 ? 's' : ''}`);
  if (whines) parts.push(`${whines} whine${whines > 1 ? 's' : ''}`);
  if (!parts.length) parts.push('kept watch, mostly calm');
  const hhmm = (t: number) => new Date(t).toTimeString().slice(0, 5);
  return { title: `While you were offline: ${parts.join(', ')} — otherwise calm.`, from: hhmm(times[0]), to: hhmm(times[times.length - 1]) };
}
