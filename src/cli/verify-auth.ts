import { loadConfig } from "../config.js";
import { makeBackend } from "../model/index.js";

/**
 * Proves the configured model backend works — runbook step 5 ("Done when" check).
 * For the claude-cli backend this is also the unattended-auth proof: it's a headless,
 * non-interactive call through your logged-in `claude` CLI (your subscription).
 */

const config = loadConfig();
const backend = makeBackend(config);

console.log(
  `Backend: ${backend.kind}  |  models: primary=${config.models.primary}, cheap=${config.models.cheap}\n`,
);
console.log("Sending a hello through the configured backend (cheap model)…\n");

const started = Date.now();
const res = await backend.run({
  prompt: "Reply with exactly these three words and nothing else: Job Scouts online",
  model: "cheap",
});
const secs = ((Date.now() - started) / 1000).toFixed(1);

console.log(`Response: ${JSON.stringify(res.text)}`);
console.log(`Model:    ${res.model}`);
console.log(
  `Usage:    in=${res.usage.inputTokens} out=${res.usage.outputTokens} ` +
    `cacheR=${res.usage.cacheReadTokens} cacheW=${res.usage.cacheCreationTokens}` +
    (res.usage.costUsd != null ? `  (~$${res.usage.costUsd.toFixed(4)})` : ""),
);
console.log(`\nAuth verified via ${backend.kind} in ${secs}s ✔`);
