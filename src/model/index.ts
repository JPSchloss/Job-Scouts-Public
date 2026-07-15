import type { Config } from "../config.js";
import { ApiKeyBackend } from "./api-key.js";
import { ClaudeCliBackend } from "./claude-cli.js";
import type { ModelBackend } from "./backend.js";

export * from "./backend.js";
export { traced } from "./traced.js";

/** Build the model backend selected in config.auth.mode. */
export function makeBackend(config: Config): ModelBackend {
  if (config.auth.mode === "claude-cli") {
    return new ClaudeCliBackend(config.models);
  }

  // api-key
  const key = process.env[config.auth.apiKeyEnvVar];
  if (!key) {
    throw new Error(
      `config.auth.mode is "api-key" but ${config.auth.apiKeyEnvVar} is not set.\n` +
        `Set it, or switch to the subscription backend: config.auth.mode = "claude-cli".`,
    );
  }
  return new ApiKeyBackend(key, config.models);
}
