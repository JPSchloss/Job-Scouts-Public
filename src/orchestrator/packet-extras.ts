import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Db } from "../storage/db.js";
import type { ModelBackend } from "../model/index.js";
import { paths } from "../paths.js";
import { loadProfile } from "../profile.js";
import { getJob } from "../storage/jobs.js";
import { fetchJobDescription } from "../agents/fetch-jd.js";
import { writeCoverLetter } from "../agents/cover-letter.js";
import { coverLetterHtml } from "../pdf/letter-template.js";
import { resumeHtml, type ResumeData } from "../pdf/resume-template.js";
import { renderHtmlToPdf } from "../pdf/render.js";
import { todayIso } from "../jobs/identity.js";
import { stripEmDashes } from "../agents/prose.js";
import { withBackend } from "./run.js";

/** Defensively strip a greeting or sign-off the model may add despite instructions, since the
 *  template supplies both. */
function stripLetterChrome(body: string): string {
  let b = body.trim();
  b = b.replace(/^\s*(dear|hello|hi|to whom it may concern)\b[^\n]*\n+/i, "");
  // A trailing sign-off: a line like "Sincerely," / "Best," / "Thank you…" plus following name lines.
  b = b.replace(
    /\n+\s*(sincerely|best regards|best|warm regards|warmly|regards|kind regards|thank you[^\n]*|all the best)[,.]?\s*(\n[^\n]{0,80}){0,3}\s*$/i,
    "",
  );
  return b.trim();
}

/** Load the tailored packet data + resolved JD for a job that's already been tailored. */
async function packetContext(db: Db, backend: ModelBackend, id: string) {
  const job = getJob(db, id);
  if (!job) throw new Error("job not found");
  if (!job.output_path) throw new Error("Tailor this job first.");
  const dir = path.join(paths.root, job.output_path);
  const tjPath = path.join(dir, "tailored.json");
  if (!existsSync(tjPath)) throw new Error("Re-tailor this job to enable this (older packet).");
  const tailored = JSON.parse(await readFile(tjPath, "utf8")) as {
    resume: { contact: Record<string, unknown> };
    job: { company: string; role: string; contacts?: unknown[] };
  };
  const jdFile = path.join(dir, "job-description.md");
  const jd = job.jd_text?.trim()
    ? job.jd_text
    : existsSync(jdFile)
      ? await readFile(jdFile, "utf8")
      : await fetchJobDescription(backend, {
          url: job.source_url,
          title: job.role,
          company: job.company,
          location: job.location,
        });
  return { job, dir, tailored, jd };
}

type Tailored = { resume: { contact: Record<string, unknown> }; job: { company: string; role: string; contacts?: unknown[] } };
type LetterConfig = { letter: { closing?: string; name?: string; title?: string } };

/** Wrap a cover-letter BODY with the standard greeting + configured sign-off, write cover-letter.md,
 *  and render cover-letter.pdf. Shared by the model-generated path and the manual-edit path so an
 *  edited letter formats identically to a generated one. Returns the .md text. */
async function writeCoverArtifacts(
  dir: string,
  tailored: Tailored,
  config: LetterConfig,
  body: string,
): Promise<string> {
  const cover = stripLetterChrome(body);
  const contact = tailored.resume.contact as { name?: string; headline?: string };
  const closing = config.letter.closing?.trim() || "Thank you and all the best,";
  const sigName = config.letter.name?.trim() || contact.name || "";
  const sigTitle = config.letter.title?.trim() || contact.headline || "";
  const sig = [sigName, sigTitle].filter(Boolean).join("\n");
  const md = `Dear Hiring Team,\n\n${cover}\n\n${closing}\n\n${sig}\n`;
  await writeFile(path.join(dir, "cover-letter.md"), md, "utf8");
  await renderHtmlToPdf(
    coverLetterHtml({
      contact: tailored.resume.contact as any,
      company: tailored.job.company,
      role: tailored.job.role,
      date: todayIso(),
      body: cover,
      closing,
      sigName,
      sigTitle,
    }),
    path.join(dir, "cover-letter.pdf"),
  );
  return md;
}

/** Resolve a tailored job's output dir + tailored.json without a model backend (for edit/save). */
async function packetFiles(db: Db, id: string): Promise<{ dir: string; tailored: Tailored }> {
  const job = getJob(db, id);
  if (!job?.output_path) throw new Error("Tailor this job first.");
  const dir = path.join(paths.root, job.output_path);
  const tjPath = path.join(dir, "tailored.json");
  if (!existsSync(tjPath)) throw new Error("Re-tailor this job to enable this (older packet).");
  return { dir, tailored: JSON.parse(await readFile(tjPath, "utf8")) as Tailored };
}

/** Generate the cover letter for an already-tailored job, on demand. Writes .md + .pdf. */
export async function runCoverLetter(id: string, onProgress?: (s: string) => void): Promise<string> {
  const masterProfile = await loadProfile();
  return withBackend("cover-letter", async ({ config, db, backend }) => {
    const { dir, tailored, jd } = await packetContext(db, backend, id);
    // If a letter already exists, feed it back so a redraft comes out genuinely different.
    const existing = existsSync(path.join(dir, "cover-letter.md"))
      ? await readFile(path.join(dir, "cover-letter.md"), "utf8")
      : undefined;
    onProgress?.(existing ? "redrafting cover letter" : "writing cover letter");
    const raw = await writeCoverLetter(backend, {
      masterProfile,
      jobDescription: jd,
      company: tailored.job.company,
      role: tailored.job.role,
      previous: existing,
    });
    return writeCoverArtifacts(dir, tailored, config, raw);
  });
}

/** Save a user-EDITED cover letter: re-wrap + re-render the PDF from the edited text, no model call.
 *  Lets you fix wording/facts by hand instead of regenerating. `body` may include or omit the
 *  greeting/sign-off — they're stripped and re-applied consistently. */
export async function saveCoverLetter(id: string, body: string): Promise<string> {
  return withBackend("cover-edit", async ({ config, db }) => {
    const { dir, tailored } = await packetFiles(db, id);
    return writeCoverArtifacts(dir, tailored, config, body);
  });
}

/** The tailored résumé JSON for an already-tailored job, for the in-place editor. */
export async function getResume(id: string): Promise<ResumeData> {
  return withBackend("resume-load", async ({ db }) => {
    const { tailored } = await packetFiles(db, id);
    return (tailored as unknown as { resume: ResumeData }).resume;
  });
}

/** Save a user-EDITED résumé: persist tailored.json and re-render the 2-page PDF, no model call.
 *  The job facts are preserved; only the résumé (contact/summary/sections) is replaced. */
export async function saveResume(id: string, resume: ResumeData): Promise<void> {
  return withBackend("resume-edit", async ({ db }) => {
    const { dir, tailored } = await packetFiles(db, id);
    const merged = { resume, job: (tailored as unknown as { job: unknown }).job };
    await writeFile(path.join(dir, "tailored.json"), JSON.stringify(merged), "utf8");
    await renderHtmlToPdf(resumeHtml(resume), path.join(dir, "resume.pdf"), { fitPages: 2 });
  });
}
