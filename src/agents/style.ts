import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { paths } from "../paths.js";

async function readIf(p: string): Promise<string> {
  return existsSync(p) ? (await readFile(p, "utf8")).trim() : "";
}

// Load each reference once per process.
const cache = new Map<string, Promise<string>>();
function once(p: string): Promise<string> {
  if (!cache.has(p)) cache.set(p, readIf(p));
  return cache.get(p)!;
}
const voice = () => once(paths.writingStyle); // the author's voice: tone, syntax, diction, structure
const tells = () => once(paths.aiGiveaways); // researched list of AI giveaways to avoid
const craft = () => once(paths.professionalStyle); // senior-professional application craft rules

/** Kept for callers that only want the raw craft guide. */
export async function professionalStyle(): Promise<string> {
  return craft();
}

const APP_RECONCILE = `## Putting it together (application writing)

The result should read like the author on his best day: specific, logically built, warm, and human.
- **Voice:** match his tone, syntax, diction, and style conventions above — measured, clear, explanatory, and genuinely warm, with his connective flow and instinct to *demystify*. A PhD-level writer who teaches, not a stoic list of accomplishments.
- **Substance:** carry every claim with a SPECIFIC, NAMED example — the project, what he did, the constraint, and the concrete result. No sentence should be true of "any strong candidate"; if it could be, replace it with the fact. Build the logic plainly: what the role needs, the real thing he did, the result, why that maps.
- **Exception:** his voice profile is drawn from ARTICLES (impersonal, minimal "I"). Application writing is first-person about his OWN work — use "I" and speak to his experience directly, keeping his warmth and phrasing but dropping the impersonal stance.
- **Tone:** PhD-level substance, approachable and human — not stoic, not salesy. Confidence through thoroughness and specifics, never hype, superlatives, or coldness.`;

/**
 * Writing guidance for first-person APPLICATION prose (cover letters, answers, recruiter email):
 * the author's voice + the researched AI-giveaways + the application craft rules + a reconciliation.
 */
export async function applicationVoice(): Promise<string> {
  const [v, t, c] = await Promise.all([voice(), tells(), craft()]);
  const parts: string[] = [];
  if (v) parts.push(`# THE AUTHOR'S VOICE — match his tone, syntax, diction, and style conventions\n${v}`);
  if (t) parts.push(`# AI GIVEAWAYS TO AVOID (researched — never produce these)\n${t}`);
  if (c) parts.push(`# CRAFT RULES — apply these\n${c}`);
  if (v || c) parts.push(APP_RECONCILE);
  return parts.join("\n\n");
}

/**
 * Writing guidance for a MEDIUM ARTICLE in the author's voice: his voice profile (leaning on the
 * register of his own Medium technical explainers) + the researched AI-giveaways. Article *craft*
 * (hook, teach with code, tradeoffs, takeaway) is supplied by the article agent itself.
 */
export async function articleVoice(): Promise<string> {
  const [v, t] = await Promise.all([voice(), tells()]);
  const parts: string[] = [];
  if (v) {
    parts.push(
      `# THE AUTHOR'S VOICE — write this the way he writes his own Medium articles\n${v}\n\n` +
        `(This profile is drawn largely from his own Medium technical explainers. Match THAT register most: demystifying, teaching, warm, and clearly structured — you are writing a Medium article in his voice, not application prose.)`,
    );
  }
  if (t) parts.push(`# AI GIVEAWAYS TO AVOID (researched — never produce these)\n${t}`);
  return parts.join("\n\n");
}
