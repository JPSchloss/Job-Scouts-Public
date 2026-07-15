import { spawn } from "node:child_process";
import {
  type ModelBackend,
  type ModelMap,
  type ModelRequest,
  type ModelResult,
  resolveModel,
} from "./backend.js";

/** Shape of the JSON that `claude -p --output-format json` prints (fields we use). */
interface ClaudeCliJson {
  type: string;
  subtype?: string;
  is_error?: boolean;
  result?: string;
  total_cost_usd?: number;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    cache_read_input_tokens?: number;
    cache_creation_input_tokens?: number;
  };
}

/**
 * Subscription backend: shells out to the locally logged-in Claude Code CLI (`claude -p`).
 * Runs on whatever the user authenticated `claude` with — their Pro/Max plan — at no
 * per-token cost. Requires the `claude` CLI on PATH and a completed `claude login`.
 */
export class ClaudeCliBackend implements ModelBackend {
  readonly kind = "claude-cli" as const;

  constructor(
    private readonly models: ModelMap,
    private readonly binary = "claude",
  ) {}

  async run(req: ModelRequest): Promise<ModelResult> {
    const model = resolveModel(this.models, req.model);
    const args = ["-p", "--output-format", "json", "--model", model];
    if (req.system) args.push("--append-system-prompt", req.system);
    if (req.webSearch) args.push("--allowedTools", "WebSearch,WebFetch");

    const stdout = await this.spawnClaude(args, req.prompt);

    let parsed: ClaudeCliJson;
    try {
      parsed = JSON.parse(stdout.trim()) as ClaudeCliJson;
    } catch {
      throw new Error(
        `Could not parse claude CLI output as JSON:\n${stdout.slice(0, 500)}`,
      );
    }

    if (parsed.is_error || parsed.subtype !== "success") {
      throw new Error(
        `claude CLI returned an error (${parsed.subtype ?? "unknown"}): ${parsed.result ?? ""}`,
      );
    }

    const u = parsed.usage ?? {};
    return {
      text: parsed.result ?? "",
      model,
      usage: {
        inputTokens: u.input_tokens ?? 0,
        outputTokens: u.output_tokens ?? 0,
        cacheReadTokens: u.cache_read_input_tokens ?? 0,
        cacheCreationTokens: u.cache_creation_input_tokens ?? 0,
        // On a subscription this is notional (list-price) $, not a bill.
        costUsd: typeof parsed.total_cost_usd === "number" ? parsed.total_cost_usd : null,
      },
      raw: parsed,
    };
  }

  private spawnClaude(args: string[], input: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.binary, args, {
        stdio: ["pipe", "pipe", "pipe"],
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (d) => (stdout += d.toString()));
      child.stderr.on("data", (d) => (stderr += d.toString()));
      child.on("error", (err) =>
        reject(
          new Error(
            `Failed to run the '${this.binary}' CLI (${err.message}). ` +
              "Is Claude Code installed and on PATH, and have you run `claude login`?",
          ),
        ),
      );
      child.on("close", (code) => {
        if (code === 0) resolve(stdout);
        else
          reject(
            new Error(`claude CLI exited with code ${code}: ${stderr || stdout}`),
          );
      });
      child.stdin.write(input);
      child.stdin.end();
    });
  }
}
