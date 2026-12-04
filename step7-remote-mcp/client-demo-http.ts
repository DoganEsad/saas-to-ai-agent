// Step 7: connect to the HTTP server as 5 different callers and see what each one gets.
// Start the server first (other Terminal tab):
//   node --experimental-strip-types --no-warnings --env-file=../.env server-http.ts
// Then:
//   node --experimental-strip-types --no-warnings client-demo-http.ts
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const URL_ = new URL(`http://localhost:${process.env.MCP_PORT ?? 3333}/mcp`);

async function as(label: string, token: string | null, calls: [string, object][]) {
  console.log(`\n================ ${label}`);
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const client = new Client({ name: 'client-demo-http', version: '1.0.0' });
  try {
    await client.connect(new StreamableHTTPClientTransport(URL_, { requestInit: { headers } }));
  } catch (e) {
    console.log(`⛔ could not connect: ${(e as Error).message}`);
    return;
  }
  const { tools } = await client.listTools();
  console.log(`🧰 ${tools.length} tools: ${tools.map(t => t.name).join(', ')}`);
  for (const [name, args] of calls) {
    const r: any = await client.callTool({ name, arguments: args });
    console.log(`🔧 ${name} → ${r.isError ? '❌ ' : ''}${r.content[0].text.slice(0, 180)}`);
  }
  await client.close();
}

await as('Anonymous visitor (no token)', null, [
  ['search_knowledge', { query: 'what is SadaKart' }],
  ['search_knowledge', { query: 'supplier discount code' }],      // Durak's secret: must NOT appear
  ['get_visit_stats', { range: { period: 'last_week' } }],   // not in the list: must fail
]);
await as('Kawiarnia Pod Lipą: OWNER', 'demo-lipa-owner', [
  ['get_visit_stats', { range: { period: 'last_week' } }],
  ['search_knowledge', { query: 'win-back campaign results' }], // help + THEIR campaigns
]);
await as('Kawiarnia Pod Lipą: STAFF', 'demo-lipa-staff', [
  ['draft_campaign', { name: 'Test', message: 'Hi {name}, come back!', audience: { type: 'all' } }], // not allowed
]);
await as('Kahve Durağı: OWNER (other café)', 'demo-durak-owner', [
  ['get_visit_stats', { range: { period: 'last_week' } }],      // DURAK's numbers, not Lipa's
  ['search_knowledge', { query: 'supplier discount code' }],    // its own secret campaign is fine for IT
]);
await as('Stolen / wrong token', 'demo-lipa-ownr', []);
