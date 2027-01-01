# Operations

How the live site is deployed and kept running: what Netlify does with a push, what has to be set up outside the code, the scheduled jobs, the health checks, and where to look when production misbehaves. Running the site on your own machine is in `docs/development.md`.

## Deploying

Netlify deploys the site, configured in `netlify.toml`. Pushing to `main`
deploys the live site, and pull requests get previews. Netlify applies the
migrations in `netlify/database/migrations/` on deploy.

- **A push that changes nothing on the site isn't built.** When the only
  changes since the last build are to docs, plans, CI, the backup Worker,
  Markdown or tests, Netlify skips the build (`ignore` in `netlify.toml`),
  as each production deploy costs credits.
- **`npm run live -- <PR number>`** says whether a merge is on the live
  site, and since when, or that its deploy failed (`scripts/live.mjs`).
  With `--wait`, it waits to find out.
- **Why a deploy failed is only in its log**, which needs a Netlify login.
  The logs stay private, for security, so Netlify's "Public logs" setting
  stays off. Agents have no token for Netlify, as one can't be made
  read-only.
- **The server's log**, whatever the site's route handlers, actions and
  jobs write, is in Netlify under Cloud compute → Functions →
  `___netlify-server-handler`, not under Logs & metrics
  ([Netlify's docs](https://docs.netlify.com/build/functions/logs)).
- **A request's address** on the live site can have Netlify's host,
  `main--pauseaiuk.netlify.app`, rather than `pauseai.uk`, so don't compare
  `request.url`'s host with the public one.
- **Each deploy preview has a database branch** of its own, which lasts
  until the preview is deleted, and Netlify deletes previews only after
  30 or 90 days. Netlify allows only so many branches, and past that a
  preview's deploy fails with a 500 from `createSiteDatabaseBranch`.
  Deleting closed PRs' previews frees their branches. Netlify's API can do
  that with a personal access token, though its database branch API refuses
  tokens ("must be performed from the Netlify dashboard"). Such a token
  reaches the whole account, so it never goes into GitHub or CI.
- **A preview's database starts as a copy of production's**, with every
  migration production has applied. A branch that left main before main
  merged a migration lacks that file, so its preview fails to deploy with
  `migration "…" has been removed after being applied`, even if it changes
  no migration. Rebase it onto `origin/main`. CI and the pre-push hook say
  so (`scripts/migration-order.mjs`).

A Worker in `backup/` backs the database up to Cloudflare every night. It's
deployed on its own (`backup/README.md`).

### Set up outside the code

- **Settings:** every environment variable is in [.env.example](../.env.example), with what it's for. Netlify needs the same ones, except those the file marks as local only, and `NETLIFY_DB_URL`, which it sets itself.
- **Postmark:** a server for each organisation, in PauseAI UK's Postmark account, each named for its address ("pauseai.uk website", "marchtofreeze.ai website"). Each has:
  - its email's domain, `pauseai.uk` or `marchtofreeze.ai`, verified with DKIM and Return-Path, with DMARC. The site's own email goes from `noreply@` there (staff alerts, forwarded replies), and from `hello@` (the contact preferences page's emails), and email broadcasts go from `hello@` or a staff member's address (`siteMailbox()` in `lib/organisations.ts`). PauseAI UK's has a second sending domain, `letters.pauseai.uk`, the inbound domain, with its MX pointing at `inbound.postmarkapp.com`. The letters sent before the letters inbox went from it, and replies to them come to it. March to Freeze AI has no letters, so no inbound domain.
  - two message streams (both `STREAMS` in `lib/server/outside-services/postmark.server.ts`). `outbound`, the transactional stream, carries every email but a broadcast's copies. `broadcast`, a broadcast stream, carries the copies of broadcasts to supporters. It's set to "Manage unsubscribes on your own" (its Settings tab), which Postmark's API calls `Custom`, as each copy carries its own link and `List-Unsubscribe` headers ([managing your own unsubscribe process](https://postmarkapp.com/support/article/1300-managing-your-own-unsubscribe-process)). Postmark's support has to enable that option for the account first.
  - webhooks to `/api/postmark/bounce` at the organisation's own address, which every organisation's address serves, such as `https://marchtofreeze.ai/api/postmark/bounce`, with the user and password its Keys page made as the webhook's Basic auth credentials. On each stream, Bounce and Spam Complaint, and on the broadcast stream Delivery too. The password a call carries says whose server sent it. PauseAI UK's inbound stream sends to `/api/postmark/inbound` with the same user and password.
- **Each organisation's Postmark keys:** on its Keys page (`/staff/admin/keys`). Paste the server's token (the server → API Tokens → Server API token). The page makes the webhooks' user and password itself, and gives the webhook address to paste into each stream's webhook. Once the token is in, the page asks Postmark for the server's name, and says, a line each, whether both streams are there, whether the broadcast stream's unsubscribes are Custom, and whether each stream's webhook sends to the right address with the right password and records. Netlify has no Postmark variables: both organisations' keys are on their Keys pages. A developer's machine, or a build on fixture data, reads PauseAI UK's from `POSTMARK_SERVER_TOKEN`, `POSTMARK_WEBHOOK_USER` and `POSTMARK_WEBHOOK_PASSWORD` (`.env.example`). Where those are set, the webhook's password is theirs, and the Keys page makes none.
- **hello@pauseai.uk:** a staff account with its Gmail connected on `/staff/me`, so the read of Gmail every 5 minutes keeps the replies to the broadcasts it sends.
- **Spam rate:** Google Postmaster Tools for pauseai.uk, and DMARC reports (`rua=`), to see the spam rate, which Google wants below 0.1% (https://support.google.com/a/answer/81126).
- **Each organisation's keys:** `ORG_KEYS_KEY` in Netlify, 32 random bytes in base64, the same in every context, encrypts the keys pasted into each organisation's Keys page (`/staff/admin/keys`). Its scope in Netlify includes Builds, as the public pages built ahead of time read Luma's key with it. Changing it makes every pasted key unreadable, and the public pages then leave out what they show from Luma. Luma's key is pasted there, one for each organisation's calendar, and the site keeps there the secret Luma signs each calendar's webhook with. Netlify has no Luma variables: `LUMA_API_KEY` and `LUMA_WEBHOOK_SECRET` are PauseAI UK's on a developer's machine alone.
- **Luma's key:** in Luma, open the organisation's calendar, then Settings → Developer → API keys, and paste a new key into the organisation's Keys page, which then names the calendar the key is for.
- **Luma's webhook:** the site sets it up, through Luma's API, once Luma's key is pasted.
  1. On the organisation's Keys page, press the button on the webhook secret's row. The site adds a webhook on the calendar for `/api/luma/webhook` at the organisation's own address, such as `https://marchtofreeze.ai/api/luma/webhook`, with the event types Calendar Person Unsubscribed and Calendar Person Subscribed, and keeps the secret Luma makes for it. Every organisation's address serves it, and the secret that signed a call says whose calendar it's about.
  2. In Luma, open the organisation's calendar, then Settings → Developer → Webhooks, which shows the site's webhook. Delete any other webhook to the site there. Luma's API lists only the webhooks made through it, so the Keys page can't see one added by hand, and the site turns away what it sends.
  3. Check it works. Unsubscribe a staff address from the calendar's emails, and look for its row in `opt_outs`. Then follow the calendar again. The next full pass over the contacts sets the row's `resubscribed_at`, as Luma's webhook doesn't say when someone comes back (`docs/concepts/consent.md`, "Opt-outs").

  Luma retries a delivery that isn't answered 2xx three more times, after 1, 2 and 4 minutes. It only sends unsubscribes that happen after the webhook exists.

- **Gmail and logging in:** the PauseAI UK Google Cloud project, under the organisation of PauseAI's Google Workspace. That Workspace's primary domain is pauseai.info, and pauseai.uk is in it too. A Workspace has only one organisation (https://cloud.google.com/resource-manager/docs/creating-managing-organization). The project needs:
  - the Gmail API turned on;
  - the Internal user type (Google Auth Platform → Audience), so any account in the Workspace can log in or grant access and Google doesn't review the app (https://support.google.com/cloud/answer/15549945). That's pauseai.info's accounts too, so the site lets in only pauseai.uk addresses itself;
  - the scopes `gmail.send`, `gmail.readonly` and `userinfo.profile`, which the app asks for when an account connects. The last is for the account's name, used when its address sends as none of its own. Logging in asks for `openid`, `email` and `profile`, for the address and the name kept on the staff account, which need no setting up;
  - a web application OAuth client whose redirect URIs are `/staff/api/gmail/callback` and `/staff/api/google/callback` at each organisation's main address, such as `https://pauseai.uk/staff/api/google/callback` and `https://marchtofreeze.ai/staff/api/google/callback`.

  The client's ID and secret go into Netlify as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. `GMAIL_TOKEN_KEY` is 32 random bytes in base64. Previews have other addresses, so Gmail can be connected only on the live site.

  Google sends people back only to the redirect URIs listed, exactly, so a preview's login goes through the live site, which passes it back signed (`lib/accounts/google-login.server.ts`). The live site passes a login on only to an address ending `--pauseaiuk.netlify.app`, so a local build that isn't a fixture build logs in with a link printed in its terminal (`docs/development.md`, "Log in to the staff interface").

  `GOOGLE_LOGIN_SIGNING_KEY`, set in Netlify for production alone, is the private half of the ML-DSA-44 key that signs a passed-on login, PKCS #8 in base64. The public half is in `lib/accounts/live-login-key.ts`. ML-DSA is post-quantum, and the NSA advises moving off EdDSA and 256-bit elliptic curves (https://words.filippo.io/nsa-advisory/). To make a new pair, run the command below. Its first line of output goes into Netlify, and its second into that file.

  ```bash
  node -e 'const k=require("crypto").generateKeyPairSync("ml-dsa-44");console.log(k.privateKey.export({type:"pkcs8",format:"der"}).toString("base64"));console.log(k.publicKey.export({type:"spki",format:"der"}).toString("base64"))'
  ```

  The replies read from Gmail are kept in Netlify Blobs, in the `letter-replies` store, which needs no setting. The nightly backup archives them, with every other message kept there, using `BACKUP_SECRET`. That secret goes into Netlify, and into the Worker as `SITE_BACKUP_SECRET` (`backup/README.md`).

- **The letters inbox:** a Gmail account of PauseAI UK's Workspace at pauseai.uk, which supporters' letters to MPs go from (`docs/concepts/letters.md`, "Letters through the letters inbox"). It's used for nothing else. To set it up:
  1. Put its address into Netlify as `LETTERS_INBOX`. It goes nowhere in the repo, which is public.
  2. Give it a staff account (`/staff/admin/accounts`).
  3. Log in as it, and connect its Gmail on `/staff/me`. There it also asks for `gmail.modify`, to label and trash its mail.

  Until it's connected, letters are kept and wait in the queue. From when it has its staff account, each read of Gmail records that it isn't connected, as it does for `POLICY_INBOX`.

- **WhatsApp:** texts to supporters go by Meta's WhatsApp Cloud API (`lib/server/outside-services/whatsapp.server.ts`). Its four settings, `WHATSAPP_TOKEN`, `WHATSAPP_ACCOUNT_ID`, `WHATSAPP_APP_SECRET` and `WHATSAPP_APP_ID`, are set in Netlify for production alone, so a deploy preview can't send from the real number. `.env.example` says where each comes from. Without them, nothing sends a text. In Meta's App Dashboard:
  1. The webhook is `/api/whatsapp`. The use case's "Configure Webhooks" takes its callback URL, and the verify token that `WHATSAPP_APP_SECRET=… npm run whatsapp:verify-token` prints.
  2. Subscribe the webhook to the `messages`, `user_preferences`, `message_template_status_update`, `template_category_update`, `phone_number_quality_update`, `message_template_quality_update` and `account_update` fields.
  3. Publish the app (Live).
  4. Subscribe the app to our WhatsApp account, which the webhook settings don't do. In the [Graph API Explorer](https://developers.facebook.com/tools/explorer/), with the app chosen, send `POST /<WHATSAPP_ACCOUNT_ID>/subscribed_apps`. A `GET` on the same path lists the app once it's done ([Meta's guide](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/set-up-webhooks)).

  Without step 4, the dashboard's "Test" button still reaches the webhook, but WhatsApp sends nothing real: no receipts, replies or stops.

- **Global's CiviCRM:** its chapter contacts API, at `https://crm.pauseai.info/`, is specified in [a document in PauseAI/pauseai-civicrm](https://github.com/PauseAI/pauseai-civicrm/blob/main/docs/chapter-contacts-api.md). That repo is private, so an agent can't read the spec: ask someone with access to paste it. The site makes three calls:
  - the hourly CiviCRM import reads the API's `get` with the UK chapter's key, `CIVICRM_CHAPTER_KEY`;
  - the same import sends our opt-outs to its `updateSubscriptions`;
  - each broadcast's copies are checked with its `checkSuppression` just before they go.

  Cloudflare Access sits in front of the CRM, so every call also carries our service token for it, as `CIVICRM_ACCESS_CLIENT_ID` and `CIVICRM_ACCESS_CLIENT_SECRET`, and follows no redirect. Without both, no call is made. The token is in Netlify beside the key, and in Psono as "CRM API: pauseai-uk". How the token is used is in [a document in the same private repo](https://github.com/PauseAI/pauseai-civicrm/blob/main/docs/api-access-tokens.md).

- **Turnstile:** one widget, in Cloudflare, guards every form that keeps what it's sent. Its keys are `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`. Its hostnames list each address a form is shown at: pauseai.uk, and marchtofreeze.ai, where the March to Freeze AI's form is. A form at an address that isn't listed can't be sent.
- **An organisation's address:** its main one is `origin` in its entry in `lib/organisations.ts`, and its others (`otherHosts`) redirect to the same page there. Before one becomes the main address, it's on Netlify with its own certificate, in Turnstile's hostnames, and has its two return addresses in Google's OAuth client (`/staff/api/gmail/callback` and `/staff/api/google/callback`). The webhooks, the one-click unsubscribe and the health checks are answered at every address of an organisation's, with no redirect (`servedAtEveryAddress()`, `lib/site-hosts.ts`). So emails sent from the old address still unsubscribe, and Luma's and Postmark's webhooks and the monitors can be moved to the new one before or after.
- **March to Freeze AI's ZIP codes:** someone in the US who chooses "somewhere else" on March to Freeze AI's form must give a ZIP code, and the form checks it against a list the job `import-postal-codes` loads ("The scheduled jobs", below). A sign-up for a US city's march needn't give one, and it isn't checked. Until the job's first run the list is empty, and the form takes any five digits. So after the first deploy with the form, run the job once for March to Freeze AI, without waiting for the 1st of the month: in Netlify, open the function `import-postal-codes` and run it now, or call its route as the schedule does:

  ```bash
  curl -X POST https://pauseai.uk/api/cron/import-postal-codes -H "Authorization: Bearer $CRON_SECRET" -H "Content-Type: application/json" -d '{"org": 2, "startedBy": "you@pauseai.uk"}'
  ```

  It answers with how many codes it loaded, about 41,000. The run shows on March to Freeze AI's Scheduled jobs page, `https://marchtofreeze.ai/staff/admin/scheduled-jobs`.

- **Staff accounts:** every database starts with one account, `admin@pauseai.uk`, which opens every section. Anyone else at pauseai.uk gets an account that opens Press and Asks on their first login, or an admin adds them on `/staff/admin/accounts`. On each account's page an admin ticks the sections and parts it opens; an admin is whoever can open Staff accounts.

  Tick Staff accounts for at least one other person, as the last admin can't be removed. An erasure request is handled as `docs/data-protection.md` says.

- **The monitors:** an HTTP monitor in UptimeRobot for each group of health checks ("The health checks", below).
- **A new database:** from `/staff/admin/scheduled-jobs`, run each body's import. Until Parliament's has run, Email your MP finds no MPs.

  The Luma import fills the supporter pages over its first few runs, and links every letter already written. Run it from `/staff/admin/scheduled-jobs` too, to watch it.

## The scheduled jobs

Each job is a route under `/api/cron/`, which a Netlify scheduled function in `netlify/functions/` starts at its time (`docs/code-rules.md`, "Scheduled jobs"). Each job has a page under `/staff/admin/scheduled-jobs` with its runs and a button that runs it (`docs/concepts/staff-and-jobs.md`, "Imports"). Scheduled functions run only on the live site, so no job runs by itself on a deploy preview.

The times here are UTC, as the schedules are. The staff pages give them in the organisation's time zone: for PauseAI UK, London's, an hour later in summer.

| Job                                             | When                                  | Needs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `import-parliament`, MPs and peers              | 06:21 daily                           | Nothing. Two requests to Parliament's Members Data Platform, one a House, and one to its Members API for each member who has left; Wikidata, for which MPs are Sir or Dame. Relinking the one-off emails follows, reading the quotes of old messages from Netlify Blobs for up to 8 seconds a run, as it does after each body's import.                                                                                                                                                                      |
| `import-scottish-parliament`, MSPs              | 06:22 daily                           | Nothing. Nine lists from the Scottish Parliament's open data; TheyWorkForYou's people data and Wikidata, for which members are Sir or Dame, and a new member's gender                                                                                                                                                                                                                                                                                                                                        |
| `import-senedd`, members of the Senedd          | 06:23 daily                           | Nothing. The Senedd refuses some clients' own User-Agents with a 403, so the site sends its own. Wikidata, for which members are Sir or Dame, and a new member's gender                                                                                                                                                                                                                                                                                                                                      |
| `import-ni-assembly`, MLAs                      | 06:24 daily                           | Nothing. Wikidata, for which members are Sir or Dame, and the gender of a new member with no title                                                                                                                                                                                                                                                                                                                                                                                                           |
| `import-controlai`, the letter's signatories    | 06:25 daily                           | Nothing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `import-controlai-statement`, its supporters    | 06:26 daily                           | Nothing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `tidy-logs`                                     | 06:27 daily                           | Nothing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `import-edm`, the EDM's signers                 | 06:28 daily                           | Nothing. One request to Parliament's API for motions                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `import-press`, the press survey                | 06:29 daily                           | `ANTHROPIC_API_KEY`, else it sends staff the finds its patterns pick, unjudged. It asks Claude Haiku about each find, and Claude Sonnet, once, about each news site it hasn't met (`press_sources`). It reads the rest of the finds call after call, for up to 12 minutes, stopping when a call reads none, as when Google blocks it. It searches Google News once a day, from where it last reached, and the week before that again, for pieces Google adds late; the first search runs from 1 October 2026 |
| `import-luma`                                   | every 5 minutes, from 2 past the hour | The organisation's Luma key, from its Keys page. The first copy of the calendar takes a few runs; after that each run reads what's changed (`docs/concepts/supporters.md`, "Supporters").                                                                                                                                                                                                                                                                                                                    |
| `read-gmail`                                    | every 5 minutes                       | The connected Gmail accounts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `send-mailings`                                 | 3, 18, 33 and 48 past every hour      | The connected Gmail accounts. It sends call after call while there's more, for up to 12 minutes, in the background function, which credit-based plans have (https://docs.netlify.com/build/functions/background-functions/). Staff choose times between 06:00 and midnight in London, but it starts a mailing due at any hour.                                                                                                                                                                               |
| `import-civicrm`                                | 49 past every hour                    | `CIVICRM_CHAPTER_KEY`, our UK chapter's key to Global's chapter contacts API, and the Access token beside it. A run reads every UK chapter contact, a page of 500 at a time.                                                                                                                                                                                                                                                                                                                                 |
| `import-postal-codes`, a country's postal codes | 06:30 on the 1st of each month        | Nothing. One file from GeoNames for the organisation's country (https://download.geonames.org/export/zip/), free to use with credit, which the job's page gives. It runs for March to Freeze AI alone, whose march's form checks the ZIP code of a sign-up for no march against the list ("Set up outside the code", above). PauseAI UK looks each postcode up at postcodes.io instead.                                                                                                                      |

The database sleeps after five minutes without a query, and is billed while it's awake: about 10 credits an hour at its smallest. The 5-minute jobs keep it awake all day.

To run a job on your own machine, see `docs/development.md`, "Things that run on a schedule, or from outside".

### When a service fails for a while

An outside service is often slow or down for a few minutes, and a job that asks it works again soon after. So the site tries again in two places before staff are emailed:

- **Within a run**, a request that fails in a way that passes by itself is asked again after 1, 2, 4 and 8 seconds, while the run's 25 seconds allow (`docs/code-rules.md`, "Errors"). A service that takes 20 seconds to fail leaves no time for this.
- **Between runs**, a run that went wrong only in ways that pass by themselves (no answer, too many requests, or the service's own error) is kept as tried again, and the job is run again after 30 seconds, then 1, 2 and 4 minutes (`AGAIN_AFTER_MS` in `lib/import-runs.ts`). Staff are emailed only if the last of these goes wrong too, about 8 minutes after the first. A job whose entry in `JOBS` says `triesAgain: false`, the press survey, isn't run again: a find it couldn't read is tried again the next night.

A run tried again shows on its job's page as any run does. Anything else that goes wrong, such as a key refused or a badly formatted phone number, emails staff at once.

## The health checks

UptimeRobot asks the site whether it's doing its work, and posts in Discord when it isn't. Each monitor asks one address, which answers 200 when every check in its group is good and 503 when any is bad (`lib/oversight/health.ts`, `app/api/health/`). Anyone can load an address, and its page says what each check found: job names, times and limits, never an error's words, a name or an email address. `/api/health` alone lists every group.

Each organisation's address answers for that organisation alone, and runs only the checks of what it has: the database, its jobs and its email always, and each other check where it has the part or the job whose work it watches (`CHECK_WATCHES` in `lib/oversight/health.ts`). A group with none of its checks is a 404 there. So March to Freeze AI, at `https://marchtofreeze.ai`, has the database and jobs group, sending with its email alone, and sign-ups with Luma's alone. The monitors below are PauseAI UK's; March to Freeze AI has one, "March to Freeze AI: database and jobs", at `https://marchtofreeze.ai/api/health/technical/database-and-jobs`.

A check only reads the database, so a monitor costs a few small queries. With the database down every check fails, so every monitor goes red. A technical monitor going red means something is broken. A product monitor going red means something has stopped happening, which may be a fault or may be a quiet week, so it means "have a look".

| Monitor's name               | Address, after `https://pauseai.uk`       | Bad when                                                                                                                                                                                                                     |
| ---------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Technical: database and jobs | `/api/health/technical/database-and-jobs` | The database doesn't answer; or a scheduled job is late, or has gone wrong at three scheduled times in a row                                                                                                                 |
| Technical: sending           | `/api/health/technical/sending`           | The three newest emails the site tried to send all failed; or fewer than half of the texts handed to WhatsApp between 2 hours and 3 days ago were delivered; or a letter to a politician that can be sent has waited 3 hours |
| Product: sign-ups            | `/api/health/product/sign-ups`            | No new person from CiviCRM for a day; or no new sign-up to an event on Luma for a day                                                                                                                                        |
| Product: letters written     | `/api/health/product/letters-written`     | No supporter has written to a politician for 4 days                                                                                                                                                                          |
| Product: replies             | `/api/health/product/replies`             | No politician has replied to a supporter's letter for 3 days; or a mailing or a broadcast sent days ago has had nothing back                                                                                                 |

The rules in full, each with its numbers as constants in `lib/oversight/health.ts`:

- **A job is late** when its next run was due and hasn't happened, after 15 minutes for a job that runs every 5, 45 minutes for `send-mailings`, 2 hours for `import-civicrm` and 3 hours for a nightly or a monthly one. A job that has never run isn't late. The check is of the jobs that run for the organisation whose address it's asked at, so at pauseai.uk it leaves out `import-postal-codes`, which runs for March to Freeze AI alone.
- **A job has gone wrong** when it failed or recorded a red problem at three scheduled times in a row: a run that says "Failed" or "Not working" on its job's page. A red problem means the job isn't doing its work; an amber one, such as a contact's badly formatted phone number, is left for staff to tidy and never turns this red (`docs/code-rules.md`, "Errors"). One bad run is routine, and staff get its email. Runs within a minute of each other count once, and a run tried again ("When a service fails for a while", above) counts with the tries after it, as the last of them went. Two jobs record a red problem on every run while something stays wrong, so each turns this red after 15 minutes:
  - the read of Gmail, while the letters inbox or the policy inbox has a staff account and no Gmail connected, as when Google has disconnected one;
  - the Luma import, while Luma keeps failing to register someone a form signed up. It stops trying 3 days after they signed up (`RETRY_REGISTERING_FOR`). To clear it sooner, register them on Luma by hand.
- **Email sending** leaves out an email refused for a blocked address, which was never tried.
- **Text sending** needs 50 texts in its time to say anything: a broadcast's, our answers to replies and the waiting room's all count. It also goes red if the texts' provider stops telling the site what was delivered.
- **The letters queue** is bad when the oldest supporter's letter that the letters inbox can send has waited 3 hours (`LETTERS_LATE_HOURS`), as the queue runs every 15 minutes. A letter whose politician's address is blocked waits for staff, so it doesn't count. It goes red while the letters inbox's Gmail is disconnected, at Google's daily limit, or failing.
- **Replies to supporters' letters** counts any reply from a politician's side, an automatic one too, as it came by the same route. It goes red in a recess.
- **Replies to mailings** is bad when a mailing went to 20 or more politicians, its first letter was sent 3 to 14 days ago, and no politician has replied to any of its letters. An automatic reply isn't one.
- **Replies to broadcasts** is bad when a broadcast went to 200 or more people on WhatsApp, or 2,000 or more by email, its first copy was sent 2 to 14 days ago, and nothing has come back: no reply, automatic reply or reaction. To check whether it's a real fault, reply to the broadcast from your own phone or inbox. If the monitor goes green, replies are being collected.

To set a monitor up in UptimeRobot, add an HTTP monitor with the name and address in the table, and the Discord channel as its alert contact. The monitors point only at the live site: scheduled jobs don't run on a deploy preview, so its jobs are always late.

## When production misbehaves

Where to look, before changing anything:

- **The emails staff get.** What needs a person is emailed to the staff it's for (`docs/concepts/staff-and-jobs.md`, "Notifications").
- **`/staff/admin/errors`** lists the errors on the site (`docs/concepts/staff-and-jobs.md`, "Errors").
- **`/staff/admin/scheduled-jobs`** has each job's runs ("The scheduled jobs", above).
- **`/api/health`** says what every health check found ("The health checks", above).
- **The server's log**, in Netlify ("Deploying", above).
- **A deploy that failed** says why in its log in Netlify. Two causes are a preview with no database branch left, and a branch that lacks one of main's migrations ("Deploying", above).

Reproduce a fault before shipping a fix for it (`AGENTS.md`, "A bug is reproduced before it's fixed"). Restoring the database from a backup is in `backup/README.md`, "Restore a backup".
