// env.mjs — load repo/.env into process.env BEFORE anything reads it. Uses
// Node's built-in loader (no dependency). Imported first by index.mjs so the
// Qwen client + comms see their config. Secrets live only in .env (never committed).
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
for (const p of [resolve(here, '../../.env'), resolve(process.cwd(), '.env')]) {
  try { process.loadEnvFile(p); break; } catch { /* no .env here — fine, we degrade honestly */ }
}
