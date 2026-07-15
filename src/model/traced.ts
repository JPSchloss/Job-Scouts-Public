import type { Db } from "../storage/db.js";
import { recordUsage } from "../storage/usage.js";
import type { ModelBackend, ModelRequest, ModelResult } from "./backend.js";

/**
 * Wrap a backend so every call logs its token usage to `usage_events`. This is how
 * the dashboard's Usage & Cost view gets its data — no agent has to remember to log.
 */
export function traced(
  backend: ModelBackend,
  db: Db,
  opts: { runId?: number | null; defaultRole?: string } = {},
): ModelBackend {
  return {
    kind: backend.kind,
    async run(req: ModelRequest): Promise<ModelResult> {
      const res = await backend.run(req);
      recordUsage(db, {
        runId: opts.runId ?? null,
        agentRole: req.agentRole ?? opts.defaultRole ?? "unknown",
        model: res.model,
        usage: res.usage,
      });
      return res;
    },
  };
}
