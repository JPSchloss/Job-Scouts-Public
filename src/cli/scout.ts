import { runScout } from "../orchestrator/scout-run.js";

/** `npm run scout` — Phase A: find close-match jobs, score them, and print the shortlist. */

await runScout();
console.log("\nScout run complete ✔");
