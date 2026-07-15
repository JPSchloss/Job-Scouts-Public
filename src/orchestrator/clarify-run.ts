import { readFile, appendFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { paths } from "../paths.js";
import { loadProfile } from "../profile.js";
import { clarifyingQuestions, structureCorrections, type ClarifyQuestion } from "../agents/clarify.js";
import { todayIso } from "../jobs/identity.js";
import { withBackend } from "./run.js";

/** Generate clarifying questions about the candidate's background. */
export async function getClarifyQuestions(): Promise<ClarifyQuestion[]> {
  const masterProfile = await loadProfile();
  return withBackend("clarify", ({ backend }) => clarifyingQuestions(backend, { masterProfile }));
}

/** The clarifications the candidate has already saved (for display). */
export async function readClarifications(): Promise<string> {
  return existsSync(paths.clarifications) ? readFile(paths.clarifications, "utf8") : "";
}

/**
 * Append the candidate's answers + free-form corrections to profile/clarifications.md. This file
 * is folded into loadProfile(), so everything saved here informs future matching and tailoring.
 */
export async function saveClarifications(input: {
  answers?: { q: string; a: string }[];
  corrections?: string;
}): Promise<void> {
  const answers = (input.answers ?? []).filter((x) => x?.a?.trim());
  const corrections = (input.corrections ?? "").trim();
  if (answers.length === 0 && !corrections) return;

  // Clean free-form corrections into a tidy list of standalone facts so both the saved profile and
  // what the model reads are crisp, not a raw text dump.
  const facts = corrections
    ? await withBackend("clarify-structure", ({ backend }) => structureCorrections(backend, corrections))
    : [];

  let block = `\n## Clarifications — ${todayIso()}\n\n`;
  for (const { q, a } of answers) {
    block += `**Q: ${q.trim()}**\n${a.trim()}\n\n`;
  }
  if (facts.length) {
    block += `**Corrections and clarifications:**\n${facts.map((f) => `- ${f}`).join("\n")}\n\n`;
  }

  await mkdir(paths.profile, { recursive: true });
  await appendFile(paths.clarifications, block, "utf8");
}
