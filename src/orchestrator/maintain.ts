import { rename, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Db } from "../storage/db.js";
import type { Config } from "../config.js";
import { paths } from "../paths.js";

export interface MaintainResult {
  pruned: number;
  archived: number;
}

/**
 * Retention: prune scouted-but-never-selected jobs after N days, and archive packet folders
 * for closed/rejected jobs. Never touches anything at or past the protect floor (applied+).
 */
export async function maintain(db: Db, config: Config): Promise<MaintainResult> {
  const r = config.retention;
  let pruned = 0;
  let archived = 0;

  if (r.pruneStaleScoutDays > 0) {
    const cutoff = new Date(Date.now() - r.pruneStaleScoutDays * 86400000).toISOString();
    // Only 'saved' (never selected) rows are prunable — protects selected/applied/etc.
    pruned = db
      .prepare(`DELETE FROM jobs WHERE status = 'saved' AND last_seen < ?`)
      .run(cutoff).changes;
  }

  if (r.archiveClosed) {
    const rows = db
      .prepare(
        `SELECT id, output_path FROM jobs
         WHERE status IN ('closed','rejected') AND output_path IS NOT NULL`,
      )
      .all() as { id: string; output_path: string }[];
    for (const row of rows) {
      const abs = path.join(paths.root, row.output_path);
      if (!existsSync(abs) || abs.includes(`${path.sep}_archive${path.sep}`)) continue;
      const dest = path.join(paths.output, "_archive", path.relative(paths.output, abs));
      try {
        await mkdir(path.dirname(dest), { recursive: true });
        await rename(abs, dest);
        db.prepare(`UPDATE jobs SET output_path = ? WHERE id = ?`).run(
          path.relative(paths.root, dest),
          row.id,
        );
        archived++;
      } catch {
        /* skip a folder we couldn't move */
      }
    }
  }

  return { pruned, archived };
}
