import type { Db } from "./db.js";

export interface JobRow {
  id: string;
  company: string;
  role: string;
  location: string | null;
  source: string;
  source_url: string | null;
  first_seen: string;
  last_seen: string;
  status: string;
  initial_match_score: number | null;
  fit_rationale: string | null;
  seniority_read: string | null;
  output_path: string | null;
  link_status?: string | null; // 'live' | 'unknown' (dead links are dropped at scout time)
  jd_text?: string | null; // pasted JD for manually-added jobs (used instead of fetching)
  ats_match_score?: number | null; // joined from packets (topJobs)
  flagged_low_fit?: number | null;
}

export interface JobUpsert {
  id: string;
  company: string;
  role: string;
  location?: string | null;
  source?: string;
  sourceUrl?: string | null;
  initialMatchScore?: number | null;
  fitRationale?: string | null;
  seniorityRead?: string | null;
  linkStatus?: string | null;
  jdText?: string | null;
}

/**
 * Insert a scouted job, or update it if seen before. On conflict we refresh last_seen,
 * location, and scores but KEEP the user's status, first_seen, and output_path — so a
 * re-scout never resets a job you've already selected/applied to.
 */
export function upsertJob(db: Db, job: JobUpsert, now: string): void {
  db.prepare(
    `INSERT INTO jobs
       (id, company, role, location, source, source_url, first_seen, last_seen,
        status, initial_match_score, fit_rationale, seniority_read, link_status, jd_text)
     VALUES
       (@id, @company, @role, @location, @source, @sourceUrl, @now, @now,
        'saved', @initialMatchScore, @fitRationale, @seniorityRead, @linkStatus, @jdText)
     ON CONFLICT(id) DO UPDATE SET
       last_seen           = @now,
       location            = COALESCE(excluded.location, jobs.location),
       initial_match_score = excluded.initial_match_score,
       fit_rationale       = excluded.fit_rationale,
       seniority_read      = excluded.seniority_read,
       link_status         = excluded.link_status,
       jd_text             = COALESCE(excluded.jd_text, jobs.jd_text)`,
  ).run({
    id: job.id,
    company: job.company,
    role: job.role,
    location: job.location ?? null,
    source: job.source ?? "web",
    sourceUrl: job.sourceUrl ?? null,
    now,
    initialMatchScore: job.initialMatchScore ?? null,
    fitRationale: job.fitRationale ?? null,
    seniorityRead: job.seniorityRead ?? null,
    linkStatus: job.linkStatus ?? null,
    jdText: job.jdText ?? null,
  });
}

/** Top-N jobs by match score (excludes closed/rejected), for the shortlist. Joins the ATS score. */
export function topJobs(db: Db, limit: number, minScore = 0): JobRow[] {
  return db
    .prepare(
      `SELECT jobs.*, p.ats_match_score, p.flagged_low_fit
       FROM jobs LEFT JOIN packets p ON p.job_id = jobs.id
       WHERE jobs.status NOT IN ('closed', 'rejected')
         AND COALESCE(jobs.initial_match_score, 0) >= @minScore
       ORDER BY COALESCE(jobs.initial_match_score, 0) DESC, jobs.last_seen DESC
       LIMIT @limit`,
    )
    .all({ limit, minScore }) as JobRow[];
}

export function getJob(db: Db, id: string): JobRow | undefined {
  return db.prepare(`SELECT * FROM jobs WHERE id = ?`).get(id) as JobRow | undefined;
}

export function setStatus(db: Db, id: string, status: string): void {
  db.prepare(`UPDATE jobs SET status = ? WHERE id = ?`).run(status, id);
}

export function setOutputPath(db: Db, id: string, outputPath: string): void {
  db.prepare(`UPDATE jobs SET output_path = ? WHERE id = ?`).run(outputPath, id);
}

/** Cache a fetched job description so later actions (e.g. an ATS boost re-run) reuse it instead of
 *  re-hitting a flaky page fetch. */
export function setJobJd(db: Db, id: string, jd: string): void {
  db.prepare(`UPDATE jobs SET jd_text = ? WHERE id = ?`).run(jd, id);
}

/** Record a packet with its ATS review results. */
export function upsertPacket(
  db: Db,
  p: {
    jobId: string;
    atsScore?: number | null;
    atsReportJson?: string | null;
    revisePasses?: number;
    flaggedLowFit?: boolean;
  },
  now: string,
): void {
  db.prepare(
    `INSERT INTO packets (job_id, ats_match_score, ats_report_json, revise_passes, flagged_low_fit, created_at)
     VALUES (@jobId, @atsScore, @atsReportJson, @revisePasses, @flaggedLowFit, @now)
     ON CONFLICT(job_id) DO UPDATE SET
       ats_match_score = excluded.ats_match_score,
       ats_report_json = excluded.ats_report_json,
       revise_passes   = excluded.revise_passes,
       flagged_low_fit = excluded.flagged_low_fit,
       created_at      = excluded.created_at`,
  ).run({
    jobId: p.jobId,
    atsScore: p.atsScore ?? null,
    atsReportJson: p.atsReportJson ?? null,
    revisePasses: p.revisePasses ?? 0,
    flaggedLowFit: p.flaggedLowFit ? 1 : 0,
    now,
  });
}

export function startRun(db: Db, kind: string, now: string): number {
  const info = db
    .prepare(`INSERT INTO runs (kind, status, started_at) VALUES (?, 'running', ?)`)
    .run(kind, now);
  return Number(info.lastInsertRowid);
}

export function finishRun(db: Db, runId: number, status: string, now: string): void {
  db.prepare(`UPDATE runs SET status = ?, finished_at = ? WHERE id = ?`).run(status, now, runId);
}
