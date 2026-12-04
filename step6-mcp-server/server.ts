// Step 6: the SadaKart tools as an MCP SERVER.
//
// Until now WE wrote the agent loop (step3-tool-use-agent/agent.ts) and called Groq ourselves.
// With MCP we only publish the TOOLS in a standard format. Any MCP client (Claude Desktop, Claude Code,
// Cursor, ChatGPT, our own app...) runs its own loop with its own model and calls our tools.
//
//   Step 3:  our loop + our model  --calls-->  our tools
//   Step 6:  THEIR loop + THEIR model  --MCP-->  our server  -->  the SAME tools
//
// Transport: stdio. The client starts this file as a child process and talks JSON-RPC over stdin/stdout.
// ⚠️ So NEVER console.log() here: stdout belongs to the protocol. Use console.error() for logs.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { TOOLS, companyName, type Ctx, type Tool } from '../step3-tool-use-agent/tools.ts';
import { CAMPAIGN_TOOLS } from '../step5-safe-actions/tools.ts';
import { RULES, listCampaigns } from '../step5-safe-actions/campaigns.ts';

// 🔐 WHO is calling? With a local stdio server, the person who installed it chooses the café in the config.
// That's fine for a demo on your own laptop, but NOT real security: anyone could type another companyId.
// Step 7 replaces this with a real login (OAuth / API token), exactly like a web app's session token.
const companyId = process.env.SADAKART_COMPANY_ID ?? 'cafe_lipa';
const ctx: Ctx = { companyId, language: (process.env.SADAKART_LANGUAGE as Ctx['language']) ?? 'en' };

const server = new McpServer({ name: 'sadakart', version: '0.1.0' });

// Step 5 risk tiers, told to the client as ANNOTATIONS. Clients use them to decide when to ask the user
// before running a tool. They are HINTS for the client, not security: the real guard is still that there is
// no send tool, and approveAndSend() only runs from a human screen.
const WRITE_TOOLS = new Set(['draft_campaign']);

function register(tool: Tool) {
  const isWrite = WRITE_TOOLS.has(tool.name);
  server.registerTool(tool.name, {
    description: tool.description,
    inputSchema: tool.input,            // the SAME Zod schema as Step 3: the SDK turns it into JSON Schema
    annotations: {
      readOnlyHint: !isWrite,
      destructiveHint: false,            // nothing we expose can destroy or send anything
      openWorldHint: false,              // only touches SadaKart data, not the internet
    },
  }, async (args: any) => {
    // The SDK has already validated args against inputSchema. ctx comes from US, never from the model.
    try {
      const result = await tool.run(args, ctx);
      const isError = !!result && typeof result === 'object' && 'error' in (result as object);
      return { content: [{ type: 'text', text: JSON.stringify(result) }], isError };
    } catch (e) {
      return { content: [{ type: 'text', text: `Tool failed: ${(e as Error).message}` }], isError: true };
    }
  });
}
for (const t of [...TOOLS, ...CAMPAIGN_TOOLS]) register(t);

// RESOURCE = read-only data the USER (or app) can attach as context. The model doesn't "call" it like a tool.
server.registerResource('campaign-rules', 'sadakart://campaign-rules', {
  title: 'Campaign rules', description: 'What campaigns are allowed and who can send them', mimeType: 'text/markdown',
}, async (uri) => ({
  contents: [{ uri: uri.href, text:
`# Campaign rules for ${companyName(ctx)}
- The assistant can only preview and draft. Only an owner or admin can send, in the SadaKart CRM.
- Max ${RULES.maxMessageLength} characters, no links, only the {name} placeholder.
- A customer gets at most 1 campaign per ${RULES.frequencyCapDays} days.
- Campaigns so far: ${listCampaigns(companyId).map(c => `${c.name} (${c.status})`).join(', ') || 'none'}` }],
}));

// PROMPT = a ready-made task the USER picks from a menu (in Claude Desktop: the "+" / slash menu).
server.registerPrompt('win-back', {
  title: 'Prepare a win-back campaign',
  description: 'Find customers who stopped coming and draft a campaign for them',
  argsSchema: { days: z.string().describe('Days without a visit, e.g. 30'), offer: z.string().describe('e.g. double stamps this week') },
}, ({ days, offer }) => ({
  messages: [{ role: 'user', content: { type: 'text', text:
    `Find customers who haven't visited in ${days} days. Preview the audience, then draft a short win-back ` +
    `campaign in Polish offering: ${offer}. Show me the draft and remind me to approve it in the CRM.` } }],
}));

await server.connect(new StdioServerTransport());
console.error(`SadaKart MCP server running for ${companyName(ctx)} (${companyId})`); // stderr, not stdout!
