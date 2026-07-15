# Target companies for the ATS feeds
#
# The scout pulls open roles directly from these companies' applicant-tracking systems
# (Greenhouse / Lever / Ashby) — these give canonical, always-live apply links.
#
# One company per line, in any of these forms:
#   - a job-board URL:      https://boards.greenhouse.io/anthropic
#                           https://jobs.lever.co/somecompany
#                           https://jobs.ashbyhq.com/somecompany
#   - or explicit ats:slug: greenhouse:anthropic
#                           lever:somecompany
#                           ashby:ramp
#
# Lines starting with # are ignored. Plain company names (no URL/slug) are skipped —
# open the company's careers page and copy the board URL.
#
# Starter set of AI-native companies (verified live). Replace with your own targets.

# A couple of illustrative entries — replace this whole list with your own targets.
greenhouse:anthropic
ashby:openai
