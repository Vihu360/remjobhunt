# RemjobHunt

Next.js frontend and Node.js (Express) API, run together from this folder, with Postgres in Docker. Needs Node 22.18 or newer and Docker.

    cp .env.example .env                     # database user, password and port
    cp backend/.env.example backend/.env     # DATABASE_URL to match
    docker compose up -d db                  # Postgres 17 on localhost:5433
    npm install                              # also generates the Prisma client
    npm run dev                              # applies migrations, then starts both

The site is at http://localhost:3000 and the API at http://localhost:4000.
The first start imports jobs, which takes about a minute; `npm run import -w backend` does the same by hand.

## Database

Postgres runs from `docker-compose.yml`, on port 5433 so it doesn't clash with another Postgres on 5432. Data lives in the `pgdata` volume.
Prisma describes it in `backend/prisma/schema.prisma`, with migrations in `backend/prisma/migrations`.

- `companies` and `boards`: each company and its public board on Greenhouse, Ashby, Lever or BambooHR, with how the last read went.
- `jobs`: every open job the site shows, and those closed today. A job its board stops listing gets `closed_at` (and `is_closed`, which Postgres keeps in step), and only open jobs are shown. Closed jobs are deleted every day at 23:55 India time, except ones someone saved (`backend/src/import/cleanup.ts`). Jobs too old for the site to show (`SHOW_DAYS`, 15) aren't saved, and are deleted in the same clean-up as they get there, except ones someone saved. A job that reappears opens again.
  A board that keeps failing keeps its jobs for 48 hours, then they're closed too (`FAILING_HOURS` in `save.ts`).
  While most of a hiring system's boards fail, its jobs are kept: that's an outage, not companies leaving.
  `duplicate_of` hides an open job a job seeker couldn't tell apart from another (same company, title, city and workplace). A copy that applies on the company's own site is shown first, a hiring system's link (Greenhouse, Ashby...) being the fallback; then the one with pay, then a description, then the newest. It's recomputed after every import.
  `apply_url` is the link the board gives, often on the hiring system. `company_apply_url` is the job's page on the company's own site, found on its careers pages or sitemap by the job's id (`own-links.ts`); the site shows it first and falls back to `apply_url`.
  Where a job hires is kept as the company wrote it (`location_text`) and as read from it: `anywhere`, `countries` (ISO codes) and `regions`.
  `salary_usd_year_max` and `pay_sort` hold yearly pay in US dollars for the pay filter and sort.
  `search` is a full-text index of title, company, location and description, computed by Postgres.
  `internship` and `experience_years` are read from the title, type and description by `import/experience.ts`.
  After changing its rules, `npm run experience -w backend` applies them to the jobs already saved.
- `old_jobs`: the jobs boards still list that are too old for `jobs`: only their id, date and place, so imports don't ask for them again or take them for new.
- `countries` and `regions`: filled from `backend/src/geo.ts` on every API start. A country lists the regions it's in.
- `discovery_listings`, `board_searches`: see Wellfound and We Work Remotely below.
- `subscribers`, `import_runs`.

Part of the schema is written as SQL in the first migration because Prisma can't express it: the generated `search` column and CHECK rules
such as https-only apply links. The schema file declares the same `search` expression, so `prisma migrate dev` sees no difference.

Commands, from `backend/` or with `-w backend`:

- `npm run db:migrate`: apply new migrations (`dev` and `start` do this first).
- `npm run db:new-migration -- --name what_changed`: after editing `schema.prisma`, writes the next migration for review.
- `npm run db:studio`: browse the tables.

## API

