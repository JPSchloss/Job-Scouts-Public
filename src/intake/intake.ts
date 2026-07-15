import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { paths } from "../paths.js";
import { loadConfig } from "../config.js";
import { makeBackend, traced } from "../model/index.js";
import { openDb } from "../storage/db.js";
import { extractDoc, isExtractable } from "./extract.js";

const MAX_WRITING_CHARS = 8000; // per sample — bound the prompt size
const FORCE_HINT = "use `npm run intake -- --force` to rebuild";

const MASTER_PROFILE_SYSTEM = `You are building a single, CURRENT, consolidated professional profile (a "master profile") for a job seeker, from several résumés of different vintages plus optional personal-website text.

RECENCY IS CRITICAL. The résumés span multiple years and older ones are stale (3-4+ years out of date).
- Determine each résumé's recency from DATES IN ITS CONTENT (most recent employment dates, "present" roles, any date on the document) — NOT from the filename. Filenames are unreliable (a file named "Newest" may be old).
- The MOST RECENT résumé is authoritative for all CURRENT facts: current job title, current employer, current dates, professional summary/headline, contact info, and the current skill set.
- Older résumés may ONLY be used to recover earlier roles or accomplishments that were dropped from the newest one. They must NEVER override a current fact. If titles, dates, or summaries conflict, trust the most recent.

Produce a clean Markdown master profile with these sections (include a section only if there's real content): Summary, Experience (reverse-chronological — most recent first — each role with employer, dates, and concrete accomplishments/metrics), Skills, Education, and any other section consistently present (e.g. Projects, Publications, Speaking).

Rules: Do NOT invent anything. Preserve specific metrics and achievements verbatim where possible. De-duplicate roles that appear across résumés into a single best entry. Output ONLY the Markdown profile — no preamble, no commentary.`;

const WRITING_STYLE_SYSTEM = `You are analyzing writing samples by one author to produce a WRITING STYLE GUIDE (a "voice profile") that another AI will use to write in this person's voice for cover letters, recruiter emails, and articles.

Study the samples and capture what is DISTINCTIVE and EVIDENCE-BASED (not generic writing advice). Produce Markdown with these sections:
- **Voice** — overall tone and personality (e.g. direct, warm, dry, plainspoken).
- **Rhythm & sentence patterns** — sentence length tendencies, variation, how they build paragraphs.
- **Vocabulary** — words/phrasings they favor; register (plain vs. formal); any signature moves.
- **Structure** — how they open and close; how they make a point (example-first? claim-first?).
- **Do** — concrete things to emulate.
- **Don't** — things this author never does (helps avoid drifting off-voice).

Be specific and cite tendencies you actually observed. Output ONLY the Markdown guide — no preamble.`;

interface ManifestInput {
  path: string;
  hash: string;
}

async function listFiles(dir: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  return (await readdir(dir))
    .filter((f) => !f.startsWith("."))
    .map((f) => path.join(dir, f));
}

function extractUrls(md: string): string[] {
  return md.match(/https?:\/\/[^\s)>\]]+/g) ?? [];
}

/** First non-LinkedIn/GitHub, non-placeholder URL in links.md — treated as the personal site. */
function pickWebsite(urls: string[]): string | null {
  const placeholders = ["your-site.example", "your-handle", "example.com"];
  for (const u of urls) {
    const low = u.toLowerCase();
    if (low.includes("linkedin.com") || low.includes("github.com")) continue;
    if (placeholders.some((p) => low.includes(p))) continue;
    return u;
  }
  return null;
}

async function fetchWebsiteText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const html = await res.text();
    return html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 6000);
  } catch {
    return null;
  }
}

