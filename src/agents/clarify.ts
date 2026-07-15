import type { ModelBackend } from "../model/index.js";
import { extractJson } from "./json.js";

const SYSTEM = `You are helping a candidate improve the profile that an automated job-application system reasons from. Read their MASTER PROFILE and find the highest-leverage GAPS and AMBIGUITIES — the things that, if clarified, would most improve how the system matches jobs, tailors résumés, and passes ATS review.

Ask about things like: unstated seniority/scope, vague or missing metrics, skills that look under-represented vs. how they actually work, tools/technologies used but not evidenced, ambiguous titles, employment gaps, location/work-model/comp preferences, or anything that reads as a weakness but might just be under-documented.

Return ONLY a JSON object (no prose, no fences) of this exact shape:
{ "questions": [ { "q": string, "why": string } ] }
- 5–7 questions, most valuable first.
- "q" is a specific, answerable question (not generic career advice).
- "why" is one short line on how the answer would help the system.
Do NOT invent facts. Base every question on something actually present or conspicuously absent in the profile.`;

export interface ClarifyQuestion {
  q: string;
  why: string;
}

/** Generate targeted clarifying questions about the candidate's background. */
export async function clarifyingQuestions(
  backend: ModelBackend,
  args: { masterProfile: string },
): Promise<ClarifyQuestion[]> {
  const res = await backend.run({
    agentRole: "clarify",
    model: "cheap", // generating questions from the profile — fast model is fine
    system: SYSTEM,
    prompt: `## CANDIDATE MASTER PROFILE\n${args.masterProfile}`,
  });
  const parsed = extractJson<{ questions: ClarifyQuestion[] }>(res.text);
  const qs = Array.isArray(parsed?.questions) ? parsed!.questions : [];
  return qs.filter((x) => x && typeof x.q === "string" && x.q.trim());
}

const STRUCTURE_SYSTEM = `You clean up a candidate's free-form corrections/clarifications about their own background into a tidy list of standalone, authoritative facts. These facts are folded into their profile and read by an automated job-application system, so each must stand on its own without the surrounding context.

Rules:
- Turn the input into discrete, self-contained factual statements. Split lists, drop lead-ins ("I have done all of this:"), and merge fragments that belong together.
- Preserve the candidate's meaning and every specific (company, tool, number, year) EXACTLY. Never invent, infer beyond what's written, or inflate.
- Write each as a concise third-person statement about the candidate (e.g. "Ran RAG in production at AlignAI, not just demos.", "Started in AI/ML (NLP) in 2014.").
- No em dashes. No duplicates.

Output ONLY a JSON array of strings (the cleaned facts), no prose, no fences.`;

/** Clean free-form clarification/correction text into a tidy list of standalone facts. Falls back
 *  to a simple line-split if the model output is unusable, so a save never loses the user's input. */
export async function structureCorrections(
  backend: ModelBackend,
  corrections: string,
): Promise<string[]> {
  const raw = corrections.trim();
  if (!raw) return [];
  const lineSplit = () =>
    raw
      .split(/\r?\n+/)
      .map((l) => l.replace(/^[-*•\s]+/, "").trim())
      .filter((l) => l && !/^[a-z ]+:$/i.test(l)); // drop bare "lead-in:" lines
  try {
    const res = await backend.run({
      agentRole: "clarify-structure",
      model: "mid", // light copy-edit / structuring — Sonnet is plenty
      system: STRUCTURE_SYSTEM,
      prompt: raw,
    });
    const arr = extractJson<string[]>(res.text);
    const clean = Array.isArray(arr) ? arr.map((s) => String(s).trim()).filter(Boolean) : [];
    return clean.length ? clean : lineSplit();
  } catch {
    return lineSplit();
  }
}
