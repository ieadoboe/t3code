# Life, Money and Factory: product spec

Status: approved designs, build in progress
Owner: Isaac
Updated: 2026-12-01
Design source of truth: Paper file "T3 Fork: Life and Factory", page Screens v2

## Summary

This fork of T3 Code is one app for both halves of Isaac's day. A full page, opened from the
sidebar footer like Issues and Pull requests, has a segmented control with three tabs: **Life**,
**Money** and **Factory**. The master chat stays in the right panel beside every tab.

Coach stays the system of record for tasks and money. GitHub stays the store for code issues.

## Decisions

| Area         | Decision                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| Entry point  | A full page opened from the sidebar footer. No new top header.                                                |
| Tabs         | Life, Money, Factory, as T3's segmented control.                                                              |
| Master chat  | The server's coordinator thread, pinned first in the sidebar and shown in the right panel. See Master chat.   |
| Vocabulary   | "Projects", never "areas".                                                                                    |
| Status       | Plain words ("Answer", "Approve", "Review", "Working"), never coloured dots.                                  |
| Usage        | Subscription limit bars, never dollars.                                                                       |
| Agent model  | Sonnet by default. A stronger model only for money, auth, returns, personal data, migrations or architecture. |
| Calendar     | None anywhere in the app.                                                                                     |
| Visual rules | T3's tokens and components only. No coloured left-edge stripes. No counts strips.                             |

## Sidebar

Two levels, built on T3's existing sidebar.

- **Level 1:** Master chat first, then **Waiting** (threads stopped on Isaac across all projects,
  each saying what to do: Answer, Approve or Review), then **Working** (threads agents are running
  across all projects), then the project list. A project row shows one number, the threads waiting
  on Isaac, only when above zero.
- **Level 2:** selecting a project opens its threads under Waiting, Working and Settled, with Back to
  Projects, the repository, "New thread in <project>", and links to its issues, pull requests and
  Life tasks.
- T3's own grouping setting (by repository, by path, separate) keeps working. Level 1 is the fork's
  default.

## Life tab

A monthly task table you edit in place.

- Columns: Task, Project, Due. No status column.
- Groups: Open in <month>, Carried over from <previous month> (collapsed by default), Done in
  <month>.
- Project is a dropdown: pick a project with its GitHub repository, or link a repository. The chat
  can set it too, shown as "by chat" with Undo.
- A month switcher; "This month" appears only when viewing another month.
- Data: Coach tasks.

## Money tab

Monthly tables you edit in place, written to Coach.

- Tables: Income, Bills and fixed payments, Other spending, each with a total.
- Header: month switcher, Month and Year, and In, Out and Left over.
- Balance row with the last recorded chequing balance and Update balance.
- First use of a month suggests bills from Coach's bill list.
- Year view: one row per month.
- Corrections are reversing entries in Coach, so history stays.

## Factory tab

- **Portfolio:** agent count and open issue count, subscription limit bars, then each project with its
  agents (status in words) and queued issues, and Next up, oldest first.
- **Project page:** issues for the project with Start agent (model picker, Sonnet by default).
- CI shows only when it fails or can't be read.

## Master chat

The Master chat is the coordinator for all of Isaac's work. The server owns it: every server has exactly one, so the browser, desktop and phone open the same thread.

- **Identity.** A project with the fixed id `master-chat-project` holds a thread with the fixed id `master-chat`. `POST /api/fork/master-chat` creates both if missing (idempotent, needs an authenticated session) and the clients call it when the sidebar row finds no thread. The localStorage key is no longer used.
- **Own place.** A dedicated system project, not a flag on the thread. A flag would need changes in T3's thread and sidebar code and would still leave the thread under "No project". A project gives it a workspace folder (`<server data>/master-chat`), a default model and a clean exclusion rule: the fork's sidebar, Life project picker and Factory lists skip `master-chat-project`. The header and the empty-thread headline read "Master chat".
- **Standing instructions.** The server appends them to the thread's system prompt every turn through the adapter's append-system-prompt path (`serverPrompt` on the open-session input, `ClaudeAdapterV2`). They are a server setting with a default text, editable in Settings under Labs, Coordinator.
- **Autonomy.** A server setting: `ask_first`, `act_ask_irreversible` (default) or `full`. Under the default the Master chat asks before it pushes, deploys, deletes, records any money entry or sends anything outside.
- **Live view.** Each turn the prompt carries a bounded snapshot: up to 12 projects, up to 20 threads waiting on Isaac and 20 working. Inbox items join it when the Inbox is real data.
- **Home.** The app opens on the Master chat; "New thread" stays the explicit path for work threads. If the server can't provide it, the app falls back to a draft in the most recent project.
- **Launch contract.** A thread the Master chat starts must name its destination: `projectId` of an existing project, or `scratch: true` for a loose task. A launch aimed at the Master chat's own project is refused with that instruction, in the MCP tool and in the launch service.
- **Model.** The Master chat's composer always shows the thread's own model; a draft or last-used model never seeds it (`threadHasStarted`), because the first send would otherwise rewrite the thread's model.
- **Quick chats.** A settled No project chat idle for 24 hours is archived by a server sweep (every 15 minutes, `fork/idleChatArchive.ts`). It stays searchable and can be reopened, which restarts its day. The sweep skips the Master chat, project threads, pinned, snoozed and delegated threads, and anything working or waiting on the user.
- **Life and Money tools.** Not built yet. The prompt says so, so the chat never guesses figures. They arrive as MCP tools added to this thread only, next to the `t3-code` tools.
- **Model.** New Claude threads default to Sonnet 5.5 through a one-line override of `DEFAULT_MODEL_BY_PROVIDER` in `packages/contracts/src/model.ts`. Any thread can still pick another model.

