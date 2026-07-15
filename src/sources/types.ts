/** A normalized job posting from any source. `url` must be the canonical apply/posting URL. */
export interface ScoutedJob {
  title: string;
  company: string;
  url: string;
  location?: string;
  remote?: boolean;
  summary?: string;
  source: string; // greenhouse | lever | ashby | websearch
}

export interface SearchCriteria {
  /** Lowercased title-relevance keywords; a job is kept if its title/tags match any. */
  keywords: string[];
  /** Raw criteria text (for the web-search source, which reasons over it). */
  criteriaText: string;
  masterProfile: string;
}

/** Relative trust in a source's link canonicality — higher wins on dedupe. */
export const SOURCE_PRIORITY: Record<string, number> = {
  greenhouse: 5,
  lever: 5,
  ashby: 5,
  websearch: 1,
};

// Compile keywords to word-boundary regexes so short tokens like "ai"/"ml" don't match inside
// words ("campaign", "html"). Short tokens (<4 chars) match as whole words; longer ones match as
// a prefix at a word start ("educat" → educator/education, "engineer" → engineering).
const _kwCache = new Map<string, RegExp[]>();
function keywordRegexes(keywords: string[]): RegExp[] {
  const key = keywords.join("|");
  let res = _kwCache.get(key);
  if (!res) {
    res = keywords.map((kw) => {
      const e = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return kw.trim().length < 4 ? new RegExp(`\\b${e}\\b`, "i") : new RegExp(`\\b${e}`, "i");
    });
    _kwCache.set(key, res);
  }
  return res;
}

/** Keep a job if any keyword matches its title (or provided extra text like tags), by word boundary. */
export function matchesKeywords(title: string, keywords: string[], extra = ""): boolean {
  if (keywords.length === 0) return true;
  const hay = title + " " + extra;
  return keywordRegexes(keywords).some((re) => re.test(hay));
}
