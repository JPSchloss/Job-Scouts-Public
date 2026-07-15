import type { ScoutedJob } from "./types.js";
import { matchesKeywords } from "./types.js";
import type { Ats, CompanyRef } from "./companies.js";

const UA = { "user-agent": "Mozilla/5.0 (compatible; JobScouts/1.0)" };

async function getJson(url: string): Promise<any | null> {
  try {
    const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function titleCase(slug: string): string {
  return slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Greenhouse public board API — canonical `absolute_url`, includes `company_name`. */
async function greenhouse(slug: string, keywords: string[]): Promise<ScoutedJob[]> {
  const d = await getJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`);
  const jobs: any[] = d?.jobs ?? [];
  return jobs
    .filter((j) => j?.title && j?.absolute_url && matchesKeywords(j.title, keywords))
    .map((j) => ({
      title: String(j.title).trim(),
      company: j.company_name || titleCase(slug),
      url: j.absolute_url,
      location: j.location?.name ?? undefined,
      remote: /remote/i.test(j.location?.name ?? ""),
      source: "greenhouse",
    }));
}

/** Lever postings API — `text` is the title, `hostedUrl` is canonical; no company name. */
async function lever(slug: string, keywords: string[]): Promise<ScoutedJob[]> {
  const d = await getJson(`https://api.lever.co/v0/postings/${slug}?mode=json`);
  const jobs: any[] = Array.isArray(d) ? d : [];
  return jobs
    .filter((j) => j?.text && (j?.hostedUrl || j?.applyUrl) && matchesKeywords(j.text, keywords))
    .map((j) => ({
      title: String(j.text).trim(),
      company: titleCase(slug),
      url: j.hostedUrl || j.applyUrl,
      location: j.categories?.location ?? undefined,
      remote: /remote/i.test(j.categories?.location ?? j.workplaceType ?? ""),
      source: "lever",
    }));
}

/** Ashby public job-board API — `jobUrl`/`applyUrl` canonical; `isRemote` flag. */
async function ashby(slug: string, keywords: string[]): Promise<ScoutedJob[]> {
  const d = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
  const jobs: any[] = d?.jobs ?? [];
  return jobs
    .filter(
      (j) =>
        j?.title &&
        (j?.jobUrl || j?.applyUrl) &&
        j?.isListed !== false &&
        matchesKeywords(j.title, keywords),
    )
    .map((j) => ({
      title: String(j.title).trim(),
      company: titleCase(slug),
      url: j.jobUrl || j.applyUrl,
      location: j.location ?? undefined,
      remote: !!j.isRemote,
      source: "ashby",
    }));
}

const FETCHERS: Record<Ats, (slug: string, kw: string[]) => Promise<ScoutedJob[]>> = {
  greenhouse,
  lever,
  ashby,
};

/** Fetch open, keyword-relevant jobs for one company's ATS board. Never throws. */
export async function fetchAtsCompany(ref: CompanyRef, keywords: string[]): Promise<ScoutedJob[]> {
  try {
    return await FETCHERS[ref.ats](ref.slug, keywords);
  } catch {
    return [];
  }
}