async function writeManifest(files: string[]): Promise<void> {
  const inputs: ManifestInput[] = [];
  for (const f of files) {
    if (!existsSync(f)) continue;
    const buf = await readFile(f);
    inputs.push({
      path: path.relative(paths.root, f),
      hash: createHash("sha256").update(buf).digest("hex").slice(0, 16),
    });
  }
  await mkdir(paths.data, { recursive: true });
  await writeFile(
    path.join(paths.data, "profile-manifest.json"),
    JSON.stringify({ builtAt: new Date().toISOString(), inputs }, null, 2),
  );
}

/**
 * Build master-profile.md (+ writing-style.md draft) from profile inputs. Runs once / on demand.
 * Existing files are kept (not overwritten) unless `force` is set — no backups, no silent loss.
 */
export async function runIntake(opts: { force?: boolean } = {}): Promise<void> {
  const force = opts.force ?? false;
  const config = loadConfig();
  const db = openDb();
  const backend = traced(makeBackend(config), db, { defaultRole: "intake" });

  const resumeFiles = (await listFiles(paths.resumes)).filter(isExtractable);
  const writingFiles = (await listFiles(paths.writing))
    .filter(isExtractable)
    .filter((f) => path.basename(f) !== "sample-post.md"); // skip the seeded placeholder

  // 1. Résumés → recency-weighted master profile.
  if (force || !existsSync(paths.masterProfile)) {
    if (resumeFiles.length === 0) {
      throw new Error(
        `No résumés found in ${paths.resumes}. Drop PDF/DOCX résumés there and re-run.`,
      );
    }
    const resumes = [];
    for (const f of resumeFiles) resumes.push(await extractDoc(f));

    let websiteUrl: string | null = null;
    let websiteText: string | null = null;
    if (existsSync(paths.links)) {
      websiteUrl = pickWebsite(extractUrls(await readFile(paths.links, "utf8")));
      if (websiteUrl) websiteText = await fetchWebsiteText(websiteUrl);
    }

    const resumeBlock = resumes
      .map((r) => `### RÉSUMÉ FILE: ${r.file}\n${r.text}`)
      .join("\n\n---\n\n");
    const siteBlock = websiteText
      ? `\n\n---\n\n### PERSONAL WEBSITE (${websiteUrl})\n${websiteText}`
      : "";

    console.log(
      `Synthesizing master profile from ${resumes.length} résumé(s)${websiteText ? " + website" : websiteUrl ? " (website unreachable)" : ""}…`,
    );
    const mp = await backend.run({
      agentRole: "intake:master-profile",
      system: MASTER_PROFILE_SYSTEM,
      prompt: `${resumeBlock}${siteBlock}`,
    });
    await writeFile(paths.masterProfile, mp.text.trim() + "\n", "utf8");
    console.log(`  wrote master-profile.md (${mp.text.length} chars)`);
  } else {
    console.log(`master-profile.md exists — keeping it (${FORCE_HINT}).`);
  }

  // 2. Writing samples → voice profile draft.
  if (force || !existsSync(paths.writingStyle)) {
    if (writingFiles.length > 0) {
      const samples = [];
      for (const f of writingFiles) {
        const d = await extractDoc(f);
        samples.push(`### SAMPLE: ${d.file}\n${d.text.slice(0, MAX_WRITING_CHARS)}`);
      }
      console.log(`Drafting writing-style guide from ${samples.length} sample(s)…`);
      const ws = await backend.run({
        agentRole: "intake:writing-style",
        system: WRITING_STYLE_SYSTEM,
        prompt: samples.join("\n\n---\n\n"),
      });
      await writeFile(paths.writingStyle, ws.text.trim() + "\n", "utf8");
      console.log(`  wrote writing-style.md (${ws.text.length} chars)`);
    } else {
      console.log("No writing samples found; skipping writing-style draft.");
    }
  } else {
    console.log(`writing-style.md exists — keeping your version (${FORCE_HINT}).`);
  }

  // 3. Manifest (for future "inputs changed → offer refresh" detection).
  await writeManifest([...resumeFiles, ...writingFiles, paths.links]);
  db.close();
}
