# Daily run

Follow these steps in order. Work only through the scripts named here. Write scratch JSON files in `.cache/run/`.

## 1. Start

- Run `git pull` so you have the latest review decisions.
- Run `node scripts/check-performance.mjs` to record upvotes and replies on posted replies that are due.

## 2. Learn from the last review

Read `data/items.json`, looking only at items reviewed since the last run (see `history`):

- **Skipped drafts** show what not to pick. Notice patterns such as a subreddit, a kind of thread or a fit score.
- **Edited drafts** (`finalText` differs from `draft`) show how the user wants to sound. Match those edits.

Note these in a sentence or two; they go in the run summary.

## 3. Search

1. Run `node scripts/queries.mjs` to get today's queries.
2. For each query, run `node scripts/reddit.mjs search "<query>"`. It already drops threads that are:
   - outside the 3-months-to-2-years window
   - archived or locked
   - already seen
3. From the titles and text, shortlist threads where **someone is asking for, or is open to, help with marketing, a website or automation for a business.** Skip threads that are:
   - offers of services
   - job posts for in-house roles
   - rants with no question
   - people selling things
   - about an industry or service not in `profile/wiseguyxl.json`
4. Shortlist about 20 at most.

If any script exits with "Reddit refused", stop the run, record it (step 7) and report it. Never try another way to reach Reddit.

## 4. Check each shortlisted thread

1. Run `node scripts/reddit.mjs thread <url>`. Reject it if `canComment` is false or `alreadyCommentedByMe` is true.
2. Run `node scripts/reddit.mjs rules <subreddit>` (once per subreddit per run). Reject the thread if the rules ban self-promotion, mentioning your own business or vendor recommendations, or if the subreddit is only for professionals talking among themselves (for example a dentists-only forum where the poster asks clinical questions).
3. Score fit from 1 to 10:
   - 4 points: a clear request for help in a service WiseGuyXL offers
   - 3 points: the industry is one WiseGuyXL serves
   - 1 point: in a market WiseGuyXL serves (US, UK, Canada, Australia, UAE). If the location is unknown, give no point and don't reject the thread.
   - 2 points: the thread still has a reason to answer. Examples: few or weak answers so far, a question that's still useful to people landing from search, or an OP who never said they hired someone.
4. Reject threads scoring below `minScore` in `config.json`.
5. Collect every rejection with a short reason. Then write them to `.cache/run/rejected.json` as `[{ "id", "reason", "score" }]` and run `node scripts/log.mjs reject .cache/run/rejected.json`.

## 5. Draft replies

Pick the best threads, between `draftsPerRun.min` and `draftsPerRun.max`; fewer is fine when there aren't enough good ones. Never draft for a weak thread just to hit the number.

Write each reply by following `voice` in `profile/wiseguyxl.json` exactly:

- Answer their actual question with specific, practical advice drawn from the thread's details.
- Say plainly near the end that you run WiseGuyXL and do this service for this industry.
- No links, prices, "DM me" or "the best".
- Each reply is its own writing; never reuse sentences.

For each reply, pick the most specific matching page from `profile.pages`, in this order:

1. market + industry + service
2. market + industry
3. industry
4. service

The reply doesn't link the page. The page is shown on the review page so the user knows which offer the reply matches.

Write the drafts to `.cache/run/drafts.json` as an array of:

```json
{ "id": "<post id>", "url": "<thread url>", "subreddit": "…", "title": "…", "postCreatedUtc": 1700000000,
  "query": "<query that found it>", "industry": "<profile industry key>", "service": "<profile service key>",
  "market": "us|uk|ca|au|ae|other|unknown", "location": "<city/region if stated, else null>",
  "score": 8, "reasons": "<one line: why it fits>", "page": "<profile page url>", "draft": "<reply text>" }
```

Then run `node scripts/log.mjs draft .cache/run/drafts.json`. If it reports problems, fix those drafts and add them again.

## 6. Record query results

Write `[{ "query", "found", "qualified" }]` for every query you ran to `.cache/run/queries.json`, then run `node scripts/log.mjs queries .cache/run/queries.json`.

- `found` is the number of posts the search kept.
- `qualified` is the number of drafts that came from that query.

## 7. Record the run and save

1. Write `.cache/run/run.json` with these fields:
   - `{ "queries": n, "threadsFound": n, "threadsRead": n, "drafted": n, "notes": "<learned from last review; anything odd>" }`
2. Run `node scripts/log.mjs run .cache/run/run.json`.
3. On Mondays, also run `node scripts/report.mjs`.
4. Commit `data/` and `reports/` with the message `Daily run <date>: <n> drafts` and push.

## 8. Tell the user

Finish with three short lines:

- how many drafts are waiting
- the best one, by title and subreddit
- anything that needs their attention, such as Reddit refusing requests or posted replies missing a comment link
