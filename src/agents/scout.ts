import type { ModelBackend } from "../model/index.js";
import { extractJson } from "./json.js";

export interface RawScoutedJob {
  title: string;
  company: string;
  url: string;
  location?: string;
  summary?: string; // short description from the posting/search
}

const SYSTEM = `You are a job scout. Using web search, find REAL, currently-open job postings that are a close match to a candidate's background and their stated target criteria.

Rules:
- Only return jobs you actually found in the search results, with the EXACT posting URL as it appeared — never guess, construct, or pattern-match a URL (e.g. don't fabricate a Greenhouse/Lever job id). If you don't have the real URL from a result, drop the job.
- Strongly prefer the canonical posting on the employer's own careers site or ATS (Greenhouse/Lever/Ashby/Workday) over aggregators; these are the most likely to still be live and verifiable.
- Only include postings that appear currently OPEN. Skip anything that reads as filled, expired, or archived.
- Favor close matches to the candidate's actual experience and the criteria (role, seniority, location, must-haves). Skip obvious mismatches.
- Deduplicate; one entry per distinct posting.

Output ONLY a JSON array (no prose, no code fences):
[ { "title": string, "company": string, "url": string, "location": string, "summary": string } ]
"summary" is 1-2 sentences on what the role is and why it fits. Return up to the requested count; fewer is fine if you can't find good matches.`;

/** Discover close-match job postings via web search. */
export async function scoutJobs(
  backend: ModelBackend,
  args: { masterProfile: string; criteria: string; count: number },
): Promise<RawScoutedJob[]> {
  const res = await backend.run({
    agentRole: "job-scout",
    system: SYSTEM,
    webSearch: true,
    prompt: `Find up to ${args.count} currently-open jobs closely matching this candidate.\n\n## CANDIDATE MASTER PROFILE\n${args.masterProfile}\n\n## TARGET CRITERIA\n${args.criteria}`,
  });

  const jobs = extractJson<RawScoutedJob[]>(res.text);
  if (!Array.isArray(jobs)) throw new Error("Scout did not return a JSON array of jobs.");
  return jobs.filter((j) => j?.company && j?.title && j?.url);
}
