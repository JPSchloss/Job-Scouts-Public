import type { ModelBackend } from "../model/index.js";
import type { ResumeData } from "../pdf/resume-template.js";
import type { JobFacts } from "../jobs/facts.js";
import { extractJson } from "./json.js";
import { stripEmDashes } from "./prose.js";

export interface TailorResult {
  job: JobFacts;
  resume: ResumeData;
  highlights: string[]; // things to emphasize for this role
}

const SYSTEM = `You are an expert résumé tailor. Given a candidate's MASTER PROFILE and a JOB DESCRIPTION, you do two things: (1) extract structured facts about the posting, and (2) produce a résumé tailored to that specific role.

Résumé rules:
- Use ONLY facts present in the master profile. NEVER invent experience, titles, dates, metrics, or skills.
- Select, reorder, and rephrase content to emphasize what is most relevant to THIS role. Drop what isn't relevant. Aim for a focused 1–2 page résumé, not an exhaustive dump.
- Where the candidate genuinely has the experience, mirror the job description's important terminology/keywords so the résumé reads well to both a human and an ATS. Do not keyword-stuff or claim things not supported by the profile.
- Keep bullets outcome-oriented and specific; preserve real metrics.
- SHOW RANGE: the summary and highlights should convey the candidate's full breadth (production ML, agentic/LLM systems, evaluation, teaching/leadership, etc.), not fixate on one flagship project. Use any single headline metric at most once — don't repeat the same number across the summary and multiple bullets; spread evidence across different work.
- Pull contact info (name, email, phone, location, links) from the master profile.
- LENGTH: target a clean TWO pages (one if the history is short). Prioritize the most relevant and most recent; compress or drop the rest. Do NOT let content spill just a few lines onto a third page — either commit to two full pages or condense to fit two. Prefer 4-6 tight bullets on recent/relevant roles and 1-3 on older ones.
- VERB TENSE: use PAST TENSE for EVERY role's bullets, INCLUDING the current one (e.g. "Taught…", "Built…", "Designed…", "Led…"). Every accomplishment bullet begins with a past-tense verb. Do NOT use present tense in bullets even for the current/ongoing role — the whole résumé must read in one consistent past tense.
- SUMMARY STYLE: write 2–4 flowing, natural sentences a real person would write. Lead with a noun profile (e.g. "Software engineer specializing in generative AI, with 8+ years…"). Do NOT drop the subject and open clauses with a bare present-tense verb ("Ships…", "Owns…", "Combines…") — it reads robotic and machine-generated. For accomplishments use present-perfect ("Has shipped…", "Has owned…", "Has combined…") or fold them into complete sentences.
- PUNCTUATION: never use em dashes ("—") anywhere in the résumé — not in the summary and not in bullets. They read as AI-generated. Use commas, "and", colons, semicolons, or parentheses instead. The ONLY dash permitted is the en dash inside a date range (e.g. "Apr 2024 – Oct 2025").
- ORDER: every Experience/Education section MUST be strictly reverse-chronological — the role or degree with the most recent END date first (a "Present"/current role is the most recent), then next-most-recent, and so on. Out-of-order history is a red flag to recruiters.

Job-facts rules:
- Extract company, role, location, work model (Remote/Hybrid/On-site), compensation/salary, and employment type FROM THE JOB DESCRIPTION. Use "" for anything not stated. Do NOT guess or invent compensation.
- COMPENSATION: look carefully through the WHOLE posting for any pay/salary range or dollar figures — phrases like "Pay range", "Salary range", "Base salary", "$120,000 - $150,000", "compensation". If any appear, copy the exact figures verbatim into compensation. Only use "" when the posting truly states no numbers.
- Extract any named people in the posting as contacts (hiring manager, recruiter, team lead) with whatever details are present (name, title, email, LinkedIn). If none are named, use an empty array. Do NOT invent contacts.

Output ONLY a single JSON object (no markdown fences, no prose) with EXACTLY this shape:
{
  "job": {
    "company": string,
    "role": string,
    "location": string,
    "workModel": string,
    "compensation": string,
    "employmentType": string,
    "contacts": [ { "kind": "hiring_manager" | "recruiter" | "team_lead" | "other", "name": string, "title": string, "email": string, "linkedin": string } ]
  },
  "resume": {
    "contact": { "name": string, "headline": string, "email": string, "phone": string, "location": string, "links": string[] },
    "summary": string,
    "sections": [ { "title": string, "items": [ { "organization": string, "title": string, "location": string, "dates": string, "bullets": string[], "text": string } ] } ]
  },
  "highlights": string[]
}
For the résumé (Harvard format), "sections" should include Experience (reverse-chronological), Education, Skills, and any other relevant section.
- Experience/Education items: fill "organization" (employer or school), "title" (role or degree), "location" (City, State, or "Remote"), and "dates" (e.g. "Jan 2023 – Present" or "2019 – 2021"). Put accomplishments in "bullets" (outcome-led, past tense for past roles). Leave "text" "".
- Skills / summary-list items: put the content in "text" (e.g. "Languages: Python, TypeScript, SQL") or "bullets", and leave organization/title/location/dates "".
"highlights" is 3-6 things to emphasize when applying to this specific role. Use "" for optional string fields you don't have.`;

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/** A sortable [end, start] key from a "Apr 2024 – Oct 2025" / "2019 – 2021" / "Jan 2023 – Present"
 *  date string. Present/current → +Infinity; unparseable → -Infinity (sorts to the bottom). */
