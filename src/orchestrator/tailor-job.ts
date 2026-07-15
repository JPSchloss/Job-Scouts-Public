import { loadProfile } from "../profile.js";
import { getJob, setJobJd } from "../storage/jobs.js";
import { fetchJobDescription, JD_FETCH_FAILED_MARKER } from "../agents/fetch-jd.js";
import { assemblePacket, type ProgressFn } from "./phase-b.js";
import { withBackend } from "./run.js";

export interface TailorJobResult {
  relDir: string;
  role: string;
  company: string;
  atsScore: number;
  flaggedLowFit: boolean;
}

/**
 * Phase B for one selected job: fetch its posting, then run the full assembly (tailor → ATS gate →
 * highlights → packet), recording the results against the job.
 */
export async function tailorJobById(
  id: string,
  onProgress?: ProgressFn,
): Promise<TailorJobResult> {
  const masterProfile = await loadProfile();
  return withBackend("tailor", async ({ config, db, backend }) => {
    const job = getJob(db, id);
    if (!job) throw new Error(`Job not found: ${id}`);

    let jd: string;
    if (job.jd_text?.trim()) {
      onProgress?.("using the pasted job description");
      jd = job.jd_text;
    } else {
      onProgress?.("fetching the posting");
      jd = await fetchJobDescription(backend, {
        url: job.source_url,
        title: job.role,
        company: job.company,
        location: job.location,
      });
      // Cache a real posting so a later re-run reuses it instead of re-fetching (and possibly
      // failing). Don't cache the "couldn't fetch" stub — we'd rather retry that next time.
      if (jd.length > 300 && !jd.includes(JD_FETCH_FAILED_MARKER)) setJobJd(db, id, jd);
    }

    const r = await assemblePacket(backend, db, config, {
      masterProfile,
      jobDescription: jd,
      jobId: id,
      onProgress,
    });

    return {
      relDir: r.relDir,
      role: r.role,
      company: r.company,
      atsScore: r.atsScore,
      flaggedLowFit: r.flaggedLowFit,
    };
  });
}
