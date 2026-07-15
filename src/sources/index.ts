import type { Config } from "../config.js";
import type { ModelBackend } from "../model/index.js";
import type { ScoutedJob, SearchCriteria } from "./types.js";
import { SOURCE_PRIORITY } from "./types.js";
import { loadCompanies } from "./companies.js";
import { fetchAtsCompany } from "./ats.js";
import { websearchSource } from "./websearch.js";

const ATS_NAMES = new Set(["greenhouse", "lever", "ashby"]);
const normName = (n: string): string => (n === "web" ? "websearch" : n.toLowerCase());

/**
 * Fan out across all enabled sources in parallel, normalize, and dedupe to one entry per posting
 * (preferring the most-canonical source's link). A failing source contributes nothing rather than
 * failing the run.
 */
export async function gatherJobs(
  backend: ModelBackend,
  config: Config,
  criteria: SearchCriteria,
  log: (m: string) => void = () => {},
): Promise<ScoutedJob[]> {
  const enabled = new Set((config.search.sources ?? []).map(normName));
  const tasks: Promise<{ source: string; jobs: ScoutedJob[] }>[] = [];

  // ATS feeds — one task per target company.
  if ([...ATS_NAMES].some((a) => enabled.has(a))) {
    const { refs, unresolved } = await loadCompanies();
    if (unresolved.length) {
      log(`  ${unresolved.length} company line(s) not recognized (use an ATS URL or "ats:slug").`);
    }
    for (const ref of refs) {
      if (!enabled.has(ref.ats)) continue;
      tasks.push(
        fetchAtsCompany(ref, criteria.keywords).then((jobs) => ({
          source: `${ref.ats}:${ref.slug}`,
          jobs,
        })),
      );
    }
  }

  // Web-search discovery.
  if (enabled.has("websearch")) {
    tasks.push(
      websearchSource(backend, criteria)
        .then((jobs) => ({ source: "websearch", jobs }))
        .catch(() => ({ source: "websearch", jobs: [] as ScoutedJob[] })),
    );
  }

  const settled = await Promise.allSettled(tasks);
  const all: ScoutedJob[] = [];
  for (const s of settled) {
    if (s.status === "fulfilled" && s.value.jobs.length) {
      log(`  ${s.value.source}: ${s.value.jobs.length}`);
      all.push(...s.value.jobs);
    }
  }
  return balance(dedupe(all));
}

/**
 * Interleave results across companies/boards so one big employer (an AI company may list 100+
 * roles) can't dominate the downstream candidate cap. Round-robins by bucket = company for ATS
 * feeds, source name otherwise.
 */
function balance(jobs: ScoutedJob[]): ScoutedJob[] {
  const ats = new Set(["greenhouse", "lever", "ashby"]);
  const buckets = new Map<string, ScoutedJob[]>();
  for (const j of jobs) {
    const key = ats.has(j.source) ? `${j.source}:${j.company.toLowerCase()}` : j.source;
    (buckets.get(key) ?? buckets.set(key, []).get(key)!).push(j);
  }
  const lists = [...buckets.values()];
  const out: ScoutedJob[] = [];
  for (let i = 0; out.length < jobs.length; i++) {
    let added = false;
    for (const list of lists) {
      if (list[i]) {
        out.push(list[i]!);
        added = true;
      }
    }
    if (!added) break;
  }
  return out;
}

/** One entry per (company, title); keep the highest-priority source's version. */
function dedupe(jobs: ScoutedJob[]): ScoutedJob[] {
  const best = new Map<string, ScoutedJob>();
  for (const j of jobs) {
    if (!j.title?.trim() || !j.company?.trim() || !j.url) continue;
    const key = `${j.company.toLowerCase().trim()}|${j.title.toLowerCase().replace(/\s+/g, " ").trim()}`;
    const cur = best.get(key);
    if (!cur || (SOURCE_PRIORITY[j.source] ?? 0) > (SOURCE_PRIORITY[cur.source] ?? 0)) {
      best.set(key, j);
    }
  }
  return [...best.values()];
}
