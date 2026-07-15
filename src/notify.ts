import { spawn } from "node:child_process";

/** Best-effort desktop notification (macOS today; no-op elsewhere). Never throws. */
export function notify(title: string, message: string): void {
  try {
    if (process.platform === "darwin") {
      const script = `display notification ${JSON.stringify(message)} with title ${JSON.stringify(title)}`;
      const child = spawn("osascript", ["-e", script], { stdio: "ignore" });
      child.on("error", () => {});
    }
    // Linux/Windows notifiers can be added here later (notify-send, etc.).
  } catch {
    /* notifications are non-critical */
  }
}
