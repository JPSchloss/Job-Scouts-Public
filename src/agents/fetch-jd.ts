import type { ModelBackend } from "../model/index.js";

/** Marker on the last-ditch fallback so callers can tell a real posting from a stub. */
export const JD_FETCH_FAILED_MARKER = "(The full posting could not be fetched";

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/gi, (m) =>
      ({ "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" })[
        m.toLowerCase()
      ] ?? " ",
    )
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    headers: { "user-agent": "Mozilla/5.0 (compatible; JobScouts/1.0)", accept: "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * Direct API fetch for the ATS boards we recognize (Ashby / Greenhouse / Lever). These serve the
 * full posting as JSON, so we avoid scraping a JS-rendered page that returns an empty shell. Both
 * of Elicit's roles are Ashby, which is exactly the case plain/model fetch was failing on.
 */
async function atsApiFetch(url: string): Promise<string | null> {
  try {
    const u = new URL(url);
    const host = u.hostname;
    const seg = u.pathname.split("/").filter(Boolean);

    // Ashby: jobs.ashbyhq.com/<org>/<jobId>
    if (host.includes("ashbyhq.com") && seg.length >= 2) {
      const [org, jobId] = seg;
      const d = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${org}`);
      const job = (d?.jobs ?? []).find(
        (j: any) => j?.id === jobId || (j?.jobUrl || j?.applyUrl || "").includes(jobId!),
      );
      const text = job?.descriptionPlain || (job?.descriptionHtml ? htmlToText(job.descriptionHtml) : "");
      return text && text.length > 200 ? text.trim() : null;
    }

    // Greenhouse: (boards|job-boards).greenhouse.io/<slug>/jobs/<id>
    if (host.includes("greenhouse.io")) {
      const slug = seg[0];
      const id = seg[seg.indexOf("jobs") + 1] ?? seg[seg.length - 1];
      if (slug && id) {
        const d = await getJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${id}`);
        const text = d?.content ? htmlToText(d.content) : "";
        return text && text.length > 200 ? text.trim() : null;
      }
    }

    // Lever: jobs.lever.co/<slug>/<id>
    if (host.includes("lever.co") && seg.length >= 2) {
      const [slug, id] = seg;
      const d = await getJson(`https://api.lever.co/v0/postings/${slug}/${id}`);
      const text = d?.descriptionPlain || (d?.description ? htmlToText(d.description) : "");
      return text && text.length > 200 ? text.trim() : null;
    }
  } catch {
    /* fall through to generic fetch */
  }
  return null;
}

/** The model's web-fetch sometimes returns an explanation ("the page is restricted…") instead of
 *  the posting. Detect those so we fall back cleanly rather than tailoring from an error message. */
function looksLikeFetchFailure(text: string): boolean {
  const t = text.toLowerCase();
  return (
    /appears to be (restricted|truncated|blocked)|content (is|was) (restricted|not available|truncated)|(unable|not able) to (access|retrieve|fetch|load)|requires? javascript|was able to retrieve only|i (?:cannot|can't|couldn't|was unable)|could not (access|retrieve|fetch|find)/.test(
      t,
    ) && t.length < 900
  );
}

/** Fast path: plain HTTP GET + strip tags. Works for most ATS/company pages; near-instant. */
async function plainFetch(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(12000),
      headers: { "user-agent": "Mozilla/5.0 (compatible; JobScouts/1.0)" },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&[a-z]+;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    // Only trust it if it actually looks like a posting (not a JS shell or block page).
    const looksLikeJd =
      text.length > 800 &&
      (["responsib", "requir", "qualif", "experience", "you'll", "the role"].filter((k) =>
        text.toLowerCase().includes(k),
      ).length >= 2);
    return looksLikeJd ? text.slice(0, 12000) : null;
  } catch {
    return null;
  }
}

/**
 * Retrieve the full text of a job posting from its URL. Tries a fast plain HTTP fetch first,
 * falls back to a model web-fetch for JS-rendered / blocked pages, then to the shortlist summary.
 */
export async function fetchJobDescription(
  backend: ModelBackend,
  job: { url: string | null; title: string; company: string; location: string | null },
): Promise<string> {
  if (job.url) {
    // 1) Known ATS boards: pull the full posting straight from their JSON API (most reliable).
    const ats = await atsApiFetch(job.url);
    if (ats) return ats;

    // 2) Plain HTTP GET + tag strip — works for most static company/ATS pages.
    const fast = await plainFetch(job.url);
    if (fast) return fast;

    // 3) Model web-fetch for JS-rendered pages — but reject its "page is restricted" explanations,
    //    which are not a posting and would make the tailor reply with prose instead of JSON.
    try {
      const res = await backend.run({
        agentRole: "jd-fetch",
        model: "cheap", // just retrieving posting text — fast model
        webSearch: true,
        prompt:
          "Fetch the job posting at this URL and return its FULL text — title, company, " +
          "responsibilities, requirements, compensation, location, and any named contacts " +
          "(hiring manager / recruiter). Return the posting text only, no commentary.\n\n" +
          `URL: ${job.url}`,
      });
      const text = res.text.trim();
      if (text.length > 200 && !looksLikeFetchFailure(text)) return text;
    } catch {
      /* fall through */
    }
  }

  return (
    `# ${job.title}\n**Company:** ${job.company}\n` +
    `**Location:** ${job.location ?? ""}\n\n` +
    "(The full posting could not be fetched; tailoring from the shortlist summary.)"
  );
}
