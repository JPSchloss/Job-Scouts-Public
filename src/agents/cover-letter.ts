import type { ModelBackend } from "../model/index.js";
import { applicationVoice } from "./style.js";
import { stripEmDashes } from "./prose.js";

const TASK = `You write a cover letter in the FIRST PERSON, as the candidate writing for himself. Follow the WRITING GUIDANCE below exactly — it carries the author's real voice and the craft rules. It should read like the author on his best day: warm, clear, PhD-level, and backed by specifics — not a template, not a hedge, not stoic.

Orientation for a COVER LETTER specifically:
- The implicit question is "why you, and why this role." The FIRST sentence answers it plainly — no long windup, no colon-lede.
- Body: two or three paragraphs. Each makes ONE point and BACKS IT with a specific, named example — the project, what you actually did, the constraint it lived inside, and the concrete result (a real number, scale, or outcome). Connect it logically to what THIS role needs. Every paragraph should leave the reader with a concrete thing they now know you've done — never a sentence that could be true of any strong applicant.
- Choose the 2-3 experiences that map most directly to this role's real needs; don't tour everything.
- Close: one measured paragraph that states the fit plainly. No call to action, no "I'd love to," no punchy final line. (A sign-off is added separately, so do not write one.)
- Engage the company's SUBSTANCE as a peer (a specific line in the JD, a real project) — never mirror recruiting boilerplate.

Rules:
- Ground every claim in the candidate's real background; never invent. Draw on the breadth of the background; don't build the whole letter around one project or repeat a single headline metric. If a listed requirement isn't covered by real experience, omit it rather than gesture at it.
- FACTUAL ACCURACY (critical): never state a tenure or duration ("for two years", "over the past three years", "a decade of…") unless the profile's dates explicitly support it. If you reference how long he did something, DERIVE it from the actual start/end dates in the profile and never round up or inflate — an 8-month role is not "two years". When in doubt, name the WORK and the employer without quantifying the time at all.
- AVOID AI-PATTERN PHRASING: do not enumerate the job's responsibilities by count ("one of the four things this role is responsible for…", "the second of the three pillars…") — reference the specific element directly and naturally. Avoid filler scaffolding like "is something I have spent my career doing"; state the concrete work plainly (what he built/did, where, and the result).
- Output ONLY the body paragraphs — no greeting ("Dear…"), no closing/signature. Those are added automatically.`;

/** Draft a cover letter in the author's voice, grounded in specifics. Pass `previous` to force a
 *  genuinely different redraft (different opening, structure, and lead experiences). */
export async function writeCoverLetter(
  backend: ModelBackend,
  args: {
    masterProfile: string;
    jobDescription: string;
    company: string;
    role: string;
    previous?: string;
  },
): Promise<string> {
  const guidance = await applicationVoice();
  const redraft = args.previous?.trim()
    ? `\n\n## REDRAFT — write a COMPLETELY DIFFERENT letter\nA previous version is below. Change the opening, the structure, and which experiences you lead with — a genuinely different angle. Do NOT reuse its phrasing or its lead example.\n\n### PREVIOUS DRAFT (avoid):\n${args.previous.trim()}`
    : "";
  const res = await backend.run({
    agentRole: "cover-letter",
    system: `${TASK}\n\n${guidance}`,
    prompt: `## CANDIDATE MASTER PROFILE\n${args.masterProfile}\n\n## JOB (${args.role} @ ${args.company})\n${args.jobDescription}${redraft}`,
  });
  return stripEmDashes(res.text.trim());
}
