import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { paths } from "../paths.js";

export type Ats = "greenhouse" | "lever" | "ashby";
export interface CompanyRef {
  ats: Ats;
  slug: string;
}

/** Parse one line of companies.md into an ATS + slug, or null if it isn't recognizable. */
export function parseCompanyEntry(raw: string): CompanyRef | null {
  const line = raw.trim();
  if (!line || line.startsWith("#")) return null;

  // Explicit form: "greenhouse:slug" | "lever:slug" | "ashby:slug"
  const explicit = line.match(/^(greenhouse|lever|ashby)\s*:\s*([A-Za-z0-9_.-]+)\s*$/i);
  if (explicit) {
    return { ats: explicit[1]!.toLowerCase() as Ats, slug: explicit[2]! };
  }

  // URL form: pull the ATS from the host and the slug from the first path segment.
  const url = line.match(/^https?:\/\/[^\s]+/i)?.[0];
  if (url) {
    try {
      const u = new URL(url);
      const host = u.hostname.toLowerCase();
      const seg = u.pathname.split("/").filter(Boolean);
      const first = seg[0];
      if (host.includes("greenhouse.io") && first) {
        // boards.greenhouse.io/<slug>, job-boards.greenhouse.io/<slug>/jobs/123
        const slug = first === "embed" ? seg[1] : first;
        if (slug) return { ats: "greenhouse", slug };
      }
      if (host.includes("lever.co") && first) {
        // jobs.lever.co/<slug>, api.lever.co/v0/postings/<slug>
        const idx = seg.indexOf("postings");
        const slug = idx >= 0 ? seg[idx + 1] : first;
        if (slug) return { ats: "lever", slug };
      }
      if (host.includes("ashbyhq.com") && seg.length) {
        // jobs.ashbyhq.com/<slug>, api.ashbyhq.com/posting-api/job-board/<slug>
        const idx = seg.indexOf("job-board");
        const slug = idx >= 0 ? seg[idx + 1] : first;
        if (slug) return { ats: "ashby", slug };
      }
    } catch {
      /* not a valid URL — fall through */
    }
  }
  return null;
}

/**
 * Load the user's target companies for the ATS feeds from profile/companies.md. Unrecognized
 * lines (plain company names we can't map to an ATS) are returned so callers can warn.
 */
export async function loadCompanies(): Promise<{ refs: CompanyRef[]; unresolved: string[] }> {
  if (!existsSync(paths.companies)) return { refs: [], unresolved: [] };
  const text = await readFile(paths.companies, "utf8");
  const refs: CompanyRef[] = [];
  const unresolved: string[] = [];
  const seen = new Set<string>();
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const ref = parseCompanyEntry(t);
    if (!ref) {
      unresolved.push(t);
      continue;
    }
    const key = `${ref.ats}:${ref.slug.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      refs.push(ref);
    }
  }
  return { refs, unresolved };
}
