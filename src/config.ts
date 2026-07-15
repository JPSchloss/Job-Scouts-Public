import { existsSync, readFileSync } from "node:fs";
import { paths } from "./paths.js";

/** "claude-cli" drives your logged-in Claude Code CLI (subscription); "api-key" uses the Anthropic SDK. */
export type AuthMode = "claude-cli" | "api-key";
export type JobStatus =
  | "saved"
  | "selected"
  | "applied"
  | "interviewing"
  | "closed";

export interface Config {
  auth: { mode: AuthMode; apiKeyEnvVar: string };
  models: { primary: string; cheap: string; mid?: string };
  search: {
    sources: string[];
    titleKeywords: string[];
    maxCandidates: number;
    shortlistSize: number;
    minMatchScore: number;
  };
  ats: { gateThreshold: number; maxRevisePasses: number; reviseBand: number };
  // Cover-letter signature. Blank fields fall back to the tailored résumé's name/headline.
  letter: { closing: string; name: string; title: string };
  retention: {
    archiveClosed: boolean;
    pruneStaleScoutDays: number;
    protectFloorStatus: JobStatus;
  };
  tracking: { csv: boolean };
}

function isObj(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** Deep-merge `over` onto `base` (user config wins; arrays are replaced, not merged). */
function deepMerge(base: unknown, over: unknown): unknown {
  if (!isObj(base) || !isObj(over)) return over ?? base;
  const out: Record<string, unknown> = { ...base };
  for (const k of Object.keys(over)) {
    out[k] = isObj(base[k]) && isObj(over[k]) ? deepMerge(base[k], over[k]) : over[k];
  }
  return out;
}

/** Load config.json, filling any missing fields from config.example.json, then validate. */
export function loadConfig(): Config {
  if (!existsSync(paths.config)) {
    throw new Error(
      `No config.json found at ${paths.config}.\n` +
        "Run `npm run setup` — it copies config.example.json and walks you through setup.",
    );
  }

  let user: unknown;
  try {
    user = JSON.parse(readFileSync(paths.config, "utf8"));
  } catch (err) {
    throw new Error(`config.json is not valid JSON: ${(err as Error).message}`);
  }

  let defaults: unknown = {};
  if (existsSync(paths.configExample)) {
    try {
      defaults = JSON.parse(readFileSync(paths.configExample, "utf8"));
    } catch {
      /* if the example is unreadable, just use the user config as-is */
    }
  }

  return validate(deepMerge(defaults, user));
}

/** Light-touch validation for now; deepen as features land. */
function validate(input: unknown): Config {
  if (typeof input !== "object" || input === null) {
    throw new Error("config.json must be a JSON object");
  }
  const c = input as Config;

  if (c.auth?.mode !== "claude-cli" && c.auth?.mode !== "api-key") {
    throw new Error('config.auth.mode must be "claude-cli" or "api-key"');
  }
  if (!c.models?.primary) {
    throw new Error("config.models.primary is required");
  }

  return c;
}
