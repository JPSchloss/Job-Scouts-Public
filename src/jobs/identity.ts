import { createHash } from "node:crypto";
import path from "node:path";
import { paths } from "../paths.js";

/** Stable job id from the canonical posting URL, falling back to company+role+location. */
export function jobId(input: { url?: string; company: string; role: string; location?: string }): string {
  const basis = input.url?.trim()
    ? input.url.trim().toLowerCase().replace(/[?#].*$/, "") // drop query/fragment
    : `${input.company}|${input.role}|${input.location ?? ""}`.toLowerCase();
  return "job_" + createHash("sha256").update(basis).digest("hex").slice(0, 16);
}

/** Make a string safe as a single path segment (keeps spaces; strips filesystem-forbidden chars). */
export function slugify(s: string): string {
  return (
    s
      .trim()
      .replace(/[/\\:*?"<>|]+/g, "-") // forbidden on common filesystems
      .replace(/\s+/g, " ")
      .replace(/^\.+/, "") // no leading dots
      .slice(0, 80)
      .trim() || "untitled"
  );
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** output/<Company>/<Role — YYYY-MM-DD>/ — one folder per application. */
export function packetDir(
  company: string,
  role: string,
  date: string = todayIso(),
): string {
  return path.join(
    paths.output,
    slugify(company),
    `${slugify(role)} — ${date}`,
  );
}
