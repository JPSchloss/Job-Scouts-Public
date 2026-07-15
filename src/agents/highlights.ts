import type { JobFacts } from "../jobs/facts.js";
import type { AtsReport } from "./ats.js";
import { formatJobFacts } from "../jobs/facts.js";

export interface HighlightsArgs {
  job: JobFacts;
  resumeHighlights: string[];
  atsReport: AtsReport;
}

/**
 * The per-role highlights sheet: what to emphasize for this role, plus the concrete "things to
 * review / work on" pulled from the ATS review (missing keywords + gaps) so the sheet is both a
 * pitch and a punch-list. Pure formatting — no model call.
 */
export function buildHighlights({ job, resumeHighlights, atsReport }: HighlightsArgs): string {
  const facts = formatJobFacts(job);
  const emphasize = resumeHighlights.length
    ? resumeHighlights.map((h) => `- ${h}`).join("\n")
    : "- (none surfaced)";
  const review: string[] = [];
  if (atsReport.missingKeywords.length) {
    review.push(
      "**Add / surface these keywords (from the ATS review):**\n" +
        atsReport.missingKeywords.map((k) => `- ${k}`).join("\n"),
    );
  }
  if (atsReport.gaps.length) {
    review.push("**Gaps to address:**\n" + atsReport.gaps.map((g) => `- ${g}`).join("\n"));
  }
  const reviewBlock = review.length
    ? review.join("\n\n")
    : "- Looks strong, no material gaps flagged.";

  return (
    `# Highlights: ${job.role} @ ${job.company}\n\n${facts}\n` +
    `## What to emphasize\n\n${emphasize}\n\n` +
    `## To review & work on\n\n${reviewBlock}\n`
  );
}
