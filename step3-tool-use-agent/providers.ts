// Step 8: ONE agent loop, SEVERAL model providers. This file is the only place that knows the differences.
//   AGENT_PROVIDER=groq       (default)  GROQ_MODEL   e.g. openai/gpt-oss-120b
//   AGENT_PROVIDER=gemini                GEMINI_MODEL e.g. gemini-3.6-flash      (needs GEMINI_API_KEY)
//   AGENT_PROVIDER=anthropic             CLAUDE_MODEL e.g. claude-haiku-5-5      (needs ANTHROPIC_API_KEY)
//
// agent.ts speaks the OpenAI "chat completions" format (messages with tool_calls, role "tool" results).
// Groq and Gemini accept that format directly. Claude has its own format, so we translate both ways.
import type Anthropic from '@anthropic-ai/sdk'; // type only: the SDK itself is loaded only when Claude is used
import { fetchWithRetry } from '../step1-llm-basics/fetch-with-retry.ts';

export type ModelReply = {
  message: { content: string | null; tool_calls?: any[]; raw?: unknown }; // raw = provider's own blocks, sent back unchanged
  usage: { prompt_tokens: number; completion_tokens: number; cache_read?: number; cache_write?: number };
};

const provider = () => (process.env.AGENT_PROVIDER ?? 'groq') as 'groq' | 'gemini' | 'anthropic';
export function modelLabel(): string {
  const p = provider();
  if (p === 'gemini') return `gemini:${process.env.GEMINI_MODEL ?? 'gemini-3.6-flash'}`;
  if (p === 'anthropic') return `anthropic:${process.env.CLAUDE_MODEL ?? 'claude-haiku-5-5'}`;
  return `groq:${process.env.GROQ_MODEL ?? 'openai/gpt-oss-20b'}`;
}

export function callModel(messages: any[], tools: any[]): Promise<ModelReply> {
  const p = provider();
  if (p === 'anthropic') return callAnthropic(messages, tools);
  return callOpenAICompatible(messages, tools, p);
}

// ---------------------------------------------------------------- Groq + Gemini (OpenAI-compatible endpoints)
async function callOpenAICompatible(messages: any[], tools: any[], p: 'groq' | 'gemini'): Promise<ModelReply> {
  const isGroq = p === 'groq';
  const model = isGroq ? (process.env.GROQ_MODEL ?? 'openai/gpt-oss-20b') : (process.env.GEMINI_MODEL ?? 'gemini-3.6-flash');
  const url = isGroq ? 'https://api.groq.com/openai/v1/chat/completions'
                     : 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
  const key = isGroq ? process.env.GROQ_API_KEY : process.env.GEMINI_API_KEY;
  const body: any = { model, messages: messages.map(({ raw, ...m }) => m), tools, tool_choice: 'auto', temperature: 0.2 };
  if (isGroq) { body.parallel_tool_calls = true; body.max_completion_tokens = 2000; if (model.includes('gpt-oss')) body.reasoning_effort = 'low'; }
  const res = await fetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  const data: any = await res.json();
  if (!res.ok) throw new Error(`${p} ${res.status}: ${data.error?.message ?? JSON.stringify(data).slice(0, 200)}`);
  const msg = data.choices[0].message;
  return { message: { content: msg.content ?? null, tool_calls: msg.tool_calls }, usage: data.usage ?? { prompt_tokens: 0, completion_tokens: 0 } };
}

// ---------------------------------------------------------------- Claude (official SDK)
let client: Anthropic | null = null;
async function callAnthropic(messages: any[], tools: any[]): Promise<ModelReply> {
  if (!client) {
    const { default: AnthropicSDK } = await import('@anthropic-ai/sdk'); // needs: npm install @anthropic-ai/sdk
    client = new AnthropicSDK(); // reads ANTHROPIC_API_KEY; retries 429/5xx twice by itself
  }
  const model = process.env.CLAUDE_MODEL ?? 'claude-haiku-5-5';

  // 1. Translate OpenAI-format history -> Claude format
  const system = messages.find(m => m.role === 'system')?.content ?? '';
  const out: Anthropic.MessageParam[] = [];
  for (const m of messages) {
    if (m.role === 'user') out.push({ role: 'user', content: m.content });
    else if (m.role === 'assistant') {
      // Send Claude's own blocks back UNCHANGED (they include its thinking blocks, which must not be edited)
      out.push({ role: 'assistant', content: (m.raw as any) ?? m.content ?? '' });
    } else if (m.role === 'tool') {
      const block: Anthropic.ToolResultBlockParam = { type: 'tool_result', tool_use_id: m.tool_call_id, content: m.content };
      const last = out.at(-1);
      // All results of one step go in ONE user message (splitting them teaches Claude to stop calling tools in parallel)
      if (last?.role === 'user' && Array.isArray(last.content) && (last.content as any[])[0]?.type === 'tool_result') (last.content as any[]).push(block);
      else out.push({ role: 'user', content: [block] });
    }
  }
  const claudeTools: Anthropic.Tool[] = tools.map((t: any) => ({
    name: t.function.name, description: t.function.description, input_schema: t.function.parameters,
  }));

  // 2. Call. Caching: one breakpoint after the fixed part (tools + system prompt are rendered first), plus
  //    automatic caching for the growing conversation, so each step re-reads the previous step from cache.
  const res = await client.messages.create({
    model,
    max_tokens: 16000,
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    cache_control: { type: 'ephemeral' },
    tools: claudeTools,
    messages: out,
    output_config: { effort: (process.env.CLAUDE_EFFORT ?? 'medium') as any },
  } as any);
  // (No server-side `fallbacks` here on purpose: in an EVAL a silent switch to another model would mix up the scores.
  //  In production we'd turn fallbacks on.)

  // 3. Translate the reply back
  if (res.stop_reason === 'refusal') {
    return { message: { content: `(Claude declined this request: ${(res as any).stop_details?.category ?? 'no category'})` }, usage: usageOf(res) };
  }
  const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('\n') || null;
  const toolUses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
  return {
    message: {
      content: text,
      tool_calls: toolUses.length ? toolUses.map(b => ({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input) } })) : undefined,
      raw: res.content,
    },
    usage: usageOf(res),
  };
}
function usageOf(res: Anthropic.Message) {
  const u = res.usage;
  const read = u.cache_read_input_tokens ?? 0, write = u.cache_creation_input_tokens ?? 0;
  return { prompt_tokens: u.input_tokens + read + write, completion_tokens: u.output_tokens, cache_read: read, cache_write: write };
}
