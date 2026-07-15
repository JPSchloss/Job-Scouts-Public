import type { ModelBackend } from "../model/index.js";
import type { ScoutedJob, SearchCriteria } from "./types.js";
import { scoutJobs } from "../agents/scout.js";

/** The original model + web-search discovery, wrapped as a source. Its links get verified later. */
export async function websearchSource(
  backend: ModelBackend,
  criteria: SearchCriteria,
  count = 20,
): Promise<ScoutedJob[]> {
  const jobs = await scoutJobs(backend, {
    masterProfile: criteria.masterProfile,
    criteria: criteria.criteriaText,
    count,
  });
  return jobs.map((j) => ({
    title: j.title,
    company: j.company,
    url: j.url,
    location: j.location,
    summary: j.summary,
    source: "websearch",
  }));
}
