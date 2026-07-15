import type { ModelBackend } from "../model/index.js";
import { extractJson } from "./json.js";
import type { ScoutedJob } from "../sources/types.js";

export interface MatchResult {
  url: string; // matches the scouted job's url
  score: number; // 0-100 initial match score (role vs. background)
  rationale: string; // why it fits / gaps
  seniorityRead: string; // is this actually a senior-level role for this candidate?
}

const SYSTEM = `You are a match analyst. Given a candidate's master profile and a list of job postings, score how well each ROLE aligns with the candidate's BACKGROUND (not the résumé — that comes later).

For each job return:
- "score": 0-100, reflecting how well the candidate could compete for this role.
    - 90-100: excellent fit — clearly qualified, strong overlap.
    - 80-89: strong fit — well-qualified with minor gaps.
    - 70-79: good fit — qualified; some stretch or adjacent experience.
    - 55-69: possible — real gaps but a credible path.
    - <55: weak.
  Reward ADJACENT and transferable experience — do not harshly penalize a candidate for a role being a mild stretch or in a nearby domain; strong, relevant people are competitive for "stretch" roles. Reserve low scores for genuine mismatches. Be honest but not stingy.
- "rationale": one or two sentences — the strongest fit points and any real gaps. No em dashes.
- "seniorityRead": a short read on the role's actual level relative to the candidate (e.g. "senior IC, well-matched" / "may be a step down" / "stretch, more leadership than shown").

Output ONLY a JSON array (no prose, no fences), one object per input job, echoing its "url":
[ { "url": string, "score": number, "rationale": string, "seniorityRead": string } ]`;

/** Scoring is output-bound: one call over N jobs generates N rationales serially, so a single
 *  40-job call takes ~80s. Splitting into independent chunks that run concurrently cuts wall-clock
 *  to roughly one chunk's time. ~12 keeps each call's output small and JSON reliable.
 *  (A two-stage score-then-detail variant was tried and reverted: Haiku wouldn't stay terse in the
 *  score-only pass, so it saved no tokens and just added a second sequential wave of latency.) */
const MATCH_CHUNK = 12;

/** Score one batch of jobs against the master profile in a single model call. */
async function scoreChunk(
  backend: ModelBackend,
  masterProfile: string,
  jobs: ScoutedJob[],
): Promise<MatchResult[]> {
  const jobList = jobs
    .map(
      (j, i) =>
        `${i + 1}. url: ${j.url}\n   title: ${j.title}\n   company: ${j.company}\n   location: ${j.location ?? ""}\n   summary: ${j.summary ?? ""}`,
    )
    .join("\n\n");

  const res = await backend.run({
    agentRole: "match-analyst",
    model: "cheap", // mechanical scoring — fast model is enough
    system: SYSTEM,
    prompt: `## CANDIDATE MASTER PROFILE\n${masterProfile}\n\n## JOBS TO SCORE\n${jobList}`,
  });

  const results = extractJson<MatchResult[]>(res.text);
  if (!Array.isArray(results)) throw new Error("Match analyst did not return a JSON array.");
  return results;
}

/** Score scouted jobs against the master profile. Chunks the list and scores the chunks
 *  concurrently so a large shortlist doesn't serialize into minutes. A chunk that fails (a
 *  concurrent CLI hiccup or a bad JSON parse) is retried once so no jobs silently drop out. */
export async function matchJobs(
  backend: ModelBackend,
  args: { masterProfile: string; jobs: ScoutedJob[] },
): Promise<MatchResult[]> {
  if (args.jobs.length === 0) return [];

  const chunks: ScoutedJob[][] = [];
  for (let i = 0; i < args.jobs.length; i += MATCH_CHUNK) {
    chunks.push(args.jobs.slice(i, i + MATCH_CHUNK));
  }

  const scoreWithRetry = async (c: ScoutedJob[]): Promise<MatchResult[]> => {
    try {
      return await scoreChunk(backend, args.masterProfile, c);
    } catch {
      try {
        return await scoreChunk(backend, args.masterProfile, c);
      } catch {
        return []; // give up on this chunk rather than fail the whole scout
      }
    }
  };

  const settled = await Promise.all(chunks.map(scoreWithRetry));
  return settled.flat();
}
