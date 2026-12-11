import Anthropic from "@anthropic-ai/sdk";

/**
 * Thin wrapper for structured-output AI calls: Claude with ANTHROPIC_API_KEY, otherwise Gemini with GEMINI_API_KEY.
 * AI is optional: with neither key the pipeline falls back to keyword heuristics.
 */

const isGemini = () => !process.env.ANTHROPIC_API_KEY && !!process.env.GEMINI_API_KEY;
export const MODEL = isGemini() ? (process.env.GEMINI_MODEL ?? "gemini-3.8-flash") : (process.env.VIGILANCE_MODEL ?? "claude-opus-5-5");
export const aiEnabled = () => !!(process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY);

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

type Effort = "low" | "medium" | "high";
interface CallOpts {
  system: string;
  content: Anthropic.Beta.BetaContentBlockParam[] | string;
  schema: Record<string, unknown>;
  effort?: Effort;
  maxTokens?: number;
}

const parse = <T>(text: string): T | null => {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
};

/** One request whose reply must match a JSON schema. Returns null on refusal or bad output. */
export async function jsonCall<T>(opts: CallOpts): Promise<T | null> {
  if (isGemini()) return geminiCall<T>(opts);
  const res = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 12000,
    // Server-side fallback: if the model declines (e.g. a violent-crime article trips a classifier),
    // the API re-runs the request on a fallback model chosen by refusal category.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: opts.effort ?? "low", format: { type: "json_schema", schema: opts.schema } },
    system: opts.system,
    messages: [{ role: "user", content: opts.content }],
  });
  if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") return null;
  const text = res.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") return null;
  return parse<T>(text.text);
}

/** Same contract over the Gemini REST API (no SDK needed). Text and base64 image blocks are supported. */
async function geminiCall<T>(opts: CallOpts): Promise<T | null> {
  const blocks = typeof opts.content === "string" ? [{ type: "text" as const, text: opts.content }] : opts.content;
  const parts = blocks.flatMap((b): object[] =>
    b.type === "text" ? [{ text: b.text }] : b.type === "image" && b.source.type === "base64" ? [{ inline_data: { mime_type: b.source.media_type, data: b.source.data } }] : [],
  );
  const body = JSON.stringify({
      systemInstruction: { parts: [{ text: opts.system }] },
      contents: [{ role: "user", parts }],
      // Crime and accident news is the input by design; only block the most severe content.
      safetySettings: ["HARM_CATEGORY_HARASSMENT", "HARM_CATEGORY_HATE_SPEECH", "HARM_CATEGORY_SEXUALLY_EXPLICIT", "HARM_CATEGORY_DANGEROUS_CONTENT"].map((category) => ({ category, threshold: "BLOCK_ONLY_HIGH" })),
      generationConfig: {
        maxOutputTokens: opts.maxTokens ?? 12000,
        responseMimeType: "application/json",
        responseJsonSchema: opts.schema,
        thinkingConfig: { thinkingLevel: opts.effort ?? "low" },
      },
    });
  let res: Response;
  // Free tier often answers 429 (rate limit) or 503 (high demand); wait and retry a few times.
  for (let attempt = 0; ; attempt++) {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      body,
    });
    if ((res.status !== 429 && res.status !== 503) || attempt >= 3) break;
    await new Promise((r) => setTimeout(r, 5000 * 2 ** attempt));
  }
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
  const cand = data.candidates?.[0];
  if (!cand || cand.finishReason !== "STOP") return null; // SAFETY, MAX_TOKENS, blocked prompt…
  return parse<T>((cand.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join(""));
}
