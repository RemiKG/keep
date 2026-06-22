// speak.ts — the ACT step, locally, through the phone speaker. The preset voice
// always works: Qwen TTS when the cloud key is present (real WAV played through
// the speaker), else the browser's own Web Speech synthesis. Owner voice-clone
// is opt-in and routes through the same seam server-side; it never blocks core.
import { cloudTTS } from './api';
import { playWav } from './sound';

export type SpokenVia = 'qwen' | 'speech' | 'none';

let pickedVoice: SpeechSynthesisVoice | null = null;
function ensureVoices() {
  if (typeof speechSynthesis === 'undefined') return;
  const pick = () => {
    const vs = speechSynthesis.getVoices();
    pickedVoice = vs.find((v) => /en(-|_)?(GB|US)/i.test(v.lang) && /female|Samantha|Zira|Aria|Sonia|Libby/i.test(v.name)) || vs.find((v) => v.lang.startsWith('en')) || vs[0] || null;
  };
  pick();
  speechSynthesis.onvoiceschanged = pick;
}
ensureVoices();

/** Speak `line` in `voice`. Tries Qwen (if cloud on), falls back to Web Speech. */
export async function speak(line: string, voice: string, cloudOn: boolean): Promise<SpokenVia> {
  if (cloudOn) {
    const r = await cloudTTS(line, voice);
    if ('url' in r) { try { await playWav(r.url); return 'qwen'; } catch { /* fall through */ } }
  }
  if (typeof speechSynthesis !== 'undefined') {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(line);
      if (pickedVoice) u.voice = pickedVoice;
      u.rate = 0.98; u.pitch = 1.02;
      speechSynthesis.speak(u);
      return 'speech';
    } catch { /* */ }
  }
  return 'none';
}
