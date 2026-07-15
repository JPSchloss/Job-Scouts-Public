import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { paths } from "./paths.js";

/**
 * The full profile the agents tailor from: master-profile.md plus an optional user-maintained
 * skills.md of true skills/tools the résumés under-represent. Everything here is treated as
 * fact the tailor may truthfully use.
 */
export async function loadProfile(): Promise<string> {
  if (!existsSync(paths.masterProfile)) {
    throw new Error("No master-profile.md — run `npm run intake` first.");
  }
  let profile = await readFile(paths.masterProfile, "utf8");
  if (existsSync(paths.skills)) {
    const s = (await readFile(paths.skills, "utf8")).trim();
    if (s) {
      profile +=
        "\n\n## ADDITIONAL SKILLS & TOOLS (true, provided by the candidate — safe to use where relevant)\n" +
        s;
    }
  }
  if (existsSync(paths.clarifications)) {
    const c = (await readFile(paths.clarifications, "utf8")).trim();
    if (c) {
      profile +=
        "\n\n## CANDIDATE CLARIFICATIONS & CORRECTIONS (authoritative — the candidate provided these to fill gaps or fix mistakes; prefer them over any conflicting inference)\n" +
        c;
    }
  }
  return profile;
}
