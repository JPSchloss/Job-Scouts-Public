import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { Db } from "../storage/db.js";
import { paths } from "../paths.js";

interface Row {
  company: string;
  role: string;
  status: string;
  initial_match_score: number | null;
  ats_match_score: number | null;
  location: string | null;
  source_url: string | null;
  output_path: string | null;
  first_seen: string;
  last_seen: string;
}

function cell(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Export the tracker to output/tracker.csv (baseline, zero-dependency). */
export async function writeTrackerCsv(db: Db): Promise<string> {
  const rows = db
    .prepare(
      `SELECT jobs.company, jobs.role, jobs.status, jobs.initial_match_score,
              p.ats_match_score, jobs.location, jobs.source_url, jobs.output_path,
              jobs.first_seen, jobs.last_seen
       FROM jobs LEFT JOIN packets p ON p.job_id = jobs.id
       ORDER BY jobs.status, COALESCE(jobs.initial_match_score,0) DESC`,
    )
    .all() as Row[];

  const header = [
    "company",
    "role",
    "status",
    "match_score",
    "ats_score",
    "location",
    "url",
    "packet",
    "first_seen",
    "last_seen",
  ];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.company,
        r.role,
        r.status,
        r.initial_match_score,
        r.ats_match_score,
        r.location,
        r.source_url,
        r.output_path,
        r.first_seen,
        r.last_seen,
      ]
        .map(cell)
        .join(","),
    );
  }

  await mkdir(paths.output, { recursive: true });
  const out = path.join(paths.output, "tracker.csv");
  await writeFile(out, lines.join("\n") + "\n", "utf8");
  return path.relative(paths.root, out);
}