function chronKey(datesStr: string): [number, number] {
  const parts = datesStr.split(/\s*[–—-]\s*/).filter(Boolean);
  const startTok = parts[0] ?? "";
  const endTok = (parts.length > 1 ? parts[parts.length - 1] : parts[0]) ?? "";
  const val = (tok: string, yearDefaultMonth: number): number => {
    if (/present|current|now|ongoing|to date/i.test(tok)) return Number.POSITIVE_INFINITY;
    const y = tok.match(/\b(?:19|20)\d{2}\b/);
    if (!y) return Number.NEGATIVE_INFINITY;
    const mon = tok.toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/)?.[1];
    return parseInt(y[0], 10) * 12 + (mon ? MONTHS[mon] ?? yearDefaultMonth : yearDefaultMonth);
  };
  return [val(endTok, 11), val(startTok, 0)];
}

/** Enforce strict reverse-chronological order within every Experience/Education section, so an
 *  out-of-order history never reaches the reviewer even if the model returns one. Stable for ties. */
function sortHistoryReverseChron(resume: ResumeData): void {
  for (const s of resume.sections) {
    if (!/experience|employment|education/i.test(s.title)) continue;
    const cmp = (a: number, b: number) => (a === b ? 0 : a > b ? -1 : 1); // desc, Infinity-safe
    s.items = s.items
      .map((it, i) => ({ it, i, k: chronKey(it.dates ?? it.subheading ?? "") }))
      .sort((a, b) => cmp(a.k[0], b.k[0]) || cmp(a.k[1], b.k[1]) || a.i - b.i)
      .map((x) => x.it);
  }
}

/** Strip em dashes (an AI tell) from the résumé's prose fields — a net for when the model uses one
 *  despite the prompt. Leaves the dates field alone (its en dash in a range is correct). */
function cleanResumeProse(resume: ResumeData): void {
  if (resume.summary) resume.summary = stripEmDashes(resume.summary);
  for (const s of resume.sections) {
    for (const it of s.items) {
      if (it.text) it.text = stripEmDashes(it.text);
      if (it.bullets) it.bullets = it.bullets.map(stripEmDashes);
    }
  }
}

/** Tailor the master profile to a specific job description. One model call.
 *  `feedback` (optional) carries ATS-reviewer gaps to address on a revise pass. */
