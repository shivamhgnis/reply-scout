# reply-scout

Finds old Reddit threads where people ask for marketing help that WiseGuyXL offers, scores them and drafts a helpful reply for each. You review each draft, then post it yourself. Every draft, review decision and posted reply is logged, so performance can be measured.

## How a day works

1. **Run (automatic).** Claude Code, on this computer, follows `prompts/daily-run.md`:
   - searches Reddit (reading only)
   - checks each thread and its subreddit's rules
   - scores fit
   - drafts 5 to 8 replies
   - checks how earlier replies are doing
   - commits the log
2. **Review (about 5 minutes).** Start the review page, then for each draft:
   - edit it if needed
   - click **Copy & open thread**, paste and post on Reddit
   - click **I posted it**, then paste your comment's link on the Posted tab
   - or click **Skip**
3. **Track.** Upvotes and replies are checked at 7 and 30 days. Tick **This led to a lead** when someone gets in touch. The **Performance** tab and the weekly report in `reports/` show what works by industry, service, subreddit and search query.

## Setup (Windows)

1. Install Node.js 20 or newer from nodejs.org.
2. In this folder, run `node review/server.mjs` and open http://localhost:4321. You can also double-click `review.bat`.

## Commands

| Command | What it does |
|---|---|
| `node review/server.mjs` | Review page at http://localhost:4321 |
| `node scripts/queries.mjs` | Today's search queries |
| `node scripts/reddit.mjs search "<query>"` | Search Reddit (read-only) |
| `node scripts/check-performance.mjs` | Record upvotes and replies on posted replies |
| `node scripts/report.mjs` | Write the performance report to `reports/` |

## Changing what it looks for

- **Services, industries and pages:** `profile/wiseguyxl.json`. This is generated from the wiseguyxl.com site data.
- **Search phrasing:** `scripts/queries.mjs`.
- **Thread age, drafts per run and minimum fit score:** `config.json`.
