import type { ModelBackend } from "../model/index.js";
import type { JobFacts } from "../jobs/facts.js";
import { extractJson } from "./json.js";

export interface AtsReport {
  score: number; // 0-100 — how well the résumé matches the JD for an ATS + recruiter screen
  missingKeywords: string[];
  gaps: string[]; // specific, addressable gaps to feed back to the tailor
  summary: string;
}

const SYSTEM = `You are an ATS + recruiter screen simulator. You are INDEPENDENT from whoever wrote the résumé — you see ONLY the job description and the finished résumé text, and you judge like an applicant tracking system followed by a skeptical recruiter.

Score how well THIS résumé matches THIS job description:
- "score": 0-100. Weigh must-have keyword/skill coverage, relevant requirements met, parse-ability/clarity, and recruiter-screen impression. Be strict and calibrated — most first drafts are 70-85. 90+ means genuinely excellent coverage.
- "missingKeywords": important terms/skills from the JD that are absent or under-represented in the résumé.
- "gaps": specific, actionable things the résumé should surface or emphasize to score higher — but ONLY things a candidate with this background could truthfully claim. Do NOT suggest fabrication.
- "summary": one or two sentences on the overall read.

Output ONLY JSON (no prose/fences): { "score": number, "missingKeywords": string[], "gaps": string[], "summary": string }`;

/** Independently score a tailored résumé against the JD. */
export async function reviewAts(
  backend: ModelBackend,
  args: { jobDescription: string; resumeText: string },
): Promise<AtsReport> {
  const res = await backend.run({
    agentRole: "ats-reviewer",
    model: "mid", // scoring a résumé vs a JD is mechanical — Sonnet is plenty and much faster than Opus
    system: SYSTEM,
    prompt: `## JOB DESCRIPTION\n${args.jobDescription}\n\n## RÉSUMÉ (as an ATS would read it)\n${args.resumeText}`,
  });
  const r = extractJson<AtsReport>(res.text);
  r.missingKeywords ??= [];
  r.gaps ??= [];
  if (typeof r.score !== "number") throw new Error("ATS reviewer returned no score.");
  return r;
}

/** Render the ATS review as a readable markdown artifact for the packet (pure formatting). */
export function renderAtsReport(
  report: AtsReport,
  job: JobFacts,
  meta: { revisePasses: number; flaggedLowFit: boolean },
): string {
  const flag = meta.flaggedLowFit
    ? "\n\n> ⚠️ **Low ATS fit** — the materials didn't clear the gate. Review the gaps below and consider whether to strengthen or skip this one."
    : "";
  const passes = meta.revisePasses
    ? ` (after ${meta.revisePasses} revise pass${meta.revisePasses > 1 ? "es" : ""})`
    : "";
  const list = (xs: string[]) => (xs.length ? xs : ["None"]).map((x) => `- ${x}`).join("\n");
  return (
    `# ATS review: ${job.role} @ ${job.company}\n\n**ATS match score: ${report.score}/100**${passes}${flag}\n\n` +
    `${report.summary}\n\n## Missing / under-represented keywords\n${list(report.missingKeywords)}\n\n` +
    `## Gaps to address\n${list(report.gaps)}\n`
  );
}
