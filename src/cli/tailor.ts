import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { paths } from "../paths.js";
import { loadConfig } from "../config.js";
import { loadProfile } from "../profile.js";
import { makeBackend, traced } from "../model/index.js";
import { openDb } from "../storage/db.js";
import { assemblePacket } from "../orchestrator/phase-b.js";

/**
 * `npm run tailor [-- <path-to-jd>]` — tailor + assemble a full packet (résumé, cover letter,
 * recruiter email, ATS review) into output/<Company>/<Role — date>/. Defaults to the sample JD.
 */

const jdArg = process.argv.slice(2).find((a) => !a.startsWith("-"));
const jdPath = jdArg ?? path.join(paths.root, "examples", "sample-job-description.md");

if (!existsSync(jdPath)) throw new Error(`Job description not found: ${jdPath}`);

const jobDescription = await readFile(jdPath, "utf8");
const masterProfile = await loadProfile();

const config = loadConfig();
const db = openDb();
const backend = traced(makeBackend(config), db, { defaultRole: "tailor" });

console.log(`Tailoring to: ${path.basename(jdPath)}…`);
const r = await assemblePacket(backend, db, config, {
  masterProfile,
  jobDescription,
  onProgress: (s) => console.log(`  … ${s}`),
});
db.close();

console.log(`\nPacket: ${r.relDir}/`);
console.log("  resume.pdf · cover-letter.pdf · recruiter-email.md · highlights.md · job-description.md · ats-report.md");
console.log(
  `\nTailored “${r.role}” @ ${r.company} — ATS ${r.atsScore}/100${r.flaggedLowFit ? " ⚠️ low fit" : ""}${r.revisePasses ? ` (${r.revisePasses} revise pass${r.revisePasses > 1 ? "es" : ""})` : ""} ✔`,
);
