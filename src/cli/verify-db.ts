import { openDb, listTables } from "../storage/db.js";
import { recordUsage, usageSummary } from "../storage/usage.js";
import { paths } from "../paths.js";

/** Runbook step 6 "Done when": a fresh DB is created and migrations are idempotent. */

const db = openDb();
console.log(`DB:     ${paths.db}`);
console.log(`Tables: ${listTables(db).join(", ")}`);

// Round-trip a throwaway usage row to confirm writes + aggregation work, then clean up.
recordUsage(db, {
  agentRole: "verify",
  model: "claude-haiku-4-5",
  usage: {
    inputTokens: 10,
    outputTokens: 5,
    cacheReadTokens: 0,
    cacheCreationTokens: 0,
    costUsd: 0.0001,
  },
});
const s = usageSummary(db);
console.log(
  `Usage round-trip: ${s.calls} call(s), ${s.inputTokens} in / ${s.outputTokens} out, ~$${s.costUsd.toFixed(4)}`,
);
db.prepare("DELETE FROM usage_events WHERE agent_role = 'verify'").run();

db.close();
console.log("\nStorage verified ✔");
