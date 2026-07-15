import { loadProfile } from "../profile.js";
import { upsertJob } from "../storage/jobs.js";
import { matchJobs } from "../agents/match.js";
import { verifyPosting } from "../agents/verify-posting.js";
import { jobId } from "../jobs/identity.js";
import { withBackend } from "./run.js";

export interface AddJobInput {
  role: string;
  company: string;
  url?: string;
  location?: string;
  jobDescription: string;
}

/**
 * Add a job the user found elsewhere (e.g. LinkedIn) by pasting its description. The JD is stored
 * on the job so tailoring and interview prep use it directly — no fetch (which matters for
 * LinkedIn/blocked URLs). We score it against the profile for a fit read and never drop it.
 */
export async function addManualJob(input: AddJobInput): Promise<{ id: string; score: number | null }> {
  const role = input.role.trim();
  const company = input.company.trim();
  const jd = input.jobDescription.trim();
  if (!role || !company || !jd) throw new Error("role, company, and job description are required");
  const url = input.url?.trim() || null;

  const masterProfile = await loadProfile();
  return withBackend("match-analyst", async ({ db, backend }) => {
    const id = jobId({ url: url ?? undefined, company, role, location: input.location });

    // Best-effort fit read so the card is consistent with scouted jobs.
    let score: number | null = null;
    let rationale: string | null = null;
    let seniority: string | null = null;
    try {
      const matches = await matchJobs(backend, {
        masterProfile,
        jobs: [{ title: role, company, url: url ?? id, location: input.location, summary: jd.slice(0, 4000), source: "manual" }],
      });
      const m = matches[0];
      if (m) {
        score = m.score ?? null;
        rationale = m.rationale ?? null;
        seniority = m.seniorityRead ?? null;
      }
    } catch {
      /* scoring is best-effort — the user chose this job regardless */
    }

    // Verify the link if given, but never drop a user-added job — downgrade "dead" to "unknown".
    let linkStatus: string | null = null;
    if (url) {
      const s = await verifyPosting(url, { company, title: role });
      linkStatus = s === "dead" ? "unknown" : s;
    }

    upsertJob(
      db,
      {
        id,
        company,
        role,
        location: input.location ?? null,
        source: "manual",
        sourceUrl: url,
        initialMatchScore: score,
        fitRationale: rationale,
        seniorityRead: seniority,
        linkStatus,
        jdText: jd,
      },
      new Date().toISOString(),
    );

    return { id, score };
  });
}
