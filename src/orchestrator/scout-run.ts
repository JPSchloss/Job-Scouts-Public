import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { paths } from "../paths.js";
import { loadConfig } from "../config.js";
import { loadProfile } from "../profile.js";
import { makeBackend, traced } from "../model/index.js";
import { openDb } from "../storage/db.js";
import { startRun, finishRun, upsertJob, topJobs } from "../storage/jobs.js";
import { gatherJobs } from "../sources/index.js";
import { verifyPosting } from "../agents/verify-posting.js";
import { matchJobs } from "../agents/match.js";
import { jobId } from "../jobs/identity.js";
import { maintain } from "./maintain.js";
import { writeTrackerCsv } from "../exports/csv.js";
import { notify } from "../notify.js";

/**
 * Phase A — Scout & Screen. Discover close-match jobs, score them against the master
 * profile, store the deduped results, and print the ranked shortlist. Read-only for the
 * user: it never tailors — that happens when you select a job (Phase B).
 */
export async function runScout(onProgress?: (step: string) => void): Promise<void> {
  const progress = onProgress ?? (() => {});
  const masterProfile = await loadProfile();
  const criteria = existsSync(paths.criteria)
    ? await readFile(paths.criteria, "utf8")
    : "";

  const config = loadConfig();
  const db = openDb();
  const runId = startRun(db, "scout", new Date().toISOString());
  const backend = traced(makeBackend(config), db, { runId, defaultRole: "scout" });

  try {
    console.log(`Gathering jobs from sources: ${config.search.sources.join(", ")}…`);
    progress("gathering jobs from your sources");
    const keywords = (config.search.titleKeywords ?? []).map((k) => k.toLowerCase());
    const gathered = await gatherJobs(
      backend,
      config,
      { keywords, criteriaText: criteria, masterProfile },
      (m) => console.log(m),
    );
    const scouted = gathered.slice(0, config.search.maxCandidates ?? 60);
    console.log(`  ${gathered.length} unique posting(s); taking ${scouted.length} for review.`);

    // Verify links before trusting them. ATS/remote-board results come from live listing APIs, so
    // only the web-search source (fabrication-prone) needs an HTTP check; drop confirmed-dead
    // "ghost" postings, flag the ones we can't confirm.
    progress("verifying posting links");
    const checked = await Promise.all(
      scouted.map(async (j) => ({
        job: j,
        status:
          j.source === "websearch"
            ? await verifyPosting(j.url, { company: j.company, title: j.title })
            : ("live" as const),
      })),
    );
    const live = checked.filter((c) => c.status !== "dead");
    const dropped = checked.length - live.length;
    if (dropped > 0) console.log(`  dropped ${dropped} dead/ghost posting(s) (unresolvable links).`);
    const unverified = live.filter((c) => c.status === "unknown").length;
    if (unverified > 0) console.log(`  ${unverified} link(s) could not be confirmed (flagged, not dropped).`);

    if (live.length > 0) {
      console.log("Scoring matches against your profile…");
      progress(`scoring ${live.length} matches against your profile`);
      const liveJobs = live.map((c) => c.job);
      const matches = await matchJobs(backend, { masterProfile, jobs: liveJobs });
      const byUrl = new Map(matches.map((m) => [m.url, m]));

      const ts = new Date().toISOString();
      for (const { job: j, status } of live) {
        const m = byUrl.get(j.url);
        upsertJob(
          db,
          {
            id: jobId({ url: j.url, company: j.company, role: j.title, location: j.location }),
            company: j.company,
            role: j.title,
            location: j.location ?? null,
            source: j.source,
            sourceUrl: j.url,
            initialMatchScore: m?.score ?? null,
            fitRationale: m?.rationale ?? null,
            seniorityRead: m?.seniorityRead ?? null,
            linkStatus: status,
          },
          ts,
        );
      }
    }

    finishRun(db, runId, "completed", new Date().toISOString());

    const top = topJobs(db, config.search.shortlistSize, config.search.minMatchScore);
    console.log(`\nToday's shortlist (top ${top.length}):\n`);
    top.forEach((row, i) => {
      const score = row.initial_match_score ?? "—";
      const loc = row.location ? ` · ${row.location}` : "";
      console.log(`${String(i + 1).padStart(2)}. [${score}] ${row.role} @ ${row.company}${loc}`);
      if (row.seniority_read) console.log(`      seniority: ${row.seniority_read}`);
      if (row.fit_rationale) console.log(`      ${row.fit_rationale}`);
    });

    // Retention + exports (M4).
    const m = await maintain(db, config);
    if (m.pruned || m.archived) console.log(`\nRetention: pruned ${m.pruned} stale, archived ${m.archived}.`);
    if (config.tracking.csv) console.log(`Tracker CSV: ${await writeTrackerCsv(db)}`);
    notify("Job-Scouts", `Scout complete — ${top.length} in today's shortlist.`);
  } catch (err) {
    finishRun(db, runId, "failed", new Date().toISOString());
    throw err;
  } finally {
    db.close();
  }
}
