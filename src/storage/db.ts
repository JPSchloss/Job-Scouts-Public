import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { paths } from "../paths.js";

export type Db = Database.Database;

/**
 * Schema. SQLite is the source of truth (see PLAN.md "Tracking"). CSV export and the
 * optional Google Sheet mirror derive from this.
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS runs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kind        TEXT NOT NULL,                    -- 'scout' (Phase A) | 'tailor' (Phase B)
  status      TEXT NOT NULL DEFAULT 'running',  -- running | completed | failed
  started_at  TEXT NOT NULL,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS jobs (
  id                  TEXT PRIMARY KEY,          -- stable id: canonical url, else hash(company+role+location)
  company             TEXT NOT NULL,
  role                TEXT NOT NULL,
  location            TEXT,
  source              TEXT,                      -- web | linkedin-email | ats
  source_url          TEXT,
  first_seen          TEXT NOT NULL,
  last_seen           TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'saved', -- saved|selected|applied|interviewing|closed
  initial_match_score INTEGER,                   -- Phase A: role vs. background (0-100)
  fit_rationale       TEXT,
  seniority_read      TEXT,
  output_path         TEXT                       -- output/<Company>/<Role — date>/
);

CREATE TABLE IF NOT EXISTS packets (
  job_id          TEXT PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
  ats_match_score INTEGER,                        -- Phase B: materials vs. JD (0-100)
  ats_report_json TEXT,
  revise_passes   INTEGER NOT NULL DEFAULT 0,
  flagged_low_fit INTEGER NOT NULL DEFAULT 0,     -- boolean 0/1
  created_at      TEXT
);

CREATE TABLE IF NOT EXISTS usage_events (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id                 INTEGER REFERENCES runs(id) ON DELETE SET NULL,
  agent_role             TEXT,
  model                  TEXT,
  input_tokens           INTEGER NOT NULL DEFAULT 0,
  output_tokens          INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens      INTEGER NOT NULL DEFAULT 0,
  cache_creation_tokens  INTEGER NOT NULL DEFAULT 0,
  cost_usd               REAL,                    -- exact (api-key) or notional (claude-cli)
  ts                     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_usage_run ON usage_events(run_id);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
`;

/** Open (creating if needed) and migrate the database. Safe to call repeatedly. */
export function openDb(file: string = paths.db): Db {
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

/** Idempotent column additions for tables that predate a field. */
function migrate(db: Db): void {
  const cols = db.prepare("PRAGMA table_info(jobs)").all() as { name: string }[];
  const has = (c: string) => cols.some((x) => x.name === c);
  if (!has("link_status")) {
    db.exec("ALTER TABLE jobs ADD COLUMN link_status TEXT"); // 'live' | 'unknown' (dead links are dropped)
  }
  if (!has("jd_text")) {
    db.exec("ALTER TABLE jobs ADD COLUMN jd_text TEXT"); // pasted JD for manually-added jobs
  }
}

/** List the app's tables — handy for verification. */
export function listTables(db: Db): string[] {
  const rows = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all() as { name: string }[];
  return rows.map((r) => r.name);
}
