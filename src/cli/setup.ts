import {
  cpSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { paths } from "../paths.js";

/**
 * Idempotent first-run setup:
 *   1. create config.json (+ .env for api-key mode) from the examples
 *   2. create the runtime folders (profile/, output/, data/)
 *   3. seed editable example profile files where nothing exists yet
 *   4. install the headless Chromium the PDF renderer needs (one-time)
 *   5. sanity-check auth (Claude Code CLI or API key) and print next steps
 * Safe to re-run.
 */

const rel = (p: string): string =>
  p.startsWith(paths.root) ? p.slice(paths.root.length + 1) : p;
const WIN = process.platform === "win32";

function ensureDir(p: string): void {
  if (!existsSync(p)) {
    mkdirSync(p, { recursive: true });
    console.log(`  + ${rel(p)}/`);
  }
}

function copyIfMissing(src: string, dest: string): void {
  if (existsSync(src) && !existsSync(dest)) {
    copyFileSync(src, dest);
    console.log(`  + ${rel(dest)}`);
  }
}

console.log("Job-Scouts setup\n");

// 1. config.json
copyIfMissing(paths.configExample, paths.config);

// 2. runtime folders (git-ignored)
[paths.profile, paths.resumes, paths.writing, paths.output, paths.data].forEach(ensureDir);

// 3. seed editable example INPUT files where nothing exists yet.
//    (master-profile.md and writing-style.md are derived by `npm run intake`, not seeded.)
const ex = paths.examplesProfile;
copyIfMissing(path.join(ex, "links.md"), paths.links);
copyIfMissing(path.join(ex, "background.md"), paths.background);
copyIfMissing(path.join(ex, "criteria.md"), paths.criteria);
copyIfMissing(path.join(ex, "skills.md"), paths.skills);

const exWriting = path.join(ex, "writing");
if (existsSync(exWriting) && readdirSync(paths.writing).length === 0) {
  cpSync(exWriting, paths.writing, { recursive: true });
  console.log(`  + ${rel(paths.writing)}/ (seeded example writing sample)`);
}

// Read the auth mode to tailor the rest of setup.
let authMode = "claude-cli";
try {
  authMode = JSON.parse(readFileSync(paths.config, "utf8"))?.auth?.mode ?? "claude-cli";
} catch {
  /* keep default */
}

// 3b. .env for api-key users.
if (authMode === "api-key") {
  copyIfMissing(path.join(paths.root, ".env.example"), path.join(paths.root, ".env"));
}

// 4. Playwright Chromium — the PDF renderer needs it (résumés/cover letters are real PDFs).
console.log("\nInstalling headless Chromium for PDF rendering (one-time, ~120 MB)…");
const pw = spawnSync("npx", ["playwright", "install", "chromium"], { stdio: "inherit", shell: WIN });
if (pw.status !== 0) {
  console.log("  ⚠ Chromium install didn't complete — run `npx playwright install chromium` yourself.");
}

// 5. Auth sanity-check.
console.log("\nChecking auth…");
if (authMode === "claude-cli") {
  const found = spawnSync("claude", ["--version"], { stdio: "ignore", shell: WIN }).status === 0;
  console.log(
    found
      ? "  ✓ Claude Code CLI found. Make sure you've run `claude login`."
      : "  ⚠ `claude` CLI not found. Install Claude Code and run `claude login`, or switch\n" +
          '    config.auth.mode to "api-key" and set ANTHROPIC_API_KEY in .env.',
  );
} else {
  const envFile = path.join(paths.root, ".env");
  const hasKey =
    !!process.env.ANTHROPIC_API_KEY ||
    (existsSync(envFile) && /ANTHROPIC_API_KEY=\s*\S+/.test(readFileSync(envFile, "utf8")));
  console.log(
    hasKey
      ? "  ✓ ANTHROPIC_API_KEY is set."
      : "  ⚠ Set ANTHROPIC_API_KEY in .env (you're in api-key mode).",
  );
}

console.log("\nNext steps:");
console.log("  1. Drop your résumés (PDF/DOCX) into profile/resumes/, add writing samples to");
console.log("     profile/writing/, and edit profile/criteria.md + profile/companies.md.");
console.log("     (You can also manage these later from the dashboard's Documents tab.)");
console.log("  2. Build your profile:  npm run intake");
console.log("  3. Open the dashboard:  npm run dev");
console.log("\nSetup complete.");
