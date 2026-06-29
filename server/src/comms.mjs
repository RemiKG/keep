// comms.mjs — the owner-alert transports behind comms-MCP: Telegram, email (SMTP),
// and the optional home webhook. Each is behind an env seam and simply off when
// unset (the app degrades honestly and still shows the alert on the second device
// via SSE, which needs no third-party account).

export function commsStatus() {
  return {
    telegram: !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
    email: !!(process.env.SMTP_URL && process.env.ALERT_EMAIL_TO),
    webhook: !!process.env.HOME_WEBHOOK_URL,
  };
}

export async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return false;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text }), signal: AbortSignal.timeout(10_000),
    });
    return r.ok;
  } catch { return false; }
}

export async function sendEmail(subject, text) {
  const url = process.env.SMTP_URL, to = process.env.ALERT_EMAIL_TO;
  if (!url || !to) return false;
  try {
    const nodemailer = (await import('nodemailer')).default;
    const t = nodemailer.createTransport(url);
    await t.sendMail({ from: process.env.ALERT_EMAIL_FROM || to, to, subject, text });
    return true;
  } catch (e) { console.warn('[comms] email failed:', e.message); return false; }
}

export async function homeWebhook(payload) {
  const url = process.env.HOME_WEBHOOK_URL;
  if (!url) return false;
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(10_000) });
    return r.ok;
  } catch { return false; }
}
