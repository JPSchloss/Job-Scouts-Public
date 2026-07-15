import { runIntake } from "../intake/intake.js";

/**
 * `npm run intake` — build master-profile.md (+ writing-style.md draft) from profile inputs.
 * Existing files are kept; pass `--force` to rebuild them (`npm run intake -- --force`).
 */

const force = process.argv.includes("--force");
await runIntake({ force });
console.log("\nProfile intake complete ✔");
