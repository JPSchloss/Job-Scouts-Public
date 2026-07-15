import path from "node:path";

/**
 * Repo root — resolved from the current working directory.
 * All npm scripts are expected to run from the repo root.
 */
export const ROOT = process.cwd();

/** Canonical filesystem locations. Personal data (profile/, output/, data/) is git-ignored. */
export const paths = {
  root: ROOT,
  config: path.join(ROOT, "config.json"),
  configExample: path.join(ROOT, "config.example.json"),

  // profile/ — the user's inputs (git-ignored)
  profile: path.join(ROOT, "profile"),
  resumes: path.join(ROOT, "profile", "resumes"),
  links: path.join(ROOT, "profile", "links.md"),
  background: path.join(ROOT, "profile", "background.md"),
  criteria: path.join(ROOT, "profile", "criteria.md"),
  writing: path.join(ROOT, "profile", "writing"),
  writingStyle: path.join(ROOT, "profile", "writing-style.md"),
  skills: path.join(ROOT, "profile", "skills.md"),
  clarifications: path.join(ROOT, "profile", "clarifications.md"),
  companies: path.join(ROOT, "profile", "companies.md"),
  masterProfile: path.join(ROOT, "profile", "master-profile.md"),

  // generated output & local data (git-ignored)
  output: path.join(ROOT, "output"),
  learning: path.join(ROOT, "learning"),
  articles: path.join(ROOT, "articles"),
  data: path.join(ROOT, "data"),
  db: path.join(ROOT, "data", "jobscouts.db"),

  // committed reference material
  examplesProfile: path.join(ROOT, "examples", "profile"),
  aiGiveaways: path.join(ROOT, "agents", "voice", "ai-giveaways.md"),
  professionalStyle: path.join(ROOT, "agents", "voice", "professional-style.md"),
} as const;
