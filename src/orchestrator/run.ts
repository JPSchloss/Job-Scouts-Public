import type { Config } from "../config.js";
import type { Db } from "../storage/db.js";
import type { ModelBackend } from "../model/index.js";
import { loadConfig } from "../config.js";
import { openDb } from "../storage/db.js";
import { makeBackend, traced } from "../model/index.js";

export interface RunContext {
  config: Config;
  db: Db;
  backend: ModelBackend;
}

/**
 * Shared orchestrator preamble: load config, open the DB, build a usage-traced backend, run the
 * body, and always close the DB. Removes the identical four-line setup repeated across the
 * per-action orchestrators. (Callers still load the profile themselves when they need it.)
 */
export async function withBackend<T>(
  defaultRole: string,
  fn: (ctx: RunContext) => Promise<T>,
): Promise<T> {
  const config = loadConfig();
  const db = openDb();
  const backend = traced(makeBackend(config), db, { defaultRole });
  try {
    return await fn({ config, db, backend });
  } finally {
    db.close();
  }
}