### Standing rules

A server-level text appended to every agent thread in every project, the Master chat included (its instructions stack on top). Default: Isaac's hard rule to recommend what is healthiest in the long run, never the easy way out, plus its operating meaning: lead with the long-term-right option even when larger, never rank by effort or usage limits, design related pieces as one thing before building. Editable in Settings next to the Master chat instructions. Only Claude threads receive it; other providers have no append-prompt path wired.

## Inbox

Holds only things that have no thread yet. Threads waiting on Isaac live in the sidebar's Waiting.

- New issues to triage, newest first, with project, number, where they came from, age and one line.
  Actions: Start agent (main), Queue, Close. An issue with no project shows the Set project dropdown.
- Money alerts, such as a stale balance before a bill is due.
- Filters: All, Issues, Money. Items leave the Inbox once triaged.

## Defaults Isaac can reverse

These were taken by default because they had no answer yet.

1. Todos and issues are GitHub Issues in `ieadoboe/factory-hub`, one label per project.
2. The coordinator proposes and waits for Isaac's yes before starting an agent.
3. Money tables write to Coach. Corrections are reversing entries, and history is kept.
4. The chat has no calendar tools.

## Build plan

Each phase ends with something Isaac tests in the running app.

| Phase                | Delivers                                                                                                                                                                                           | Verified by                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A. Shell and UI      | Two-level sidebar; the Life, Money, Factory page with the master chat; Factory views from T3's own data; the Inbox sheet; Life and Money tables on fake sample data behind a typed data interface. | Typecheck, lint and tests for touched files; each screen screenshotted next to its Paper board. |
| B. Coach adapter     | Coach service token held as a T3 secret; Life and Money read from Coach; writes as Coach tools with reversing corrections.                                                                         | Isaac runs one real day of tasks and one month of money from the app.                           |
| C. Issues and agents | factory-hub labels per project; Inbox triage wired to queue and start agents; coordinator proposals.                                                                                               | Three issues triaged and finished by agents from the Inbox.                                     |
| D. Polish            | Year view data, phone layout, shortcuts, undo toasts and transitions.                                                                                                                              | Walk-through on desktop and phone.                                                              |

## Replacing Coach (option A)

Decided 2026-12-01: everything moves into this app, and Coach's repository and hosting are retired at the end. Dropped: calendar and time blocks, leads, outreach, invoices, journal, the activity log screen and invoice details.

### Where the data lives

This subsection assumes everything runs on the Mac. If a Railway hosting option is picked, it is replaced.

Verified in T3's code: the server keeps its state in SQLite through Node's built-in `node:sqlite`, in `statev2.sqlite` under the server's data folder (`~/.t3/userdata` for the installed app). The file isn't encrypted by the app. Coach today keeps everything in PostgreSQL on Railway, with a nightly `pg_dump` encrypted with `age` and uploaded to Cloudflare R2 for 30 days.

What that means for money data:

- **Storage:** a separate `money.sqlite` file in the same data folder, owned by a fork service. Keeping it out of `statev2.sqlite` keeps upstream migrations away from money tables and makes it easy to back up and restore alone.
- **Encryption at rest:** the app doesn't encrypt the file. FileVault on the Mac protects it on disk (assumed on; Isaac to confirm). The backups are encrypted.
- **Backups:** reuse Coach's arrangement: an `age`-encrypted copy uploaded to R2, nightly and after each import, kept 30 days, with a restore test before real data lands.
- **When the Mac is off:** nothing is reachable, from the phone or anywhere. Coach on Railway is always on. This is the main trade-off of option A.
- **Phone:** through T3's own remote access (T3 Connect tunnel or Tailscale) while the Mac is on.

