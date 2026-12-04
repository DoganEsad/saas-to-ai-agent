// THE TOOL LOOP, written by hand. This is the core of every agent, and of MCP later.
//
//   1. send messages + tool definitions to the model
//   2. model answers with tool_calls (name + JSON arguments)  -> or with a final text answer: STOP
//   3. WE validate the arguments and run the functions
//   4. we append the results as "tool" messages
//   5. back to 1, until a final answer or the step limit
import { callModel, modelLabel } from './providers.ts'; // Step 8: Groq, Gemini or Claude
export { modelLabel };
import { TOOLS, toDefinitions, companyName, type Ctx, type Tool } from './tools.ts';
import { TODAY } from './fake-db.ts';

const LANGUAGE_NAME = { en: 'English', pl: 'Polish', tr: 'Turkish' } as const;

type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };

export type StepInfo = { step: number; promptTokens: number; completionTokens: number; cacheRead?: number; cacheWrite?: number; toolCalls: { name: string; args: string }[] };
export type AgentOptions = { maxSteps?: number; breakTool?: string; tools?: Tool[]; extraRules?: string;
  onStep?: (info: StepInfo) => void; quiet?: boolean }; // tools: default = the Step 3 tools; extraRules: added by later steps

function systemPrompt(ctx: Ctx, extraRules = '') {
  return `You are the SadaKart Copilot for the café "${companyName(ctx)}". You help the owner understand their loyalty card data.
Today is ${TODAY.toISOString().slice(0, 10)} (${TODAY.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })}). Weeks start on Monday.

Rules:
- Every number you mention must come from a tool result. Never guess or estimate numbers.
- Call tools as many times as needed.
- When you need several lookups that do not depend on each other (for example a group's members AND a customer's id),
  request ALL of them in the SAME step as parallel tool calls. Only wait for a result when the next call needs it.
- If a tool returns an error, read it, fix your call and try again.
- You can only see this café's data. If the owner asks about another business or café, do not call any tool:
  reply that you only have access to ${companyName(ctx)}'s data.
- If a name matches several customers, ask the owner which one they mean.
- For "how do I..." questions about using SadaKart, or about past campaigns, use search_knowledge if available.
  Answer ONLY from the returned text and cite the source title in [brackets]. If nothing relevant is found, say so.
- Never show internal ids (like cafe_lipa_cus_001) to the owner. Use customer names.
- ALWAYS answer in ${LANGUAGE_NAME[ctx.language]}, whatever language the data or names are in. Be brief: the owner is busy and not technical.${extraRules ? '\n' + extraRules : ''}`;
}

// Run ONE tool call safely. Whatever goes wrong becomes a RESULT for the model, never a crash.
async function executeTool(call: ToolCall, ctx: Ctx, opts: AgentOptions, tools: Tool[]): Promise<unknown> {
  const tool = tools.find(t => t.name === call.function.name);
  if (!tool) return { error: `Unknown tool "${call.function.name}". Available: ${tools.map(t => t.name).join(', ')}` };

  let raw: unknown;
  try { raw = JSON.parse(call.function.arguments || '{}'); }
  catch { return { error: 'Arguments were not valid JSON.' }; }

  // The model chose these arguments: treat them like user input and validate.
  const parsed = tool.input.safeParse(raw);
  if (!parsed.success) {
    return { error: 'Invalid arguments: ' + parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ') };
  }

  try {
    if (opts.breakTool === tool.name) { opts.breakTool = undefined; throw new Error('Database timeout after 5000 ms'); } // demo: fails once
    return await tool.run(parsed.data, ctx); // ctx (companyId) comes from US, not from the model
  } catch (e) {
    return { error: `Tool failed: ${(e as Error).message}. You may retry once.` };
  }
}

export async function runAgent(question: string, ctx: Ctx, opts: AgentOptions = {}): Promise<string> {
  const maxSteps = opts.maxSteps ?? 8;
  const tools = opts.tools ?? TOOLS;
  const definitions = toDefinitions(tools);
  const messages: any[] = [
    { role: 'system', content: systemPrompt(ctx, opts.extraRules) },
    { role: 'user', content: question },
  ];

  for (let step = 1; step <= maxSteps; step++) {
    const data = await callModel(messages, definitions);
    const msg = data.message;
    const u = data.usage;
    if (!opts.quiet) console.log(`\n  ── step ${step}  (tokens in ${u.prompt_tokens}, out ${u.completion_tokens})`);

    const toolCalls: ToolCall[] = msg.tool_calls ?? [];
    // Step 8: report every step to whoever is watching (an eval, a monitoring log...)
    opts.onStep?.({ step, promptTokens: u.prompt_tokens ?? 0, completionTokens: u.completion_tokens ?? 0, cacheRead: u.cache_read, cacheWrite: u.cache_write,
      toolCalls: toolCalls.map(c => ({ name: c.function.name, args: c.function.arguments })) });
    if (toolCalls.length === 0) {
      if (!opts.quiet) console.log('  🏁 model gave its final answer');
      return msg.content ?? '';
    }

    // Keep the assistant's tool request in the history: the model is stateless (Step 1!).
    messages.push({ role: 'assistant', content: msg.content ?? null, tool_calls: toolCalls, raw: msg.raw }); // raw: Claude's own blocks

    // Several independent calls in one step? Run them in parallel.
    const results = await Promise.all(toolCalls.map(c => executeTool(c, ctx, opts, tools)));

    toolCalls.forEach((call, i) => {
      const resultText = JSON.stringify(results[i]);
      if (!opts.quiet) {
        console.log(`  🔧 ${call.function.name}(${call.function.arguments})`);
        console.log(`     → ${resultText.length > 220 ? resultText.slice(0, 220) + '…' : resultText}`);
      }
      // tool_call_id links each result to the request it answers.
      messages.push({ role: 'tool', tool_call_id: call.id, content: resultText });
    });
  }
  return `(stopped: reached the limit of ${maxSteps} steps without a final answer)`;
}
