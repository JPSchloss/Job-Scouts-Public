import Anthropic from "@anthropic-ai/sdk";
import {
  type ModelBackend,
  type ModelMap,
  type ModelRequest,
  type ModelResult,
  resolveModel,
} from "./backend.js";

/** List prices, $ per 1M tokens (input, output). Used for exact api-key costing. */
const PRICING: Record<string, { in: number; out: number }> = {
  "claude-opus-4-8": { in: 5, out: 25 },
  "claude-haiku-4-5": { in: 1, out: 5 },
  "claude-haiku-4-5-20251001": { in: 1, out: 5 },
  "claude-sonnet-5": { in: 3, out: 15 },
};

function estimateCost(model: string, inTok: number, outTok: number): number | null {
  const p = PRICING[model];
  if (!p) return null;
  return (inTok / 1_000_000) * p.in + (outTok / 1_000_000) * p.out;
}

/**
 * API-key backend: uses the Anthropic SDK, pay-as-you-go. The open-source fallback for
 * users without Claude Code / a Max plan. Reads the key from the env var named in
 * config.auth.apiKeyEnvVar.
 */
export class ApiKeyBackend implements ModelBackend {
  readonly kind = "api-key" as const;
  private readonly client: Anthropic;

  constructor(
    apiKey: string,
    private readonly models: ModelMap,
  ) {
    this.client = new Anthropic({ apiKey });
  }

  async run(req: ModelRequest): Promise<ModelResult> {
    const model = resolveModel(this.models, req.model);

    const resp = await this.client.messages.create({
      model,
      max_tokens: req.maxTokens ?? 4096,
      ...(req.system ? { system: req.system } : {}),
      // Anthropic-defined server tool; runs server-side, results fold into the response.
      ...(req.webSearch
        ? { tools: [{ type: "web_search_20260209", name: "web_search" }] as never }
        : {}),
      messages: [{ role: "user", content: req.prompt }],
    });

    const text = resp.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("");

    const inTok = resp.usage.input_tokens;
    const outTok = resp.usage.output_tokens;

    return {
      text,
      model,
      usage: {
        inputTokens: inTok,
        outputTokens: outTok,
        cacheReadTokens: resp.usage.cache_read_input_tokens ?? 0,
        cacheCreationTokens: resp.usage.cache_creation_input_tokens ?? 0,
        costUsd: estimateCost(model, inTok, outTok),
      },
      raw: resp,
    };
  }
}
