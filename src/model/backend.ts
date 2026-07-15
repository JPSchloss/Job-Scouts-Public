/** The model-backend abstraction: one interface, two implementations (claude-cli, api-key). */

export interface ModelRequest {
  /** The user-turn prompt. */
  prompt: string;
  /** Optional system prompt / role instructions. */
  system?: string;
  /**
   * Which model to use: "primary" | "cheap" (resolved from config.models),
   * or an explicit model id/alias. Defaults to "primary".
   */
  model?: string;
  /** Max output tokens (api-key backend). Ignored by the CLI backend. */
  maxTokens?: number;
  /** Which agent is making this call — recorded for usage tracing. */
  agentRole?: string;
  /** Allow the model to search/fetch the web for this call (e.g. the Job Scout). */
  webSearch?: boolean;
}

export interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
  /** Actual $ (api-key) or notional $ at list prices (claude-cli). null if unknown. */
  costUsd: number | null;
}

export interface ModelResult {
  text: string;
  usage: ModelUsage;
  /** The model that actually ran. */
  model: string;
  /** The raw backend response, for debugging. */
  raw?: unknown;
}

export interface ModelBackend {
  readonly kind: "claude-cli" | "api-key";
  run(req: ModelRequest): Promise<ModelResult>;
}

export interface ModelMap {
  primary: string; // top-quality work: résumé tailor, cover letter (Opus)
  cheap: string; // mechanical, high-volume: match scoring (Haiku)
  mid?: string; // middle tier: ATS review (Sonnet) — falls back to primary if unset
}

/** Resolve "primary"/"cheap"/"mid"/undefined against config; pass explicit ids through. */
export function resolveModel(models: ModelMap, m?: string): string {
  if (!m || m === "primary") return models.primary;
  if (m === "cheap") return models.cheap;
  if (m === "mid") return models.mid ?? models.primary;
  return m;
}
