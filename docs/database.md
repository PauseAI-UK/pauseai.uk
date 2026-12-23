# Database

The rules for the database: what the schema states, how each
organisation's rows are kept apart, and how fast a query has to be. Read
it before writing a query or a migration. How to add a migration is in
`docs/development.md` ("Adding a migration").

## SQL

Every rule that can be stated in the schema is stated there, so nothing has
to clean up after bad rows.

- **Constrain everything.** Every reference to another row is a foreign key
  with the `ON DELETE` rule that fits. A fixed set of values is `text` with
  a `CHECK (… IN (…))` list, not an enum type. A rule between columns is a
  `CHECK` too: `(status = 'failed') = (error IS NOT NULL)`. A row that
  points at one of several tables has a nullable foreign key column for
  each and `CHECK (num_nonnulls(…) = 1)`, not a `(source, source_id)` pair
  of text. A `CHECK` depends only on the row's own columns, never `now()`
  or another table.
- **Addresses are lowercased in the row** when our own code writes them
  (`CHECK (address = lower(address))`), so equality is plain `=`.
- **History tables are insert-only** (`audit_log`, `email_problems`,
  `letter_events`). The current state is derived from them, or kept in a
  second table written in the same transaction (`email_blocks`).
- **Names sort in English order**: `ORDER BY n.name COLLATE english`. The
  database's collation, `C.UTF-8`, puts capitals before lower case and
  accented letters after z. Views use the name columns, so Postgres won't
  change their collation, and each sort says it instead, in the query or
  in a sortable list's map of columns. `tests/checks/name-sorts.test.ts`
  fails on one that doesn't. A list sorted in TypeScript compares text
  with `Intl.Collator(STAFF_WORDS_LOCALE)` (`lib/staff-vocabulary.ts`),
  not `<`, which the check can't see.

### Each organisation's rows

The site serves more than one organisation from one database. Every row
belongs to one, by its `org_id`, and Postgres's row-level security limits
each query to its organisation's rows.

- **Every query is one organisation's.** `query()` and `transaction()` in
  `lib/server/db.server.ts` run each transaction as the organisation whose
  address the request was made to, under the role the policies apply to,
  `site_queries`. Work outside a request, such as a job's run or a
  webhook's call, is given its own with `inOrganisation()`, and without
  one `db.server.ts` throws before sending anything. Unit tests run as
  PauseAI UK unless they say otherwise.
- **A new table gets the column, its default and its policy**, and
  `tests/checks/database.test.ts` fails until it has them. Inserts don't
  name `org_id`, as the default fills in the transaction's organisation.
  The exceptions are `organisations`, and the person (`staff_accounts`).
  `errors_seen`'s `org_id` may be null, for an error that's every
  organisation's.
- **Keys are unique within an organisation.** A unique key on a typed value
  or an outside service's id, and a foreign key, includes `org_id`, as its
  last column, and an upsert names it: `ON CONFLICT (email, org_id)`.
- **A view is `security_invoker`**, so the policies apply through it. A
  materialised view can't have a policy, so `supporters_list_all` keeps
  every organisation's rows, and the site reads them through the view
  `supporters_list`, which keeps the transaction's.
- **An index on a worked-out value**, such as `lower(email)`, isn't used for
  a query a policy limits, as Postgres won't run the function before the
  policy. Look rows up by a column Postgres fills in
  (`GENERATED ALWAYS AS (lower(email)) STORED`), with a plain index, in a
  view as much as in a query.
- **A migration that inserts rows names the organisation**, as none is set
  while migrations run, and they run as the owner, whom the policies don't
  limit.
- **`queryAsOwner()`** sees every organisation's rows, for tests' and
  scripts' housekeeping. `tests/checks/database.test.ts` fails on it in
  the site's code.

### How fast a query has to be

Most tables here stay small (staff accounts, import state, a few hundred
MPs), and most queries look rows up by a key that's already indexed. Those
need no thought. Two kinds of query do need it, and get it when they're
written:

- **One a page runs on every view, over a table that keeps growing**
  (`audit_log`, `letters`, `luma_guests`, `supporters`, `import_runs`). It
  reads only the rows it shows: an index on what it filters by, or a
  `LIMIT`. A field inside `jsonb` details gets an expression index, partial
  to the rows it applies to. The index is written exactly as the query
  writes the expression, casts included, or Postgres won't use it
  (`audit_log_status_sets`, for a politician's history).
- **One that builds a row for each of many things from several sources** (a
  list of supporters, each with their name, emails, counts and latest
  activity). It groups each source once and joins the results, rather than
  running a subquery per column for every row (`supporters_summary`). A list
  sorted or filtered by a value such a query works out can't use an index on
  that value. So keep the query's rows (a materialized view, as
  `supporters_list_all`) and read the kept rows. And take the page's rows
  before building their columns, or the columns are built for every row the
  sort reads.

For either, check it before calling it done, on a database filled to about
the size the real data will reach in a year:

```bash
npm run query-costs -- --full-size lib/politicians   # the tests that run the query
```

It lists each statement over 50 ms, with its plan. Tests written for an
empty database fail there, but their queries still run. A query should
read an index rather than scan the whole table, and take milliseconds. A
new table that keeps growing, or a new kind of row a page looks up by its
details, gets rows in the fill (`scripts/query-costs-full-size.sql`).

Also look at the planner's cost on a fresh, never-analysed database, which
is what the tests' databases are. Above a cost of 100,000
(`jit_above_cost`), Postgres compiles the query first where it has JIT, as
CI's image does. Compiling can take seconds for a query that runs in
milliseconds. The dev container's Postgres has no JIT, so a query too
costly for CI still passes there, and the cost is the only warning.

So the node tests price every query they run, and a test that runs one
over the threshold fails, naming it (`tests/query-costs.ts`). The
storyboard's pages run their queries in the site's own server, out of the
tests' sight, and `npm run query-costs -- --storyboard` lists theirs. Run
it when a flow is slow or times out in CI and passes here, or before
pushing a change to a query a page runs that no test does.

The symptom is a test that times out in CI and passes in the dev container
in milliseconds. The fix is a query the planner prices lower, not turning
JIT off. Postgres prices views of views of unions in the millions, however
few rows they hold. What brings the cost under the threshold:

- Grouping each source once and joining, not a subquery per row:
  `supporters_summary`, the newest email in `supporters_list`, and first
  seen for every supporter (`refreshSupporterFacts()`).
- Building a page's columns after taking its rows, and counting apart from
  the page (`listSupporters()`).
- For a few rows worked out from the views, a PL/pgSQL function that looks
  each up by ID in a loop, declared with a small `ROWS`, so the outer query
  is planned as if there are few (`supporters_added()`).
- Finding whose an address is from `supporter_links.matched_value`, which
  has an index, and their name from `supporters_list`, not from
  `supporter_identity`, the union of every source (the blocked emails'
  `BLOCK_SUPPORTERS`).

Before each migration, `migrate()` (`scripts/db-migrate.mjs`) analyses
every table Postgres hasn't analysed yet, as autovacuum has analysed a live
database's tables, so a migration that builds a view over the tables is
planned as production plans it.

Beyond that, no speculative indexes. An index costs every write to its
table, and is easy to add later, when a query that's actually used turns
out slow.
