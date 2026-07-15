import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { TailorResult } from "../agents/tailor.js";
import { resumeHtml } from "../pdf/resume-template.js";
import { coverLetterHtml } from "../pdf/letter-template.js";
import { renderHtmlToPdf } from "../pdf/render.js";
import { formatJobFacts } from "./facts.js";
import { packetDir, todayIso } from "./identity.js";
import { paths } from "../paths.js";

export interface WrittenPacket {
  dir: string;
  relDir: string;
}

export interface PacketExtras {
  coverLetter?: string;
  highlightsMarkdown?: string;
  atsReportMarkdown?: string;
}

/**
 * Write the application packet: the résumé PDF, machine-readable tailored data, role-facts + the
 * posting, the highlights sheet, and (when supplied) the cover letter.
 */
export async function writePacket(
  t: TailorResult,
  jobDescription: string,
  extras: PacketExtras = {},
): Promise<WrittenPacket> {
  const dir = packetDir(t.job.company, t.job.role);
  await mkdir(dir, { recursive: true });
  const facts = formatJobFacts(t.job);

  // Machine-readable tailored data so on-demand actions (cover letter, recruiter email) have the
  // résumé contact + job facts without re-tailoring. Internal — not surfaced in the UI.
  await writeFile(path.join(dir, "tailored.json"), JSON.stringify({ resume: t.resume, job: t.job }), "utf8");

  await renderHtmlToPdf(resumeHtml(t.resume), path.join(dir, "resume.pdf"), { fitPages: 2 });

  await writeFile(
    path.join(dir, "job-description.md"),
    `# ${t.job.role} @ ${t.job.company}\n\n${facts}\n---\n\n## Original posting\n\n${jobDescription}`,
    "utf8",
  );

  if (extras.highlightsMarkdown) {
    await writeFile(path.join(dir, "highlights.md"), extras.highlightsMarkdown + "\n", "utf8");
  }

  if (extras.atsReportMarkdown) {
    await writeFile(path.join(dir, "ats-report.md"), extras.atsReportMarkdown + "\n", "utf8");
  }

  if (extras.coverLetter) {
    await writeFile(path.join(dir, "cover-letter.md"), extras.coverLetter + "\n", "utf8");
    await renderHtmlToPdf(
      coverLetterHtml({
        contact: t.resume.contact,
        company: t.job.company,
        role: t.job.role,
        date: todayIso(),
        body: extras.coverLetter,
      }),
      path.join(dir, "cover-letter.pdf"),
    );
  }

  return { dir, relDir: path.relative(paths.root, dir) };
}