export async function tailorResume(
  backend: ModelBackend,
  args: { masterProfile: string; jobDescription: string; feedback?: string },
): Promise<TailorResult> {
  const fb = args.feedback
    ? `\n\n## REVISE — a prior attempt fell short on an ATS review. Address these specific gaps (only using true facts from the profile; do not invent):\n${args.feedback}`
    : "";
  const basePrompt = `## CANDIDATE MASTER PROFILE\n${args.masterProfile}\n\n## JOB DESCRIPTION\n${args.jobDescription}${fb}`;

  // One retry with a stricter nudge: models occasionally answer conversationally (e.g. when the JD
  // is thin or odd), which yields no JSON. A second, blunt ask almost always recovers it.
  const attempt = (prompt: string) =>
    backend.run({ agentRole: "resume-tailor", system: SYSTEM, prompt });
  let result: TailorResult;
  try {
    result = extractJson<TailorResult>((await attempt(basePrompt)).text);
  } catch {
    const res = await attempt(
      `${basePrompt}\n\nIMPORTANT: Respond with ONLY the single JSON object specified above — no prose, no explanation, no markdown fences. Start your response with "{".`,
    );
    result = extractJson<TailorResult>(res.text);
  }
  if (
    !result?.job?.company ||
    !result.job.role ||
    !result?.resume?.contact?.name ||
    !Array.isArray(result.resume.sections)
  ) {
    throw new Error("Tailored JSON missing required fields (job.company/job.role/resume.contact.name/sections).");
  }
  result.highlights ??= [];
  result.job.contacts ??= [];
  sortHistoryReverseChron(result.resume);
  cleanResumeProse(result.resume);
  return result;
}

// ---------------------------------------------------------------------------
// Diff-based revise (used by the ATS revise loop / dream-job boost). Instead of regenerating the
// ENTIRE résumé each pass (~5-12k output tokens), the model returns a MINIMAL PATCH — only the
// bullets/summary/skills it changes to close the ATS gaps — which we apply in code. Cuts output
// tokens ~5-8x per pass and makes each pass much faster, with no loss of tailoring quality.
// ---------------------------------------------------------------------------

interface ResumeRevision {
  summary?: string | null; // replacement summary, or null/omitted to keep the current one
  entryEdits?: Array<{
    organization: string; // which entry to edit (matched case-insensitively on organization)
    setBullets?: string[]; // full replacement of that entry's bullets
    addBullets?: string[]; // bullets to append to that entry
  }>;
  skillsAdd?: string[]; // truthful keywords to weave into the Skills line
}

const REVISE_SYSTEM = `You improve an ALREADY-TAILORED résumé to close specific ATS-reviewer gaps, changing as LITTLE as possible. You are given the current résumé (as JSON), the job description, the candidate's master profile, and the reviewer's gaps.

Return ONLY a minimal JSON PATCH of the changes needed to raise the ATS score — do NOT restate unchanged content.

Rules:
- Use ONLY true facts from the master profile. NEVER invent experience, titles, metrics, or skills. If a missing keyword isn't backed by real experience, leave it out.
- Prefer editing/adding a few bullets on the MOST RELEVANT entries and weaving missing keywords into the Skills line. Keep every bullet outcome-led and specific.
- VERB TENSE: every bullet you write or edit must be PAST TENSE, for every role including the current one ("Taught", "Built", "Designed", "Led").
- PUNCTUATION: never use em dashes ("—"). Use commas, "and", colons, or parentheses.

Output ONLY this JSON object (no prose, no fences):
{
  "summary": string | null,
  "entryEdits": [ { "organization": string, "setBullets"?: string[], "addBullets"?: string[] } ],
  "skillsAdd": string[]
}
Use null / empty arrays for anything you're not changing. "organization" must exactly match an existing entry's organization.`;

/** Apply a minimal revision patch to a résumé, returning a new ResumeData (original untouched). */
function applyRevision(resume: ResumeData, rev: ResumeRevision): ResumeData {
  const next: ResumeData = structuredClone(resume);
  if (rev.summary && rev.summary.trim()) next.summary = rev.summary.trim();

  for (const edit of rev.entryEdits ?? []) {
    const target = (edit.organization ?? "").trim().toLowerCase();
    if (!target) continue;
    for (const section of next.sections) {
      for (const item of section.items) {
        if ((item.organization ?? item.heading ?? "").trim().toLowerCase() !== target) continue;
        if (edit.setBullets?.length) item.bullets = edit.setBullets;
        if (edit.addBullets?.length) item.bullets = [...(item.bullets ?? []), ...edit.addBullets];
      }
    }
  }

  if (rev.skillsAdd?.length) {
    const skills = next.sections.find((s) => /skill/i.test(s.title));
    const item = skills?.items[0];
    if (item) {
      const add = rev.skillsAdd.filter((k) => k.trim());
      if (add.length) item.text = [item.text?.trim(), add.join(", ")].filter(Boolean).join("; ");
    }
  }
  return next;
}

