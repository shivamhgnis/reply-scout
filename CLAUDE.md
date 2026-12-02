# reply-scout

Finds Reddit threads, 3 months to 2 years old, where people ask for marketing help that WiseGuyXL offers. It drafts helpful replies that disclose who is writing. **A person reviews every draft and posts it by hand.**

- Daily run: follow `prompts/daily-run.md`.
- Business profile, voice rules and site pages: `profile/wiseguyxl.json`.
- Settings: `config.json`.
- Data, which is the performance log, lives in `data/` and is committed to git:
  - `items.json`: drafts and their lifecycle
  - `seen.json`: every thread checked
  - `queries.json`: query yield
  - `runs.json`: run summaries

## Hard rules

- **Never post, comment, vote, message or log in on Reddit**, by any means, including the user's browser. Reading only.
- Read Reddit only through `node scripts/reddit.mjs`. It paces requests and caches responses. Don't fetch Reddit any other way, and don't work around it if Reddit refuses requests: stop and report.
- Every reply follows `profile.voice`:
  - first-person disclosure ("I run WiseGuyXL…")
  - no links or prices
  - helpful advice first
  - written for its thread
- Respect subreddit rules. Skip any subreddit that bans self-promotion.
- Edit `data/*.json` only through `scripts/log.mjs` or the review page.
