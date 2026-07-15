import type { Db } from "./db.js";
import type { ModelUsage } from "../model/backend.js";

export interface UsageRecord {
  runId?: number | null;
  agentRole: string;
  model: string;
  usage: ModelUsage;
}

/** Log one model call's token usage. Called by the traced backend wrapper (step 7). */
export function recordUsage(db: Db, rec: UsageRecord): void {
  db.prepare(
    `INSERT INTO usage_events
       (run_id, agent_role, model, input_tokens, output_tokens,
        cache_read_tokens, cache_creation_tokens, cost_usd, ts)
     VALUES (@runId, @agentRole, @model, @inputTokens, @outputTokens,
             @cacheReadTokens, @cacheCreationTokens, @costUsd, @ts)`,
  ).run({
    runId: rec.runId ?? null,
    agentRole: rec.agentRole,
    model: rec.model,
    inputTokens: rec.usage.inputTokens,
    outputTokens: rec.usage.outputTokens,
    cacheReadTokens: rec.usage.cacheReadTokens,
    cacheCreationTokens: rec.usage.cacheCreationTokens,
    costUsd: rec.usage.costUsd,
    ts: new Date().toISOString(),
  });
}

export interface UsageSummary {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

/** Aggregate usage, optionally scoped to one run. */
export function usageSummary(db: Db, runId?: number): UsageSummary {
  const where = runId != null ? "WHERE run_id = @runId" : "";
  return db
    .prepare(
      `SELECT COUNT(*)                  AS calls,
              COALESCE(SUM(input_tokens),0)  AS inputTokens,
              COALESCE(SUM(output_tokens),0) AS outputTokens,
              COALESCE(SUM(cost_usd),0)      AS costUsd
       FROM usage_events ${where}`,
    )
    .get(runId != null ? { runId } : {}) as UsageSummary;
}
