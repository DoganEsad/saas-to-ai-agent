// Step 6: look at MCP from the CLIENT side. This is what Claude Desktop does under the hood, minus the model.
//   node --experimental-strip-types client-demo.ts
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

// 1. Start the server as a child process (exactly what Claude Desktop does with the config you give it).
const transport = new StdioClientTransport({
  command: process.execPath,
  args: ['--experimental-strip-types', '--no-warnings', new URL('./server.ts', import.meta.url).pathname],
  env: { ...process.env, SADAKART_COMPANY_ID: 'cafe_lipa' } as Record<string, string>,
});
const client = new Client({ name: 'client-demo', version: '1.0.0' });
await client.connect(transport); // handshake: "initialize" -> the server says what it supports

// 2. Discover: the client asks "what can you do?". The model will see exactly this list.
const { tools } = await client.listTools();
console.log(`🧰 ${tools.length} tools:`);
for (const t of tools) console.log(`   ${t.annotations?.readOnlyHint ? '👀 read ' : '✍️  write'}  ${t.name}`);
const { resources } = await client.listResources();
const { prompts } = await client.listPrompts();
console.log(`📄 resources: ${resources.map(r => r.uri).join(', ')}`);
console.log(`💬 prompts:   ${prompts.map(p => p.name).join(', ')}`);

// 3. Call tools, as a model would after choosing them.
const show = async (name: string, args: object) => {
  const r: any = await client.callTool({ name, arguments: args });
  console.log(`\n🔧 ${name}(${JSON.stringify(args)})${r.isError ? '  ❌ isError' : ''}\n   → ${r.content[0].text.slice(0, 200)}`);
};
await show('preview_audience', { audience: { type: 'lapsed', days: 30 } });
await show('list_lapsed_customers', { days_inactive: 30 });
await show('preview_audience', { audience: { type: 'group', groupName: 'VIP' } }); // another café's group
await show('send_campaign', { id: 'cmp_002' });                                    // doesn't exist. On purpose.

// 4. Read a resource, as an app would attach it.
const res: any = await client.readResource({ uri: 'sadakart://campaign-rules' });
console.log(`\n📄 sadakart://campaign-rules\n${res.contents[0].text}`);

await client.close();
