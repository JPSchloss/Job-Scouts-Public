import { readdir, stat, writeFile, unlink, mkdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { paths } from "../paths.js";
import { isExtractable } from "../intake/extract.js";

/**
 * Manage the source documents the models draw from — the résumés and writing samples that intake
 * synthesizes into the master profile and voice guide. Lets the user add/remove files over time
 * from the dashboard instead of only at setup, then rebuild the profile to fold changes in.
 */
const CATEGORIES: Record<string, { dir: string; label: string; feeds: string }> = {
  resumes: { dir: paths.resumes, label: "Résumés", feeds: "master profile (experience, skills, education)" },
  writing: { dir: paths.writing, label: "Writing samples", feeds: "writing-style / voice guide" },
};

const MAX_BYTES = 15 * 1024 * 1024;

function dirFor(category: string): string {
  const c = CATEGORIES[category];
  if (!c) throw new Error(`Unknown document category: ${category}`);
  return c.dir;
}

/** Reject path traversal / hidden files; keep just the basename. */
function safeName(name: string): string {
  const base = path.basename(String(name)).replace(/[/\\]/g, "").trim();
  if (!base || base.startsWith(".")) throw new Error("Invalid filename.");
  return base;
}

export interface DocFile {
  name: string;
  size: number;
  mtime: number;
  supported: boolean;
}

/** List the source documents in each category plus the generated-profile build status. */
export async function listDocuments(): Promise<{
  categories: { category: string; label: string; feeds: string; files: DocFile[] }[];
  masterProfile: boolean;
  writingStyle: boolean;
  builtAt: string | null;
}> {
  const categories = [];
  for (const [category, meta] of Object.entries(CATEGORIES)) {
    const files: DocFile[] = [];
    if (existsSync(meta.dir)) {
      for (const f of (await readdir(meta.dir)).filter((n) => !n.startsWith(".")).sort()) {
        const s = await stat(path.join(meta.dir, f));
        if (s.isFile()) files.push({ name: f, size: s.size, mtime: s.mtimeMs, supported: isExtractable(f) });
      }
    }
    categories.push({ category, label: meta.label, feeds: meta.feeds, files });
  }

  let builtAt: string | null = null;
  const manifest = path.join(paths.data, "profile-manifest.json");
  if (existsSync(manifest)) {
    try {
      builtAt = JSON.parse(await readFile(manifest, "utf8"))?.builtAt ?? null;
    } catch {
      /* ignore */
    }
  }
  return {
    categories,
    masterProfile: existsSync(paths.masterProfile),
    writingStyle: existsSync(paths.writingStyle),
    builtAt,
  };
}

/** Save an uploaded file (base64) into a category's directory. */
export async function saveDocument(category: string, name: string, base64: string): Promise<void> {
  const dir = dirFor(category);
  const fn = safeName(name);
  const buf = Buffer.from(base64 ?? "", "base64");
  if (buf.length === 0) throw new Error("Empty file.");
  if (buf.length > MAX_BYTES) throw new Error("File too large (max 15 MB).");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, fn), buf);
}

/** Remove a file from a category's directory. */
export async function deleteDocument(category: string, name: string): Promise<void> {
  const p = path.join(dirFor(category), safeName(name));
  if (existsSync(p)) await unlink(p);
}
