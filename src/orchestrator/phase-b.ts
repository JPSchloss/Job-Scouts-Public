import type { Db } from "../storage/db.js";
import type { ModelBackend } from "../model/index.js";
import type { Config } from "../config.js";
import { tailorResume, reviseResume, enforcePastTense } from "../agents/tailor.js";
import { reviewAts, renderAtsReport } from "../agents/ats.js";
import { buildHighlights } from "../agents/highlights.js";
import { resumeToText } from "../pdf/resume-template.js";
import { writePacket } from "../jobs/packet.js";
import { setStatus, setOutputPath, upsertPacket } from "../storage/jobs.js";

export interface PacketResult {
  relDir: string;
  role: string;
  company: string;
  atsScore: number;
  revisePasses: number;
  flaggedLowFit: boolean;
}

export type ProgressFn = (step: string) => void;

/**
 * Deterministic compensation backstop: pull an explicit pay range or salary figure straight from
 * the posting text when the tailor left it blank. Only trusts concrete $ figures / labelled lines.
 */
export function sniffCompensation(jd: string): string | null {
  // A dollar range like "$124,000 - $174,600" (tolerates a space after $ and en/em dashes).
  const range = jd.match(
    /\$\s?\d{2,3}(?:,\d{3})+\s?(?:-|–|—|to)\s?\$?\s?\d{2,3}(?:,\d{3})+(?:\s?(?:per year|\/ ?year|annually|a year|USD))?/i,
  );
  if (range) return range[0].replace(/\s+/g, " ").trim();
  // A labelled comp line ("Pay range: …", "Salary: …", "Base salary …").
  const labelled = jd.match(
    /(?:pay range|salary range|base salary|salary|compensation)\s*[:-]?\s*\$?\s?\d{2,3}(?:,\d{3})+[^\n.]{0,60}/i,
  );
  if (labelled) return labelled[0].replace(/\s+/g, " ").trim();
  // A lone annual figure ("$150,000/year").
  const single = jd.match(/\$\s?\d{2,3}(?:,\d{3})+\s?(?:per year|\/ ?year|annually|a year)/i);
  if (single) return single[0].replace(/\s+/g, " ").trim();
  return null;
}

/**
 * Phase B — Tailor & Assemble. Tailor the résumé, run the independent ATS reviewer with a revise
 * loop up to the gate, build the highlights sheet, and assemble the full packet. The cover letter is
 * generated on demand from the packet (see runCoverLetter). Records the ATS score if a jobId is given.
 */
export async function assemblePacket(
  backend: ModelBackend,
  db: Db,
  config: Config,
  args: {
    masterProfile: string;
    jobDescription: string;
    jobId?: string;
    onProgress?: ProgressFn;
  },
): Promise<PacketResult> {
  const progress = args.onProgress ?? (() => {});
  const threshold = config.ats.gateThreshold;

  // Revise only when CLOSE to the gate (within reviseBand), a couple of passes.
  const target = threshold;
  const band = config.ats.reviseBand ?? 8;
  const maxPasses = config.ats.maxRevisePasses;

  // 1. Tailor + ATS gate/revise loop — always keeping the BEST-scoring version.
  progress("tailoring résumé");
  let bestT = await tailorResume(backend, {
    masterProfile: args.masterProfile,
    jobDescription: args.jobDescription,
  });
  progress("ATS review");
  let bestReport = await reviewAts(backend, {
    jobDescription: args.jobDescription,
    resumeText: resumeToText(bestT.resume),
  });

  // Revise loop. Each pass edits the current best via a MINIMAL PATCH (cheap + fast) and keeps the
  // result only if it scores higher. Plateau early-stop: once passes stop improving the score, quit
  // rather than grinding out the full budget — boost still reaches its best, just without the waste.
  let passes = 0;
  let noImprove = 0;
  const plateauLimit = 1;
  while (bestReport.score < target && target - bestReport.score <= band && passes < maxPasses) {
    passes++;
    progress(
      `revising résumé (ATS ${bestReport.score}, ${threshold - bestReport.score} below gate, pass ${passes})`,
    );
    const feedback =
      `Missing keywords: ${bestReport.missingKeywords.join(", ") || "—"}\n- ` +
      bestReport.gaps.join("\n- ");
    const revisedResume = await reviseResume(backend, {
      resume: bestT.resume,
      masterProfile: args.masterProfile,
      jobDescription: args.jobDescription,
      feedback,
    });
    const nt = { ...bestT, resume: revisedResume };
    const nr = await reviewAts(backend, {
      jobDescription: args.jobDescription,
      resumeText: resumeToText(nt.resume),
    });
    if (nr.score > bestReport.score) {
      bestT = nt;
      bestReport = nr;
      noImprove = 0;
    } else if (++noImprove >= plateauLimit) {
      break; // score has plateaued — stop spending passes
    }
  }
  // Final tense-consistency pass: the whole résumé must read in one consistent past tense (the
  // tailor/revise can slip into present tense for the current role). Runs once on the chosen best.
  progress("checking tense consistency");
  bestT = { ...bestT, resume: await enforcePastTense(backend, bestT.resume) };

  const t = bestT;
  const report = bestReport;
  const flaggedLowFit = report.score < threshold;

  // The tailor sometimes leaves compensation empty even when the posting states a pay range.
  // Backstop it with a deterministic scan of the JD so real numbers aren't lost.
  if (!t.job.compensation?.trim()) {
    const comp = sniffCompensation(args.jobDescription);
    if (comp) t.job.compensation = comp;
  }

  // 2. Highlights sheet + ATS review artifact (pure formatting, no model calls). The cover letter is
  // generated on demand from the packet (it costs an extra model call, and you don't need one for
  // every job) — see runCoverLetter.
  const highlightsMarkdown = buildHighlights({
    job: t.job,
    resumeHighlights: t.highlights,
    atsReport: report,
  });
  const atsReportMarkdown = renderAtsReport(report, t.job, { revisePasses: passes, flaggedLowFit });

  // 3. Assemble the packet on disk (résumé + facts + highlights + ATS review).
  progress("assembling packet");
  const { relDir } = await writePacket(t, args.jobDescription, { highlightsMarkdown, atsReportMarkdown });

  // 4. Record.
  if (args.jobId) {
    const now = new Date().toISOString();
    setStatus(db, args.jobId, "prepared");
    setOutputPath(db, args.jobId, relDir);
    upsertPacket(
      db,
      {
        jobId: args.jobId,
        atsScore: report.score,
        atsReportJson: JSON.stringify(report),
        revisePasses: passes,
        flaggedLowFit,
      },
      now,
    );
  }

  return {
    relDir,
    role: t.job.role,
    company: t.job.company,
    atsScore: report.score,
    revisePasses: passes,
    flaggedLowFit,
  };
}