### Data model (from Coach's schema)

| Coach table                                                                                       | In the fork                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core_task`                                                                                       | Moves as is (title, project, due, done, repeat).                                                                                                                                |
| `core_incomeentry`, `core_expenseentry`                                                           | One `money_entry` table (kind, date, amount and currency in cents, CAD cents, category, project, account, note, `reverses_id`). Append-only: corrections are reversing entries. |
| `coach_bill`, `coach_income_source`, `coach_bucket`                                               | Bills and income sources move; buckets simplify to a planned amount per category per month.                                                                                     |
| `coach_payday`, `coach_payday_item`                                                               | Move as is; the chat runs the checklist.                                                                                                                                        |
| `core_account`, `core_balancesnapshot`, `coach_debt`, `coach_account_type`                        | Move as is.                                                                                                                                                                     |
| `core_importedtransaction`, `coach_transaction_match`, `coach_bucket_rule`                        | Move; they drive bank import and matching.                                                                                                                                      |
| `coach_category`, `coach_area`, `coach_currency`, `core_settings` (region, tax)                   | Move.                                                                                                                                                                           |
| `core_planchangeproposal`, `core_stream`, `core_milestone`                                        | Move; proposals land in the Inbox.                                                                                                                                              |
| `core_timeentry`                                                                                  | Dropped.                                                                                                                                                                        |
| `core_auditlog`                                                                                   | Kept as an edit history table (who, what, when, before and after) with no screen.                                                                                               |
| Leads, touches, invoices, journal, calendar blocks, Google account, auth, push, jobs, rate limits | Dropped. T3's own pairing replaces Coach's login.                                                                                                                               |

### The chat's tools

A Life and Money tool set replaces Coach's MCP server: add, complete and move tasks; log, reverse and categorize entries; import a bank file; run and confirm a payday; update a balance; propose and answer plan changes; read the month and the brief. Only the master chat gets these tools. Coding agents never do, so an agent working in a repository can't touch money.

### Migration

1. One read-only export from Coach (the existing `pg_dump`, restored locally).
2. An import script into `money.sqlite`, run as a dry run first.
3. A reconciliation check: entry counts and totals per month and per account must match Coach to the cent, plus open bills, debts and the latest balances.
4. Only then a real import.

### Backups first

Automatic encrypted backups and one tested restore must work before any real data lands.

### Parallel run and cutover

Run both for at least one full month (December), checking that the month tables and Coach agree. Cutover checklist: reconciliation passes, backups restore, every kept feature has been used for real, and Isaac says yes. Only then is Coach archived and its hosting stopped. Nothing is deleted before that.

### Build order

| Milestone                       | Delivers                                                        | Relative size |
| ------------------------------- | --------------------------------------------------------------- | ------------- |
| 1. Money store and backups      | `money.sqlite`, edit history, encrypted backup and restore test | M             |
| 2. Bank import through the chat | CSV upload, matching, "from import" rows, the one question      | L             |
| 3. Month tables on real data    | Income, bills with paid marker and planned, spending, left over | M             |
| 4. Chat capture                 | Life and Money tools in the master chat                         | M             |
| 5. Migration from Coach         | Export, dry run, reconciliation                                 | M             |
| 6. Paydays and tax set-aside    | Chat-run checklist, set-aside row                               | S             |
| 7. Year, accounts and debts     | Year table, balances, debts                                     | S             |
| 8. Inbox items                  | Overdue bills, stale balance, plan proposals                    | S             |
| 9. Cutover                      | Checklist, archive Coach                                        | S             |

Milestones 1 to 4 are what Isaac uses through December.

### Decisions, 2026-12-01

- Time logging is dropped. The weekly review is kept, as a master chat answer.
- Backups go to iCloud Drive.
- Coach's PIN login is dropped. Gmail integration means Sign in with Google, and the master chat can read Gmail too (Isaac, 2026-12-01). Read-only.
- Hosting confirmed: the whole fork runs on Isaac's Railway for the master chat, Life, Money and the Inbox, with the Mac connected as the second machine for coding agents. Login is Sign in with Google; the master chat can read Gmail (read-only).

### Hosting design: the fork on Railway (confirmed 2026-12-01)

Verified: T3 runs headless, one app connects to several environments, and each environment issues its own scoped sessions from one-time pairing tokens. T3 has no user login beyond pairing (its OAuth is for MCP clients), so on a public address pairing would be the only gate. The Claude driver accepts `CLAUDE_CODE_OAUTH_TOKEN`, the token `claude setup-token` prints. Coach's Railway project has a web service, PostgreSQL and a nightly backup cron (encrypted to R2), with no volume.

**Shape (assumed workable, not yet tried on Railway):**

- One Railway service runs the fork's T3 server and web app, with a volume mounted as T3's data folder for `statev2.sqlite`.
- Life and Money data stays in Coach's existing PostgreSQL (recommended): records need no copy, Railway backs it up, and the existing backup cron keeps working. The fork's money module reads and writes it; Coach's web service is stopped at cutover and the database stays.
- Google sign-in restricted to Isaac's one account sits in front of the service as a small auth proxy (for example oauth2-proxy as a second service). Pairing still runs behind it, so a stolen pairing link alone isn't enough. Risk: T3's phone app may not handle the proxy's Google sign-in; test before relying on it.

**Agents:** start hybrid. The Railway environment is always on and holds the master chat, Life, Money, the Inbox and phone access. The Mac stays connected as a second environment for coding agents that need local repositories and worktrees. Running agents on Railway later needs the repositories cloned onto the volume, GitHub access in the container and the Claude token; that's a later step.

**Backups:** nightly, encrypted with `age` to R2: Coach's PostgreSQL dump (as today) plus a copy of T3's SQLite from the volume. The Mac copies the newest of each into iCloud Drive. A restore is tested before cutover.

**Isaac does himself (credentials):** create the Google OAuth client, add the secrets in Railway, run `claude setup-token` and store the token in Railway, and approve each Railway change.

**Cost (estimate, unverified):** roughly 10 to 25 USD a month more on Railway for an always-on T3 server with a volume and the proxy; more if agents run there.

**Revised build order**

| Milestone                                  | Delivers                                                                                                    | Size |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ---- |
| 1. Deploy                                  | Fork T3 on Railway, volume, Google sign-in proxy, pairing                                                   | M    |
| 2. Hybrid                                  | Mac joined as a second environment; master chat on Railway with the Claude token                            | S    |
| 3. Backups                                 | T3 SQLite and PostgreSQL to R2, Mac copy to iCloud Drive, restore test                                      | S    |
| 4. Money on Coach's data                   | Money module over Coach's PostgreSQL; month tables on real data                                             | M    |
| 5. Bank import through the chat            | CSV, matching, "from import" rows, the one question                                                         | L    |
| 6. Chat capture                            | Life and Money tools for the master chat only                                                               | M    |
| 7. Paydays and tax set-aside               | Chat-run checklist                                                                                          | S    |
| 8. Year, accounts and debts; weekly review | Year table, balances, debts; review as a chat answer                                                        | S    |
| 9. Inbox items                             | Overdue bills, stale balance, plan proposals                                                                | S    |
| 9b. Gmail for the master chat              | Read-only Gmail tools: find bills, payment confirmations and bank alerts and propose entries or Inbox items | M    |
| 10. Cutover                                | Parallel run passes, Coach's web service stopped on Isaac's yes, database kept                              | S    |

### Gmail through a connector

- Claude threads run Claude Code, which loads the claude.ai connectors of the signed-in account, Gmail included. Using that connector avoids the 7-day re-approval of a personal Google app in Testing.
- Decided 2026-12-01: every thread keeps Isaac's claude.ai connectors, as in normal T3. There is no rule limiting them to the master chat; a restriction to project-less threads was built and reverted.
- To test on the Railway server: whether claude.ai connectors load when Claude is signed in with a `claude setup-token` token.

### Risks and open questions

- Risk: a public address for an app that can run commands; mitigated by the Google sign-in proxy plus pairing.
- Risk: a bad import corrupts months of data; covered by dry runs, reconciliation and backups.
- Risk (assumed, to verify with Google's current rules): reading Gmail is a restricted Google permission. A personal app left in testing mode works for Isaac alone, but its sign-in may expire every 7 days; publishing it needs Google's security review. An existing Gmail MCP server for the master chat may avoid both; to be investigated.
- Open: confirm FileVault is on.

## Risks

| Risk                                           | Response                                                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| Upstream T3 changes conflict with fork changes | Keep fork code in its own folders and routes, and merge upstream every week. |
| A money write goes wrong                       | Coach's append-only records, reversing entries and audit log.                |
| Exposing Coach to a second client              | A dedicated, revocable service token with its own audit tag.                 |
| Too many agents collide on files               | A worktree per agent and a limit per project.                                |
