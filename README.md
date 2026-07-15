# Job-Scouts

An open-source, multi-agent job-search assistant. It **finds** close-match jobs, **tailors** your
résumé and cover letter to the ones you choose, and stages everything in a local dashboard you
review before sending.

**Not** an auto-applier — it prepares polished, honest materials so *you* review and send.

![Overview dashboard](docs/media/overview.png)

> The screenshots below use a placeholder profile ("Alex Morgan") against real, public job
> postings — nothing personal.

## What it does

- **Scout** — pulls postings in parallel from company **ATS boards** (Greenhouse / Lever / Ashby,
  from your target-company list in `profile/companies.md`) and a **web-search** pass, then
  **verifies each link is live** (drops dead "ghost" postings), dedupes to the canonical apply URL,
  and scores each **0–100** against your profile for a ranked shortlist. *Indeed and LinkedIn have
  no open job-search API and prohibit scraping — their coverage is reachable compliantly via web
  search, not directly.*
- **Review & select** — a local dashboard with an **Overview** and **Today → Tailored → Applied**
  views: score, seniority read, and rationale per job, a prominent **Open posting & apply** link,
  and one-click status changes. You stage the ones worth pursuing.

  ![Ranked shortlist](docs/media/shortlist.png)

- **Tailor (per job)** — fetches the live posting and builds a packet:
  - a tailored, **ATS-safe résumé PDF** — recency-correct, no invention, one consistent past tense,
    reverse-chronological, and auto-fit to two clean pages,
  - an **independent ATS review** — a *second* score with a **gate + revise loop** that re-tailors
    until it clears the bar (and flags when *not* to apply),
  - a **highlights** sheet (role facts + what to emphasize + what to review),
  - a **cover letter**, generated **on demand** from the packet (not on every tailor, to keep token
    usage down), in your own voice.

  *An independent ATS review — a second opinion that's honest about fit:*
  ![Independent ATS review](docs/media/ats-review.png)

- **Edit anything by hand** — fix a bullet, a fact, or a sentence in the résumé or cover letter and
  **re-render the PDF with no model call**. You're always in control of the final document.

  ![Structured résumé editor](docs/media/resume-editor.png)
- **Documents** — manage the source files the models read about you (résumés, writing samples) from
  the dashboard, then **rebuild** your profile to fold changes in. No re-setup needed.
- **Add external jobs** — found a role on LinkedIn or via a referral? Paste its description and it
  joins the board, ready to tailor like any other.
- **Clarify** — the system asks about gaps or ambiguities in your profile, or you correct anything
  it got wrong; your answers become authoritative and feed every agent.
- **Track** — everything in local SQLite, exported to `output/tracker.csv`; your **live Claude plan
  usage** (session + weekly, with resets) shown in the dashboard.

Everything runs **on demand** — you press a button (Run scout, Tailor) when you want it. Nothing
stays running and nothing fires on a schedule.

## Quickstart

**Prerequisites:** Node **20+** (22 recommended), and either the **Claude Code CLI** (default) or an
**Anthropic API key**.

```bash
git clone https://github.com/JPSchloss/Job-Scouts-Public.git && cd Job-Scouts-Public
npm install

npm run setup      # creates config + folders, installs the headless Chromium the PDF
                   # renderer needs, and checks your auth

# Auth — one of:
#   • Claude Code CLI (default):  install Claude Code, then `claude login`  → runs on your
#     Pro/Max subscription, no per-token bill
#   • API key:  set config.auth.mode = "api-key", copy .env.example → .env, set ANTHROPIC_API_KEY

# Add your inputs (or do this later in the dashboard's Documents tab):
#   • résumés (PDF/DOCX) → profile/resumes/
#   • writing samples    → profile/writing/
#   • edit profile/criteria.md and list target ATS boards in profile/companies.md

npm run intake     # build your master profile + voice guide from your résumés/writings (once)
npm run dev        # dashboard at http://localhost:4590  →  Run scout, review, Tailor per job
```

Handy CLIs (all also runnable from the dashboard): `npm run scout` (find + score jobs),
`npm run tailor -- <jd-file>` (tailor to any JD).

Stuck? See **[docs/SETUP.md](docs/SETUP.md)** for detailed setup + troubleshooting.

## Auth (bring your own)

Set `auth.mode` in `config.json`:
- **`claude-cli`** (default) — drives your logged-in **Claude Code CLI** (`claude login`), so it
  runs on your Pro/Max **subscription** with no per-token bill.
- **`api-key`** — uses the Anthropic SDK, pay-as-you-go (set your key in `ANTHROPIC_API_KEY`).

## Your data stays local

`profile/` (résumés, writing, generated profile), `output/` (packets), `data/` (the DB),
`config.json`, and secrets are all **git-ignored**. The repo ships code, examples, and templates
only — nothing personal is ever committed.

## Configuration

`config.json` is created by `npm run setup`. Key knobs: auth mode, models, **job sources**
(`search.sources` — which ATS boards + web search to use), `search.titleKeywords` (the coarse
relevance filter) and `maxCandidates`, shortlist size + match threshold, ATS gate threshold +
revise passes, retention, and CSV tracking. Target companies for the ATS feeds live in
`profile/companies.md`.

## Contributing

Contributions welcome — see **[CONTRIBUTING.md](CONTRIBUTING.md)**.

## License

[MIT](LICENSE)