- `GET /api/jobs`: open jobs, 30 a page by default (`limit` up to 100). Filters: `q` (search words, matched as prefixes),
  `category`, `country` (ISO code: jobs open worldwide, to that country, or to a region it's in), `anywhere=1` (open worldwide only),
  `kind` (`job` or `internship`), `experience` (years asked for, comma-separated: `0-1`, `2-4`, `5-7`, `8`, `unstated`),
  `minPay` (yearly USD). `sort` is `newest` or `pay`.
  `offset` starts a numbered page, up to 475: a search shows its first 500 jobs. `company` (one company's jobs) needs premium.
  The response also has counts per type of work for the same filters, and `matching`, the total for the filters.
- `GET /api/jobs/:id`: one open job with the opening of its description, all of it in `fullDescription` (premium), and the company's other roles. Its id is its title, company and number, `ai-script-editor-foxelli-group-12345`: the number alone finds it, and so does the id it is saved under. Nothing sent out names the hiring system a job was read from, except the apply link itself (`backend/src/job-address.ts`).
- `GET /api/job-address/:id`: the address of a job now, by any it has had. The job page forwards old ones itself, so nothing on the site needs it; it is there for looking one up.
- `GET /api/logos/:slug.webp`: a company's logo as a small picture, fetched and sent by us (`backend/src/company-logo.ts`).
- `POST /api/jobs/lookup`: `{ ids }`, up to 50 jobs by id. Jobs no longer listed come back too, with `open: false`.
- `POST /api/saved-jobs` with `{ ids }` and `DELETE /api/saved-jobs/:id`: bookmarks, kept on the account (`saved_jobs`).
  Saving needs premium; seeing and removing what's already saved doesn't.
- `GET /api/countries`: every country with how many open jobs someone living there can apply for.
- `GET /api/places`, `/api/places/<country>`, `/api/places/<country>/<city>`: jobs and companies by continent, country and city (`backend/src/places.ts`). Cities need 5 companies hiring. `GET /api/jobs?city=GB-london` lists one city; `GB-none` the jobs naming the country but no city.
- `POST /api/subscribers`: `{ email, kind: "candidate" | "employer" }`.

### Premium

`isPremium` in `backend/src/premium.ts` decides who has premium: someone signed in, with a paid subscription. `PREMIUM_FIELDS` lists what needs it
(`applyUrl`, `fullDescription`, `founders`, `founderPosts`, a company's `website` and `careersUrl`, its other roles on a job's page, `companyRoles`, and who's hiring in a place, `hiring`). The company list and one company's jobs are refused without premium, and `/api/companies/:slug` gives only its name, logo and number of jobs. Every JSON answer goes through it: without premium those fields are null, and `locked` names the ones that
had something in them. To make something else premium, add its field name. `IS_PREMIUM=true` in `backend/.env` gives premium to everyone, for trying it locally.

People sign up with an email, a password and a code emailed to them (see "Email codes"; `accounts.ts`, `account-routes.ts`) and pay through [Dodo Payments](https://docs.dodopayments.com) (`payments.ts`).
To turn payments on:

1. Copy a test mode API key from the Dodo dashboard into `DODO_PAYMENTS_API_KEY` in `backend/.env`.
2. `npm run dodo:setup -w backend` makes the products of the three plans and the ad slots at Dodo and prints their `DODO_PRODUCT_...` lines for `.env`. Prices are in `PLANS`.
3. Once the site is online, `npm run dodo:webhook -w backend -- https://<your site>` points Dodo's webhook at `/api/webhooks/dodo` with the events it needs, and prints the `DODO_PAYMENTS_WEBHOOK_KEY` line for `.env`. Restart the API after.
   Locally, `dodo wh listen` (Dodo's CLI) passes webhooks on. Paying works without one, because coming back from the checkout asks Dodo, but renewals, cancellations and refunds need it.
4. Restart, and pay with the test card 4242 4242 4242 4242, expiry 06/32, CVV 123.
5. To go live: `DODO_PAYMENTS_ENVIRONMENT=live_mode`, `SITE_URL` set to the https address, and a live key, webhook and products (clear the test product ids, then run step 2 again).

### Email codes

An account is made once the person enters the 6-digit code sent to their email address (`email-codes.ts`). Accounts from before codes are asked for one at their next sign-in. A code works once, for 10 minutes and 5 tries; another can be asked for after a minute.
At most 5 emails an hour go to one address, 20 to one visitor and 200 in all.

[MSG91](https://docs.msg91.com/email/send-email) sends them (`email.ts`), from `no-reply@` the domain in `MSG91_EMAIL_DOMAIN`, which has to be verified there. The words are in its template, `MSG91_OTP_TEMPLATE_ID`, which takes `otp` and `company_name`. All three settings go in `backend/.env`. Without them the code is printed in the API's log when `SITE_URL` isn't https, and nobody can sign up when it is.

### Limits

`backend/src/limits.ts` keeps one visitor, or a flood of requests, from using up the server. Each visitor gets 40 sign-ins, sign-ups and codes in 15 minutes, 60 payment checks in 15 minutes, 15 ads and 20 newsletter sign-ups an hour.
For everyone together, two passwords are checked and three new searches run at a time; the rest wait their turn, and past that get "very busy" (503).
The visitor's address comes from the site in `x-visitor` (`frontend/src/proxy.ts`), which names every browser's request. `frontend/next.config.ts` sets the site's security headers.

### Copying

Copying the data in bulk is banned (`/terms`, `robots.txt`, `llms.txt` and a comment at the top of each sitemap say so, in the words of `frontend/src/lib/copying.ts`). `backend/src/access.ts` is what holds against those who don't read them:

- Only the site reads freely, to build its pages. A browser's request may read what premium opens (jobs, companies, one place), and nothing without it. Sitemap data, countries and reports are refused to every browser.
- Each premium account gets 60 lists and 60 single jobs or companies in 10 minutes, and 200 lists and 400 singles a day. Saved jobs: 20 lookups an hour, 60 a day, for each visitor. Counted in memory, so a restart starts again. The first request over a limit is logged as `Limit: …`.
- `SITE_KEY`, the same long random text on Vercel and in `backend/.env`, closes the API to anyone who finds its address and goes around Cloudflare. **Set it on Vercel first and redeploy the site, then on the server:** the other way round, the site can't read its own API.
- Pages themselves are public, so a crawler can still read them one by one. That's for Cloudflare's bot protection and rate limits to stop, with verified search engines let through.

### Brand ads

The jobs page (under the search) and every job page (above the description) show the same 4 ad slots, $45 each for 30 days, paid once (`AD_PRICE` and `AD_DAYS` in `ads.ts`). A brand fills in its name, image, description and website and pays through Dodo;
the ad goes live once Dodo says it's paid, with no review first, and comes down by itself when the time is up, or on a full refund. Empty slots show a placeholder. Ads bought while signed in are listed under "My ads" in the account window, and their owner can edit them there or by clicking them on the jobs page while they're live.
To take an ad down, tick `hidden` on its row in `npm run db:studio -w backend`. That doesn't refund it: do that in Dodo's dashboard.
Ads need `DODO_PRODUCT_AD_SLOT`, which step 2 above prints.

## Where the jobs come from

The API imports remote jobs from the public job boards companies run on Greenhouse, Ashby, Lever and BambooHR.
Each job's Apply link goes to the company's own application page, except YC startups' jobs (below). Posts that only collect CVs ("General Application", "Talent Community") are left out.

Remote and hybrid jobs are both imported; office-only jobs aren't. `jobs.workplace` says which, from Ashby's and Lever's
workplace type, BambooHR's location type, or "hybrid" in a Greenhouse location (Greenhouse has no such field). A hybrid job is never
"worldwide". The API takes `workplace=remote|hybrid`; without it, both are listed.

BambooHR gives each company a subdomain (`acme.bamboohr.com/careers`). Its list marks each job office, hybrid or remote; only remote ones are kept,
and only those have their page read for the description, pay and date. An unknown subdomain answers with a sign-in page, which counts as no board.

- `backend/src/import/companies.ts`: the companies to import. Add a line to add a company.
- `backend/src/import/ats.ts`: reads each hiring system.
- `backend/src/import/save.ts`: saves each board's jobs in one transaction and closes the ones it no longer lists.
- `backend/src/import/text.ts`: turns descriptions into plain text and sorts jobs into types of work.
- `backend/src/geo.ts`: reads countries and regions from locations like "Remote - US" or "EMEA". Tests: `npm test -w backend`.

The API imports on start when the last import is older than `IMPORT_EVERY_HOURS` (default 1), and again on that interval.
A board that fails keeps its jobs from the last import.

### Common Crawl: every company on a hiring system

`backend/src/import/commoncrawl.ts` finds companies' boards in Common Crawl, a free public index of web pages: each crawled
`acme.bamboohr.com/careers` page names a board. Each board is checked once (its job list, plus its careers page for the company's
name when it has remote or hybrid jobs) and saved to `found_boards`. Boards with remote or hybrid jobs are read by every import,
unless the company is already read another way. BambooHR is done; Greenhouse, Lever and Ashby need only a URL pattern and a check.

- `npm run discover -w backend -- --ats=bamboohr --crawls=6` searches the latest 6 crawls (the first time; Common Crawl's index is often slow).
- The API server runs it daily on the latest 2 crawls, checking new boards and rechecking ones older than `DISCOVER_EVERY_DAYS` (default 7).
- BambooHR needs one request a job for its description, so imports reuse what's saved and ask only for new jobs.

### More hiring systems, and investors' job boards

- `backend/src/import/readers.ts` reads Workday, Workable, SmartRecruiters, Personio, Recruitee, Breezy, Rippling, Gem, Teamtailor, Pinpoint, Oracle Recruiting, Keka, Zoho Recruit, HiBob, JazzHR and Paylocity.
  From JazzHR only remote desk jobs and hybrid ones are taken, at most `JAZZ_MAX` (15) a company.
  Workday, SmartRecruiters, Pinpoint and Oracle need a request a job, so one import asks for at most `NEW_PER_READ` (100) new jobs a company, newest first; the next imports get the rest.
- `backend/src/import/own-site.ts` reads companies that list their jobs only on their own website, like Organica Water. They're added by hand
  in `companies.ts`, with `w("Name", "acme.com/careers/")`, once you've checked that the page links to a page for each job (`/career/<job>/`) and that those pages carry a date.
- Workable refuses an address that asks too much: from the server, about 145 boards at once, then some 7 a minute. `workableJson` sends one request a second until the first refusal, then one every 10 seconds, so an import reads part of its boards, those read longest ago first.
- Greenhouse refuses above some 260 boards a minute, so `greenhouseJson` asks at most 240, and rests after a refusal (`Pace` in `http.ts`).
- Workday refuses requests (429) after a burst, so `workdayJson` sends each of its servers one at a time, and an import spends at most `WORKDAY_MINUTES` on it.
- `backend/src/import/remote-companies.ts` lists companies taken from a public sheet of remote jobs paying $100K or more. Large employers there have `only: "remote"`:
  only their remote and hybrid jobs are read.
- Large employers hiring in India (Accenture, Marriott, Bosch and others) are in `INDIA` in `companies.ts`: only their jobs in India are read.
- `npm run discover -w backend -- --ats=teamtailor` finds the companies on any one of them in Common Crawl.
- `backend/src/import/portfolio.ts` reads investors' job boards (Accel, HV Capital, DCVC and others, all on Getro) to learn each startup's own board.
  To add one, put its host in `PORTFOLIO_SITES`; then `npm run discover -w backend -- --source=portfolio`.
- `backend/src/import/workingnomads.ts` reads Working Nomads' public job search (about 6,000 remote jobs, a few requests) and checks the boards
  its jobs' apply links point to; they go to `found_boards` as found via `workingnomads`. Its jobs are never shown.
  `npm run discover -w backend -- --source=workingnomads`.
- `backend/src/import/himalayas.ts` reads Himalayas, the largest remote job board (over 100,000 jobs), through its API, only for each company's
  name and job titles; the board search below then looks for the company's own board. Needs `HIMALAYAS_API_KEY` (free, at himalayas.app/api-keys):
  20 jobs a request and 60 requests a minute, so a full read is about two hours. Jobs are saved every 1,000 as they're read, so a stopped read keeps
  what it got; jobs gone from the feed are dropped only after a read that got most of it. Its API terms allow showing its jobs only with its apply links
  and a link back, and never passing them on (no JobPosting data): we don't show them at all, only the companies' own boards.
  `npm run discover -w backend -- --source=himalayas`.
- `backend/src/import/ats-list.ts` checks the boards on the [ATS job boards directory](https://github.com/storesignalhq/ats-job-boards) by StoreSignal (CC BY 4.0), 31,000+ boards on systems we read.
  Only boards that pass its filter are kept: jobs posted lately, no mass reposting, and mostly remote or a small company (30 open jobs or fewer) where at least a third are remote or in software, data, design or product. Boards with over 300 jobs are skipped.
  `npm run discover -w backend -- --source=atslist` checks them all; the daily discovery does up to three hours of them.
- All of these run in the API server's daily discovery. Arbeitnow (Germany) has a free API too, but asks commercial users to agree a fee first: not used.

### Wellfound, We Work Remotely and Y Combinator, as lists of companies

These sites are read to learn which companies are hiring remotely. Wellfound's and We Work Remotely's jobs are never shown.

- `backend/src/import/wellfound.ts` reads Wellfound, which has no API: the public listing at wellfound.com/remote, then the jobs page of each company that may have more.
  That's a few thousand page loads with pauses, so it runs at most every `WELLFOUND_EVERY_HOURS` (default 24).
- `backend/src/import/weworkremotely.ts` reads We Work Remotely's public RSS feeds, one per category (11 requests), every `WEWORKREMOTELY_EVERY_HOURS` (default 1, as the feeds ask).
  Job pages sit behind a bot check and its apply links are closed to robots, so neither is fetched. Posts older than 90 days are skipped.
- `backend/src/import/ycombinator.ts` reads the hiring YC companies from yc-oss (a public daily copy of YC's directory, one file),
  then the jobs page on ycombinator.com of each active company marked remote (about 700). ycombinator.com answers 429 after about 70 quick loads,
  so pages are read one at a time and spread over the day: each import reads the ~30 companies whose hour it is, and the rest keep last time's jobs.
  `npm run import -w backend -- --ycombinator-all` reads them all at once (about 40 minutes), for the first time.
  A YC company's own board is shown when we find one. Otherwise its YC jobs are shown, with an Apply link to the job's page on
  ycombinator.com (applying there needs a YC account), saved under a `ycombinator` board for that company. The description is
  built from the jobs page (role, skills, visa, equity); the full text is on YC. YC dates posts as "about 1 year"; that's turned into a date.
- Set any of them to 0 to turn that site off. Listings are saved to `discovery_listings`.

`backend/src/import/direct-boards.ts` then looks for each listed company's own board on Greenhouse, Ashby, Lever or BambooHR, once a company whichever site listed it.
After adding a hiring system, `node --env-file=.env src/import/resolve-cli.ts --only=bamboohr` (in `backend`) looks for the companies still without a board on that system alone.
A board counts only when it lists two of the company's titles, or one title whose description names the company.
Results go to `board_searches`, with each company's careers page; companies are checked again after a week.
The site shows that board's remote jobs with the company's own apply link. Companies without their own board are left out.

No duplicates:
- A company has one board. One on our own list always wins.
- Every job comes from exactly one board, keyed by the board's own job id.
- Jobs nobody could tell apart (same company, title, location and pay) are shown once.
- Jobs Wellfound lists as remote that the board doesn't mark are shown with Wellfound's wording. We Work Remotely's region labels aren't trusted for this.

- Look up the missing website, logo and description of every company, and its jobs' pages on its own site: `npm run details -w backend`. Slow on purpose (it pauses during imports), and safe to stop and run again.
- Find boards for newly listed companies: `npm run resolve-wellfound -w backend` (add `-- --recheck` to check every company again). Imports also do this.
- Read Wellfound now, whatever its schedule: `npm run import -w backend -- --wellfound`.
- If a site changes its pages or refuses requests, the import keeps its last listing and says why.

## Search engines and AI answer engines

The site lives at https://www.remjobhunt.com. Canonical tags, sitemaps, `robots.txt`, `llms.txt` and structured data are built from the frontend's `SITE_URL`, which defaults to that address in a production build (`next build`/`next start`) and to `http://localhost:3000` under `next dev`. The backend needs `SITE_URL=https://www.remjobhunt.com` in its own `.env` when live (secure cookies, payment return links). Vercel redirects `remjobhunt.com` to `www.remjobhunt.com`, so search engines see one address.

- `/sitemap.xml` is an index of `/sitemaps/pages.xml`, `/sitemaps/places.xml` and `/sitemaps/jobs-<n>.xml` (every job shown, 40,000 a file), read from `GET /api/sitemap` and `GET /api/sitemap/jobs/:n`. Submit it in Google Search Console and Bing Webmaster Tools.
- Companies aren't in the sitemaps, as that list is premium. `robots.txt` lets search engines in, AI search included, except `/api/`, `/saved`, test pages and lists with filters. Crawlers that collect data, for AI training or for sale (`COLLECTORS`), are also kept off job, company and place pages. `/llms.txt` describes the site for AI assistants.
- Job pages carry `JobPosting` data for Google for Jobs, built in `frontend/src/lib/structured-data.ts`. Its description is what the page shows, as Google requires, so without premium it's the description's opening.
- Searches, filters and later pages of `/jobs` and `/companies` are `noindex, follow`, and so are companies with no open roles.
- Pages for each market (`/remote-jobs/singapore`, `/fr/emploi-teletravail` and others) are written in `frontend/src/lib/landing.ts`: add an entry for a new one, and the footer, sitemap and `llms.txt` list it. Their questions and answers are also given as `FAQPage` data.
- Pages for each type of work (`/remote-jobs/engineering` and others) and those for entry-level jobs, internships and legal jobs are written in `frontend/src/lib/landing-roles.ts`, and listed in the same places.
- `/remote-salaries`, `/remote-work-report` and the summary on each `/remote-jobs/` page show live numbers from `GET /api/insights` and `GET /api/insights/summary` (`backend/src/insights.ts`), kept for 30 minutes. Pay needs at least 20 jobs. Deploy the API before the frontend when these change.
- `/places`, `/places/<country or continent>` and `/places/<country>/<city>` list where jobs are and who is hiring there. Imports fill the `cities` and `job_cities` tables from each job's location (`placesOf` in `backend/src/geo.ts`): after the first deploy they are empty until the next import. Deploy the API before the site.

## Deploying

The frontend goes on Vercel. The API and Postgres run on one server from `docker-compose.prod.yml`:

- `.env` there needs `POSTGRES_PASSWORD` (letters and digits only). `backend/.env` needs the settings in `backend/.env.example`, with `SITE_URL=https://www.remjobhunt.com`; `PORT` and `DATABASE_URL` are set for it.
- Deploy: `./deploy.sh` in the project folder. It pulls the latest code, starts the new version next to the live one (`api-blue` and `api-green`), and has nginx switch to it once it answers. If anything fails before that, the live version stays. An import it was running is taken up by the next one.
- It backs up the database first (compressed, to `~/remjobhunt-backups`, the newest 2 kept) only when the deploy brings new migrations, or with `./deploy.sh --backup`.
- `./deploy.sh rollback` goes back to the version before: the code, not the database. New migrations run while the old version still serves, so they must suit both: add first, and remove in a later deploy.
- Restore a backup into an empty database: `docker exec -i remjobhunt-db-1 pg_restore -U remotejobs -d <database> < <backup>.dump`.
- Redis holds copies of the lists already worked out (`backend/src/remember.ts`), so the site stays fast after a deploy: at most 128 MB, in memory only. Answers from other list code are never reused. Without it, or while it's down, the API asks the database. Empty it: `docker exec remjobhunt-redis-1 redis-cli flushall`.
- For a first start on a new server, `docker compose -f docker-compose.prod.yml up -d db`, then `./deploy.sh`.
- Only the API's port is published (4000, or `API_PORT`). Postgres and Redis are reachable only by the API.
- `REVALIDATE_SECRET`, the same long random text on Vercel and in `backend/.env`, lets the API tell the site when jobs or ads changed. See "What the site keeps".
- On Vercel, set `API_URL` to the API's public address. It's read at build time too, so redeploy after changing it.

## What the site keeps

Pages are the same for everyone, so they can be kept and shared. Nothing about the visitor goes into them: `frontend/src/lib/public-api.ts` reads the API without a cookie and drops premium fields. What premium adds is asked for by the browser of someone who has it (`lib/unlocked.ts`), and the API decides what they get. Those answers are `no-store`.

| Page | Kept | Renewed |
| --- | --- | --- |
| Home, `/places` | whole | after each import, or an hour |
| Salaries, report | whole | 6 hours |
| `/remote-jobs/…` | all but the list of jobs, which is read each time | 6 hours; ads when they change |
| `/jobs`, `/jobs/…`, `/companies/…`, one place | the frame around it (header, ads, country list) | 6 hours; ads when they change |
| Blog, about | whole | when the site is published |

`lib/cached.ts` sets the times. After an import, and when an ad goes up, changes or comes down, the API posts to `/revalidate` (`backend/src/site.ts`).

A job's or company's page isn't kept one by one on purpose: most are opened once a day, and each stored copy is charged for on Vercel. To change that, add `generateStaticParams` and `export const ensureStatic = "navigation"` to the page and read the job through `lib/cached.ts`.

A job that's gone answers search engines and link previews with a real 404 (`htmlLimitedBots` in `next.config.ts`). A browser has been sent the page's frame by the time we know, so it gets 200, a short "no longer listed" page and `noindex`.

## Analytics

PostHog records page views, plain clicks and the events listed in `frontend/src/lib/tracking.ts`. It's off until `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` is set where the frontend is built (on Vercel, redeploy after setting it); `NEXT_PUBLIC_POSTHOG_HOST` picks the US or EU region.

- To record something new, add its name to `TrackedEvent`. Then call `track()` in a browser component, or spread `tracked()` on a link or button, which works in server components too. A `PremiumButton` needs a `source`: which button made someone want premium.
- `frontend/src/lib/analytics.ts` keeps personal details out: people are known by a hash of their email address, and what the checkout adds to the address (email, license key, payment ids) is removed. Session recording is off.

## Other files

- `frontend/`: the site. Requests to `/api/*` are passed on to the API, at `API_URL` if set.
- `frontend/src/lib/site.ts`: the site name.
- `frontend/src/components/ui/`: shadcn/ui components (Select, Popover, Command), added with `npx shadcn add`. Tailwind is loaded without its reset, only for these; the rest of the site uses CSS Modules. `filter-select.tsx` gives them the site's look.

Other commands: `npm run build`, `npm start`, `npm run typecheck`.
