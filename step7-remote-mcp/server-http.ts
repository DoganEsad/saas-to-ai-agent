// Step 7: the SadaKart MCP server over HTTP, with LOGIN. This is the shape of the production server.
//
// Step 6 (stdio):  Claude Desktop starts server.ts on YOUR laptop. The café comes from a config line.
// Step 7 (HTTP):   the server runs on OUR machine (later: SadaKart's servers). Anyone, anywhere, can connect,
//                    so every request must say WHO it is (a token), and the server decides what they may do.
//
// Run:  node --experimental-strip-types --no-warnings --env-file=../.env server-http.ts
// Then: node --experimental-strip-types --no-warnings client-demo-http.ts
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { TOOLS, type Ctx, type Tool } from '../step3-tool-use-agent/tools.ts';
import { CAMPAIGN_TOOLS } from '../step5-safe-actions/tools.ts';
import { search } from '../step4-rag/search.ts';
import { authenticate, type Identity } from './tokens.ts';

const PORT = Number(process.env.MCP_PORT ?? 3333);

// ---------------------------------------------------------------- the PUBLIC tool (no login needed)
// Help pages are public, like your website. Anonymous visitors get ONLY help docs; a logged-in café also
// gets its own past campaigns (Step 4's permission filter does that, by companyId).
function searchKnowledgeTool(identity: Identity | null): Tool {
  return {
    name: 'search_knowledge',
    description:
      'Search SadaKart\'s help pages: what SadaKart is, how stamps, rewards, wallet passes, notifications, branches, ' +
      'plans and limits work.' + (identity ? ' Also searches this café\'s past campaign messages and their results.' : '') +
      ' Returns the 5 most relevant passages with titles. Answer from them and cite the title.',
    input: z.object({ query: z.string().min(3).max(200).describe('A short search query') }),
    run: async ({ query }) => {
      const mode = process.env.GEMINI_API_KEY ? 'hybrid' : 'keyword'; // vector search needs the embedding API
      const hits = await search(query, identity?.companyId ?? '(anonymous)', {
        mode, source: identity ? undefined : 'help', // belt and braces: anonymous = help docs only
      });
      return hits.length ? { results: hits.map(h => ({ title: h.chunk.title, text: h.chunk.text })) }
                         : { results: [], note: 'Nothing relevant found.' };
    },
  };
}

// ---------------------------------------------------------------- which tools does THIS caller get?
// The tool LIST itself depends on who you are. A tool you don't get is a tool the model can't even try.
//   anonymous  -> search_knowledge
//   staff      -> + all read tools          (same as the CRM: staff can look, not send or plan campaigns)
//   owner/admin-> + draft_campaign          (still no send tool: sending stays in the CRM, Step 5)
function toolsFor(identity: Identity | null): Tool[] {
  const list = [searchKnowledgeTool(identity)];
  if (!identity) return list;
  list.push(...TOOLS, ...CAMPAIGN_TOOLS.filter(t => t.name !== 'draft_campaign'));
  if (identity.role === 'owner' || identity.role === 'admin') list.push(CAMPAIGN_TOOLS.find(t => t.name === 'draft_campaign')!);
  return list;
}

function buildServer(identity: Identity | null): McpServer {
  const server = new McpServer({ name: 'sadakart', version: '0.2.0' });
  const ctx: Ctx | null = identity ? { companyId: identity.companyId, language: 'en' } : null;
  for (const tool of toolsFor(identity)) {
    server.registerTool(tool.name, {
      description: tool.description,
      inputSchema: tool.input,
      annotations: { readOnlyHint: tool.name !== 'draft_campaign', destructiveHint: false, openWorldHint: false },
    }, async (args: any) => {
      // Audit: who called what. In production: the app's activity log.
      console.error(`🔧 ${identity ? `${identity.userId}@${identity.companyId}` : 'anonymous'} → ${tool.name} ${JSON.stringify(args)}`);
      try {
        const result = await tool.run(args, ctx as Ctx); // ctx from the TOKEN, never from the model
        const isError = !!result && typeof result === 'object' && 'error' in (result as object);
        return { content: [{ type: 'text', text: JSON.stringify(result) }], isError };
      } catch (e) {
        return { content: [{ type: 'text', text: `Tool failed: ${(e as Error).message}` }], isError: true };
      }
    });
  }
  return server;
}

// ---------------------------------------------------------------- rate limit (per caller)
// A public URL will be hammered: by bugs, by loops, by attackers. 60 requests per minute per token (or per IP).
const hits = new Map<string, number[]>();
function tooMany(key: string, limit = 60): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter(t => now - t < 60_000);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > limit;
}

// ---------------------------------------------------------------- HTTP
const json = (res: ServerResponse, status: number, body: object, headers: Record<string, string> = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers }).end(JSON.stringify(body));
};
async function readBody(req: IncomingMessage): Promise<unknown> {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 1_000_000) throw new Error('Body too large'); }
  return raw ? JSON.parse(raw) : undefined;
}

createServer(async (req, res) => {
  if (req.url !== '/mcp') return json(res, 404, { error: 'Not found. The MCP endpoint is /mcp' });
  // Stateless server: every request stands alone (simple to scale: any server instance can answer any request).
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' }, { Allow: 'POST' });

  // 1. WHO is it? A wrong token is a hard 401, never a silent downgrade to anonymous.
  const identity = authenticate(req.headers.authorization);
  if (identity === 'invalid') {
    // In real OAuth this header also points to our login server, so the client knows where to send the user.
    return json(res, 401, { error: 'invalid_token' }, { 'WWW-Authenticate': 'Bearer error="invalid_token"' });
  }
  // 2. Too many requests?
  if (tooMany(identity ? identity.userId : `ip:${req.socket.remoteAddress}`)) return json(res, 429, { error: 'Too many requests' });

  // 3. Build a server with exactly the tools THIS caller may use, and let the SDK handle the MCP message.
  try {
    const body = await readBody(req);
    const server = buildServer(identity);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  } catch (e) {
    console.error('Request failed:', (e as Error).message);
    if (!res.headersSent) json(res, 400, { error: 'Bad request' });
  }
}).listen(PORT, () => {
  console.error(`SadaKart MCP server (HTTP) on http://localhost:${PORT}/mcp`);
  console.error(`search: ${process.env.GEMINI_API_KEY ? 'hybrid (Gemini key found)' : 'keyword only (no GEMINI_API_KEY)'}`);
});
