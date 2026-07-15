# Setup & Troubleshooting

A more detailed walk-through than the README quickstart, plus fixes for the common snags.

## Prerequisites

- **Node 20+** (22 recommended). Check with `node --version`.
- **git**.
- **Auth**, one of:
  - **Claude Code CLI** (default, recommended) — runs on your Claude Pro/Max subscription with no
    per-token bill. Install Claude Code, then run `claude login`.
  - **Anthropic API key** — pay-as-you-go.
- A **C/C++ toolchain** is needed to build `better-sqlite3` (usually already present):
  macOS → Xcode Command Line Tools (`xcode-select --install`); Debian/Ubuntu →
  `sudo apt-get install build-essential python3`; Windows → the "Desktop development with C++"
  workload.

## Install

```bash
git clone https://github.com/JPSchloss/Job-Scouts-Public.git && cd Job-Scouts-Public
npm install
npm run setup
```

`npm run setup` is idempotent and does five things:
1. creates `config.json` from `config.example.json` (and `.env` if you're in api-key mode),
2. creates the runtime folders (`profile/`, `output/`, `data/`),
3. seeds editable example profile files,
4. installs the headless **Chromium** the PDF renderer needs (one-time, ~120 MB),
5. sanity-checks your auth and prints next steps.

## Auth

Set `auth.mode` in `config.json`.

**`claude-cli` (default):**
```bash
# install Claude Code (https://claude.com/claude-code), then:
claude login
```
This uses your subscription. `npm run setup` warns if the `claude` binary isn't on your PATH.

**`api-key`:**
```bash
# in config.json: "auth": { "mode": "api-key", ... }
cp .env.example .env
# then edit .env and set ANTHROPIC_API_KEY=sk-ant-...
```

## Add your inputs

You can do this from the dashboard's **Documents** tab, or on disk:
- Drop your **résumés** (PDF/DOCX) into `profile/resumes/` — the most recent one is treated as
  authoritative for current facts.
- Add **writing samples** (PDF/DOCX/MD) to `profile/writing/` to shape your voice.
- Edit `profile/criteria.md` (what you're looking for) and `profile/companies.md` (target ATS
  boards, one per line as a board URL or `ats:slug`).

Then build your profile:
```bash
npm run intake
```
This synthesizes `profile/master-profile.md` + `profile/writing-style.md`. Re-run it (or click
**Rebuild** in the Documents tab) whenever you change your inputs.

## Run

```bash
npm run dev     # dashboard at http://localhost:4590
```
Click **Run scout**, review the shortlist, and **Tailor** the jobs worth pursuing.

---

## Troubleshooting

**`claude: command not found`** — you're in `claude-cli` mode but Claude Code isn't installed or on
your PATH. Install it and run `claude login`, or switch to `api-key` mode.

**PDF rendering fails / Playwright or Chromium errors** — run `npx playwright install chromium`.
On Linux you may also need the system libraries: `npx playwright install-deps chromium`.

**`better-sqlite3` fails to build during `npm install`** — you're missing a C/C++ toolchain (see
Prerequisites) or you're on an unsupported Node version. Install the toolchain, then
`npm rebuild better-sqlite3` (or delete `node_modules` and `npm install` again).

**`No master-profile.md — run npm run intake first`** — add at least one résumé to
`profile/resumes/` and run `npm run intake`.

**`No résumés found in profile/resumes/`** — intake needs a PDF/DOCX résumé there. The seeded
example is a placeholder; replace it with your own.

**Port 4590 already in use** — start the dashboard on another port: `PORT=4599 npm run dev`.

**A job posting won't fetch (thin or empty JD)** — some sites are JS-only. Ashby, Greenhouse, and
Lever are fetched via their APIs and work well; for anything else, open the posting, copy the
description, and use **+ Add a job** to paste it.

**Plan-usage panel says "unavailable"** — that data comes from the Claude Code CLI; it only shows in
`claude-cli` mode when you're signed in.
