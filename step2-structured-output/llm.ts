// Our small wrapper around the Gemini REST API. Every later step calls the model through here.
// Switching to Claude in production later = rewriting this one file, not the whole app.
import { fetchWithRetry } from '../step1-llm-basics/fetch-with-retry.ts';

export type GenerateOptions = {
  system: string;                 // system prompt (role, rules, output format)
  user: string;                   // the user message (task + data)
  jsonSchema?: object;            // if given, the model MUST answer with JSON matching it
  temperature?: number;
  maxOutputTokens?: number;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  timeoutMs?: number;
};

export type GenerateResult = {
  text: string;
  finishReason: string;           // STOP = finished normally. MAX_TOKENS = cut off!
  usage: { input: number; thinking: number; output: number };
  ms: number;
};

// Which provider? Set LLM_PROVIDER in .env: "groq" or "gemini". Everything else stays the same.
export async function generate(opts: GenerateOptions): Promise<GenerateResult> {
  const provider = process.env.LLM_PROVIDER ?? 'groq';
  if (provider === 'gemini') return generateGemini(opts);
  if (provider === 'groq') return generateGroq(opts);
  throw new Error(`Unknown LLM_PROVIDER "${provider}"`);
}

// ---------------------------------------------------------------- Groq
// Groq uses the OpenAI-compatible "chat completions" format, which many providers share.
async function generateGroq(opts: GenerateOptions): Promise<GenerateResult> {
  const model = process.env.GROQ_MODEL ?? 'openai/gpt-oss-20b';
  const body: any = {
    model,
    messages: [
      { role: 'system', content: opts.system },   // OpenAI format: system prompt is just the first message
      { role: 'user', content: opts.user },
    ],
    temperature: opts.temperature ?? 0.3,
    max_completion_tokens: opts.maxOutputTokens ?? 2000,
  };
  // Reasoning models (like gpt-oss) take a reasoning_effort knob. Others reject it, so only send it to them.
  if (model.includes('gpt-oss')) {
    body.reasoning_effort = opts.thinkingLevel === 'high' ? 'high' : opts.thinkingLevel === 'medium' ? 'medium' : 'low';
  }
  if (opts.jsonSchema) {
    body.response_format = { type: 'json_schema', json_schema: { name: 'output', schema: opts.jsonSchema } };
  }

  const started = Date.now();
  let res = await callGroq(body, opts.timeoutMs);
  let data: any = await res.json();

  // Not every Groq model supports json_schema. Fall back to plain JSON mode + schema in the prompt.
  if (res.status === 400 && opts.jsonSchema && /response_format|json_schema/i.test(data.error?.message ?? '')) {
    console.log(`  (model ${model} has no json_schema support, falling back to json_object mode)`);
    body.response_format = { type: 'json_object' };
    body.messages[0].content += `\n\nReply with a JSON object matching this JSON Schema:\n${JSON.stringify(opts.jsonSchema)}`;
    res = await callGroq(body, opts.timeoutMs);
    data = await res.json();
  }
  // Groq checks the JSON on ITS side. If the model's output breaks the schema (e.g. it was cut off),
  // Groq returns 400 json_validate_failed. That is a bad ANSWER, not a broken request, so we hand it
  // back as a failed attempt and let summarize.ts do its repair retry instead of crashing.
  if (res.status === 400 && data.error?.code === 'json_validate_failed') {
    return {
      text: data.error.failed_generation ?? '',
      finishReason: 'INVALID_JSON',
      usage: { input: 0, thinking: 0, output: 0 },
      ms: Date.now() - started,
    };
  }
  if (!res.ok) throw new Error(`Groq ${res.status}: ${data.error?.message}`);

  const choice = data.choices?.[0];
  const u = data.usage ?? {};
  return {
    text: choice?.message?.content ?? '',
    // OpenAI format says "stop" / "length"; we translate to the same words as Gemini so the rest of our code doesn't care.
    finishReason: choice?.finish_reason === 'stop' ? 'STOP' : choice?.finish_reason === 'length' ? 'MAX_TOKENS' : String(choice?.finish_reason),
    usage: {
      input: u.prompt_tokens ?? 0,
      thinking: u.completion_tokens_details?.reasoning_tokens ?? 0,
      output: u.completion_tokens ?? 0,
    },
    ms: Date.now() - started,
  };
}

function callGroq(body: object, timeoutMs?: number) {
  return fetchWithRetry('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs ?? 30_000),
  });
}

// ---------------------------------------------------------------- Gemini
async function generateGemini(opts: GenerateOptions): Promise<GenerateResult> {
  const model = process.env.GEMINI_MODEL ?? 'gemini-3.8-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const generationConfig: any = {
    temperature: opts.temperature ?? 0.3,
    maxOutputTokens: opts.maxOutputTokens ?? 2000,
    thinkingConfig: { thinkingLevel: opts.thinkingLevel ?? 'minimal' },
  };
  if (opts.jsonSchema) {
    // Structured output: the provider constrains the model so the reply is JSON in this shape.
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseJsonSchema = opts.jsonSchema;
  }

  const started = Date.now();
  const res = await fetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: opts.system }] },
      contents: [{ role: 'user', parts: [{ text: opts.user }] }],
      generationConfig,
    }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000), // never wait 100 seconds again
  });
  const data: any = await res.json();
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${data.error?.message}`);

  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts ?? [])
    .filter((p: any) => !p.thought)
    .map((p: any) => p.text ?? '')
    .join('');
  const u = data.usageMetadata ?? {};
  return {
    text,
    finishReason: candidate?.finishReason ?? 'UNKNOWN',
    usage: { input: u.promptTokenCount ?? 0, thinking: u.thoughtsTokenCount ?? 0, output: u.candidatesTokenCount ?? 0 },
    ms: Date.now() - started,
  };
}