/** Revise a tailored résumé to address ATS gaps via a minimal patch. Returns the new résumé,
 *  re-normalized (reverse-chron + em-dash-free). Keeps job facts/highlights from the input. */
export async function reviseResume(
  backend: ModelBackend,
  args: { resume: ResumeData; masterProfile: string; jobDescription: string; feedback: string },
): Promise<ResumeData> {
  const prompt =
    `## CURRENT RÉSUMÉ (JSON)\n${JSON.stringify(args.resume)}\n\n` +
    `## JOB DESCRIPTION\n${args.jobDescription}\n\n` +
    `## CANDIDATE MASTER PROFILE (source of truth)\n${args.masterProfile}\n\n` +
    `## ATS REVIEWER GAPS TO CLOSE\n${args.feedback}`;
  const res = await backend.run({ agentRole: "resume-reviser", system: REVISE_SYSTEM, prompt });

  let rev: ResumeRevision;
  try {
    rev = extractJson<ResumeRevision>(res.text);
  } catch {
    return args.resume; // if the patch is unparseable, keep the current best rather than fail
  }
  const revised = applyRevision(args.resume, rev);
  sortHistoryReverseChron(revised);
  cleanResumeProse(revised);
  return revised;
}

// ---------------------------------------------------------------------------
// Tense-consistency pass. The whole résumé must read in ONE consistent past tense across every role
// (including the current one). Prompts alone don't reliably enforce this — the tailor slips into
// present tense for the current role, and diff-revise can reintroduce a mix — so we run a dedicated
// editor pass over the bullets. It's a light Sonnet call that touches ONLY verb tense.
// ---------------------------------------------------------------------------

const TENSE_SYSTEM = `You are a résumé copy editor. You are given a JSON array of résumé bullet points. Rewrite each so its verb tense is PAST TENSE (e.g. "Teach" -> "Taught", "Build" -> "Built", "Design" -> "Designed", "Lead" -> "Led", "Manage" -> "Managed", "Become" -> "Became", "Own" -> "Owned", "am responsible for" -> "was responsible for").

STRICT rules:
- Change ONLY verb tense. Preserve every fact, number, name, tool, and other word choice exactly. Do not reword, reorder, shorten, embellish, or add anything.
- If a bullet is already fully past tense, return it UNCHANGED.
- Return the SAME number of items in the SAME order as the input.
- Never use em dashes.

Output ONLY a JSON array of strings (the corrected bullets) — same length and order as the input, no prose, no fences.`;

/** Enforce one consistent past tense across every bullet in the résumé. Returns a new ResumeData;
 *  on any shape mismatch or parse failure it returns the input unchanged (never drops content). */
export async function enforcePastTense(
  backend: ModelBackend,
  resume: ResumeData,
): Promise<ResumeData> {
  const locs: Array<{ si: number; ii: number; bi: number }> = [];
  const bullets: string[] = [];
  resume.sections.forEach((s, si) =>
    s.items.forEach((it, ii) =>
      (it.bullets ?? []).forEach((b, bi) => {
        locs.push({ si, ii, bi });
        bullets.push(b);
      }),
    ),
  );
  if (bullets.length === 0) return resume;

  const res = await backend.run({
    agentRole: "tense-editor",
    model: "mid", // mechanical copy-edit — Sonnet is plenty
    system: TENSE_SYSTEM,
    prompt: JSON.stringify(bullets),
  });

  let fixed: string[];
  try {
    fixed = extractJson<string[]>(res.text);
  } catch {
    return resume;
  }
  if (!Array.isArray(fixed) || fixed.length !== bullets.length) return resume; // shape mismatch — keep original

  const next = structuredClone(resume);
  locs.forEach((l, idx) => {
    const v = fixed[idx];
    if (typeof v === "string" && v.trim()) {
      next.sections[l.si]!.items[l.ii]!.bullets![l.bi] = stripEmDashes(v.trim());
    }
  });
  return next;
}
