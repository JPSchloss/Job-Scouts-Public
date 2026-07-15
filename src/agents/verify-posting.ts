export type LinkStatus = "live" | "dead" | "unknown";

const POSTING_KEYWORDS = [
  "responsib",
  "requir",
  "qualif",
  "experience",
  "you'll",
  "the role",
  "apply",
  "about the job",
];

// Phrases a removed/closed posting shows (often after a redirect to a generic page).
const CLOSED_SIGNALS = [
  "no longer available",
  "no longer accepting",
  "position has been filled",
  "job not found",
  "posting is closed",
  "this job is no longer",
  "page not found",
  "404",
];

/**
 * Verify a job posting URL actually resolves to a live posting — the missing check that lets
 * "ghost postings" (great-looking jobs with dead links) onto the board. Returns:
 *   "live"    — resolves and looks like a real posting (or mentions the company)
 *   "dead"    — 404/410, or a clear "no longer available / filled" page → drop it
 *   "unknown" — bot-blocked (403/429), JS-rendered shell, or unreachable → keep but flag
 */
export async function verifyPosting(
  url: string | null | undefined,
  hint?: { company?: string; title?: string },
): Promise<LinkStatus> {
  if (!url || !/^https?:\/\//i.test(url)) return "dead";
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(10000),
      headers: { "user-agent": "Mozilla/5.0 (compatible; JobScouts/1.0; +link-check)" },
    });
    if (res.status === 404 || res.status === 410) return "dead";
    if (!res.ok) return "unknown"; // 403/429/5xx — blocked or transient, not confirmed dead

    const text = (await res.text())
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .toLowerCase();

    if (CLOSED_SIGNALS.some((s) => text.includes(s))) return "dead";

    const looksLikePosting = POSTING_KEYWORDS.filter((k) => text.includes(k)).length >= 2;
    const company = hint?.company?.trim().toLowerCase();
    const mentionsCompany = !!company && company.length > 2 && text.includes(company);
    return looksLikePosting || mentionsCompany ? "live" : "unknown";
  } catch {
    return "unknown"; // timeout / network error — can't confirm either way
  }
}
