# Contributing to Job-Scouts

Thanks for your interest! Job-Scouts is a local-first, human-in-the-loop job-search assistant, and
contributions that keep it honest, private, and useful are very welcome.

## Ground rules

- **Never an auto-applier.** Features that submit applications, message people, or act without an
  explicit human click are out of scope by design.
- **No invention.** Anything that writes on the user's behalf (résumé, cover letter, answers) must
  be grounded in their real profile. Don't add prompts or logic that fabricate experience, tenure,
  metrics, or skills.
- **Local & private.** User data stays on their machine. Don't add telemetry, remote logging, or
  anything that sends `profile/`, `output/`, or `data/` off-device.
- **Compliant sourcing only.** Use official/public APIs. Don't add scrapers for sites that prohibit
  scraping (e.g. LinkedIn, Indeed).

## Getting set up

See **[docs/SETUP.md](docs/SETUP.md)**. In short: `npm install`, `npm run setup`, add a résumé,
`npm run intake`, `npm run dev`.

## Development

- **TypeScript, ESM** (NodeNext) — imports use `.js` extensions; run with `tsx`.
- Before opening a PR: `npm run typecheck` must pass.
- The dashboard client (`dashboard/index.html`) is intentionally **dependency-free** vanilla JS +
  CSS. Please keep it that way — no build step, no frameworks.
- Match the surrounding style: small, focused modules; comments explain *why*, not *what*.
- Keep model calls purposeful — this runs on people's own subscriptions/keys. Prefer the cheapest
  model that does the job (`cheap`/`mid`), and make expensive actions on-demand.

## Pull requests

- One logical change per PR; describe the problem and the approach.
- Include a note on how you tested it.
- If you touch the tailoring/writing prompts, include a before/after sample in the PR.

## Reporting bugs / ideas

Open an issue using the templates. For bugs, include your OS, Node version, auth mode, and the
exact error output.
