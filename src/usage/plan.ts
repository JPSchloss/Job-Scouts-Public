import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const pexec = promisify(execFile);

interface OAuth {
  accessToken?: string;
  subscriptionType?: string;
  rateLimitTier?: string;
}

/**
 * Read the Claude Code OAuth credential the same way Claude Code does: macOS keychain first,
 * then the ~/.claude/.credentials.json fallback used on other platforms. Returns null if neither
 * is present (e.g. API-key-only setups) so callers can degrade gracefully.
 */
async function readOAuth(): Promise<OAuth | null> {
  try {
    const { stdout } = await pexec("security", [
      "find-generic-password",
      "-s",
      "Claude Code-credentials",
      "-w",
    ]);
    const o = JSON.parse(stdout)?.claudeAiOauth;
    if (o?.accessToken) return o;
  } catch {
    /* not on macOS, or no keychain entry — fall through */
  }
  try {
    const f = path.join(os.homedir(), ".claude", ".credentials.json");
    if (existsSync(f)) {
      const o = JSON.parse(await readFile(f, "utf8"))?.claudeAiOauth;
      if (o?.accessToken) return o;
    }
  } catch {
    /* unreadable — give up */
  }
  return null;
}

export interface UsageWindow {
  utilization: number; // 0..1
  reset: number; // unix epoch seconds
}

export interface PlanUsage {
  available: boolean;
  plan?: string;
  session?: UsageWindow; // rolling 5-hour window
  weekly?: UsageWindow; // rolling 7-day window (all models)
}

/**
 * Fetch the account's real Claude subscription usage — the same numbers Claude Code's `/usage`
 * shows. The unified rate-limit utilisation is returned on the headers of any authenticated
 * request, so we make one minimal (1-token) call and read them off. Reflects the account, not
 * this app: it counts all Claude usage against your plan windows.
 */
export async function getPlanUsage(): Promise<PlanUsage> {
  const oauth = await readOAuth();
  if (!oauth?.accessToken) return { available: false };

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        authorization: `Bearer ${oauth.accessToken}`,
        "anthropic-version": "2023-06-01",
        "anthropic-beta": "oauth-2025-04-20",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 1,
        messages: [{ role: "user", content: "." }],
      }),
    });
    // Drain the body so the socket is released promptly.
    await res.text().catch(() => {});

    const num = (k: string): number | null => {
      const v = res.headers.get(k);
      return v == null || v === "" ? null : Number(v);
    };
    const sUtil = num("anthropic-ratelimit-unified-5h-utilization");
    const wUtil = num("anthropic-ratelimit-unified-7d-utilization");
    if (sUtil == null && wUtil == null) return { available: false };

    return {
      available: true,
      plan: prettyPlan(oauth.subscriptionType),
      session:
        sUtil == null
          ? undefined
          : { utilization: sUtil, reset: num("anthropic-ratelimit-unified-5h-reset") ?? 0 },
      weekly:
        wUtil == null
          ? undefined
          : { utilization: wUtil, reset: num("anthropic-ratelimit-unified-7d-reset") ?? 0 },
    };
  } catch {
    return { available: false };
  }
}

function prettyPlan(sub?: string): string | undefined {
  if (!sub) return undefined;
  const s = sub.toLowerCase();
  if (s === "max") return "Max plan";
  if (s === "pro") return "Pro plan";
  return sub.charAt(0).toUpperCase() + sub.slice(1) + " plan";
}
