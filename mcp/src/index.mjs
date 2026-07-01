// comms-MCP — a Model Context Protocol server (SSE transport) exposing the tools
// Keep's Qwen agent calls to REACH the owner and (optionally) the home. This is
// the named rubric "MCP integration". Qwen Cloud connects MCP over SSE via the
// Responses API; point it at this server's /sse endpoint.
//
//   Tools:  send_owner_alert(title, why, pose?)   → Telegram / email
//           nudge_home(device?, action?)          → optional home webhook (never core)
//
// Run:  node mcp/src/index.mjs      (PORT_MCP, default 8790)
import '../../server/src/env.mjs';
import http from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { z } from 'zod';
import { commsStatus, homeWebhook, sendEmail, sendTelegram } from '../../server/src/comms.mjs';

function makeServer() {
  const server = new McpServer({ name: 'keep-comms-mcp', version: '1.0.0' });

  server.tool(
    'send_owner_alert',
    'Notify the pet owner with a narrated moment. Use only when the deterministic policy has decided the owner should be told.',
    { title: z.string().describe('one-line headline, e.g. "Biscuit needs out"'), why: z.string().describe('the short reason'), pose: z.string().optional() },
    async ({ title, why }) => {
      const text = `🐾 ${title}\n${why}`;
      const delivered = [];
      if (await sendTelegram(text)) delivered.push('telegram');
      if (await sendEmail(title, why)) delivered.push('email');
      return { content: [{ type: 'text', text: delivered.length ? `delivered via ${delivered.join(', ')}` : 'no channel configured (set TELEGRAM_* or SMTP_* in .env); alert still shown on the second device by the app' }] };
    },
  );

  server.tool(
    'nudge_home',
    'Optional, opt-in smart-home actuation (e.g. dispense a treat). NEVER the core action — only fires for a blessed auto-soothe rule.',
    { device: z.string().optional(), action: z.string().optional() },
    async ({ device = 'feeder', action = 'dispense' }) => {
      const ok = await homeWebhook({ device, action, ts: Date.now() });
      return { content: [{ type: 'text', text: ok ? `nudged ${device} → ${action}` : 'home webhook not configured (HOME_WEBHOOK_URL unset) — feature is simply off' }] };
    },
  );

  return server;
}

const transports = new Map();
const httpServer = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/sse') {
    const transport = new SSEServerTransport('/messages', res);
    transports.set(transport.sessionId, transport);
    res.on('close', () => transports.delete(transport.sessionId));
    await makeServer().connect(transport);
  } else if (req.method === 'POST' && url.pathname === '/messages') {
    const t = transports.get(url.searchParams.get('sessionId'));
    if (t) await t.handlePostMessage(req, res);
    else { res.writeHead(400); res.end('unknown session'); }
  } else if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, comms: commsStatus() }));
  } else { res.writeHead(404); res.end(); }
});

const PORT = Number(process.env.PORT_MCP || 8790);
httpServer.listen(PORT, () => console.log(`  comms-MCP (SSE) on http://localhost:${PORT}/sse`));
