#!/usr/bin/env node
// Makes a fresh, empty Postgres database and applies the migrations in
// netlify/database/migrations/ in order, with psql, the way Netlify does.
// For tests and local development only: Netlify applies them in production.
//
//   node scripts/fresh-database.mjs <name>   prints the new database's URL
//   ... --test-mp <email>                    and adds the test MPs, with that inbox
//
// Makes them on the server TEST_DATABASE_URL names, from the environment or
// .env.local: `db-test` in docker-compose.yml, say. Without it, it connects
// with the usual PG* variables, and without PGHOST, on this checkout's own
// server, in memory (scripts/own-postgres.mjs), which it starts if it isn't
// running. Where that can't start (no initdb on the PATH), it finds the
// local server's Unix socket: /var/run/postgresql on Debian and Ubuntu, /tmp
// on a Mac (Postgres.app, Homebrew), else it tries localhost.
import { execFileSync } from "node:child_process";
import { createCipheriv, randomBytes } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { userInfo } from "node:os";
import { checkoutPostgres, defaultHost, THROWAWAY_SETTINGS } from "./own-postgres.mjs";

// From the repo root, where every script and test runs. (Not import.meta:
// Playwright's loader, which the storyboard's fixtures import this through,
// compiles to CommonJS.)
const MIGRATIONS = join(process.cwd(), "netlify", "database", "migrations");
const TEST_MPS = JSON.parse(readFileSync(join(process.cwd(), "lib", "politicians", "test-mps.json"), "utf8"));
const FIXTURE_DATA = join(process.cwd(), "tests", "fixtures", "staff-data.sql");
const FIXTURE_DATA_LINKED = join(process.cwd(), "tests", "fixtures", "staff-data-linked.sql");
const LINK_SUPPORTERS = join(process.cwd(), "scripts", "link-supporters.mjs");

/**
 * Whether a database URL points at this machine: localhost, a Unix socket,
 * or the host LOCAL_POSTGRES_HOST names. CI's jobs that run in a container
 * reach their Postgres service by its name, `postgres`, and say so there.
 */
export function isLocal(url, env = process.env) {
  const { hostname, searchParams } = new URL(url);
  const host = searchParams.get("host") ?? hostname;
  const local = [
    "localhost",
    "127.0.0.1",
    "[::1]",
    "::1",
    ...(env.LOCAL_POSTGRES_HOST ? [env.LOCAL_POSTGRES_HOST] : []),
  ];
  return host === "" || host.startsWith("/") || local.includes(host);
}

/**
 * TEST_DATABASE_URL, from the environment or else from `envFile`. Only that
 * one line is read: the rest of .env.local (DATA_FIXTURES, say) is for the
 * dev server, not the tests.
 */
export function testServerUrl(env = process.env, envFile = ".env.local") {
  if (env.TEST_DATABASE_URL) return env.TEST_DATABASE_URL;
  if (!existsSync(envFile)) return undefined;
  const line = readFileSync(envFile, "utf8").match(/^\s*TEST_DATABASE_URL\s*=\s*(.+?)\s*$/m);
  return line?.[1].replace(/^(["'])(.*)\1$/, "$2") || undefined;
}

let warnedNoOwn = false;

/**
 * The server databaseUrl uses when TEST_DATABASE_URL doesn't name one:
 * PGHOST's; or else this checkout's own (scripts/own-postgres.mjs), started
 * if it isn't running; or, where that can't start, the local server's
 * socket (defaultHost), saying why the first time.
 *
 * @returns {{ host: string, port?: string, user?: string, own?: boolean }}
 */
export function localServer(env = process.env, own = checkoutPostgres, warn = console.warn) {
  if (env.PGHOST) return { host: env.PGHOST };
  const started = own();
  if ("env" in started)
    return { host: started.env.PGHOST, port: started.env.PGPORT, user: started.env.PGUSER, own: true };
  if (!warnedNoOwn) {
    warnedNoOwn = true;
    warn(`This checkout's own Postgres didn't start (${started.problem}), so the local server is used.`);
  }
  return { host: defaultHost(env.PGPORT) };
}

/**
 * The variables that point another checkout's scripts at this one's server:
 * main's, in the storyboard's review (scripts/storyboard.mjs,
 * scripts/serve-main.mjs), whose flows' databases this checkout makes.
 */
export function serverEnv(env = process.env, server = () => localServer(env)) {
  const url = testServerUrl(env);
  if (url) return { TEST_DATABASE_URL: url };
  const { host, port, user } = server();
  return { PGHOST: host, ...(port ? { PGPORT: port } : {}), ...(user ? { PGUSER: user } : {}) };
}

/** Where databaseUrl finds the server, as a message says it. */
export function serverSource(env = process.env, envFile = ".env.local", server = () => localServer(env)) {
  if (env.TEST_DATABASE_URL) return "TEST_DATABASE_URL in the environment";
  if (testServerUrl({}, envFile)) return `TEST_DATABASE_URL in ${envFile}`;
  if (env.PGHOST) return `PGHOST, ${env.PGHOST}`;
  const { host, own } = server();
  if (own) return `this checkout's own server, in ${host}`;
  return host === "localhost"
    ? "localhost, with no server's socket in /var/run/postgresql or /tmp"
    : `the socket in ${host}`;
}

/** What to do when no server answers at `url`, found as serverSource says. */
export function noServer(url, source = serverSource()) {
  const shown = new URL(url);
  shown.password = "";
  return [
    `No Postgres answered at ${shown} (${source}); psql's error is above.`,
    "Start Postgres, or set TEST_DATABASE_URL to a server that's running",
    '(docs/testing.md, "Where Postgres is").',
  ].join(" ");
}

/** The URL of database `name` on the configured server. */
export function databaseUrl(name) {
  const server = testServerUrl();
  if (server) {
    const url = new URL(server);
    url.pathname = `/${name}`;
    return url.toString();
  }
  const local = localServer();
  const user = local.user ?? process.env.PGUSER ?? userInfo().username;
  const password = process.env.PGPASSWORD ? `:${encodeURIComponent(process.env.PGPASSWORD)}` : "";
  const host = local.host;
  const port = local.port ?? process.env.PGPORT ?? "5432";
  return `postgresql://${encodeURIComponent(user)}${password}@localhost/${name}?host=${encodeURIComponent(host)}&port=${port}`;
}

/** Runs psql against `url`, and returns what it printed. */
function psql(url, ...args) {
  return execFileSync("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-d", url, ...args], {
    stdio: ["ignore", "pipe", "inherit"],
    encoding: "utf8",
    env: { ...process.env, PGOPTIONS: "-c client_min_messages=warning" },
  });
}

function checkName(name) {
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error(`Bad database name: ${name}`);
  return name;
}

/**
 * Migration files in the order Netlify applies them: sorted as text, so
 * numbers must be zero-padded (0001, 0002, ...).
 */
export function migrationFiles() {
  return readdirSync(MIGRATIONS)
    .filter((file) => /^\d+_[a-z0-9_-]+\.sql$/.test(file))
    .sort()
    .map((file) => join(MIGRATIONS, file));
}

export function dropDatabase(name) {
  psql(databaseUrl("postgres"), "-c", `DROP DATABASE IF EXISTS "${checkName(name)}" WITH (FORCE)`);
}

/**
 * Makes database `name` as a copy of `template`, on the same server. Postgres
 * copies the files, so it takes tens of milliseconds, however many
 * migrations there are; nothing may be connected to the template.
 */
export function copyDatabase(name, template) {
  psql(databaseUrl("postgres"), "-c", `CREATE DATABASE "${checkName(name)}" TEMPLATE "${checkName(template)}"`);
}

/**
 * In CI, gives the Postgres service the jobs share THROWAWAY_SETTINGS, as
 * this checkout's own server starts with, so a dropped database's checkpoint
 * waits on no disk: on CI's, each took seconds, and a test file's database
 * took longer than its hook may. CI's service can't be started with options,
 * so the first run that finds it otherwise sets them, and they apply from
 * the reload. Anywhere else, a server is left as it is. Returns the settings
 * it changed.
 *
 * @param {(...args: string[]) => string} [run] psql on the server's postgres database
 */
export function throwawayServer(env = process.env, run = (...args) => psql(databaseUrl("postgres"), ...args)) {
  if (env.CI !== "true") return [];
  const names = Object.keys(THROWAWAY_SETTINGS);
  const now = new Map(
    run("-At", "-F", "\t", "-c", `SELECT name, setting FROM pg_settings WHERE name IN ('${names.join("', '")}')`)
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split("\t")),
  );
  const changed = names.filter((name) => now.get(name) !== THROWAWAY_SETTINGS[name]);
  if (changed.length)
    run(
      ...changed.flatMap((name) => ["-c", `ALTER SYSTEM SET ${name} = ${THROWAWAY_SETTINGS[name]}`]),
      "-c",
      "SELECT pg_reload_conf()",
    );
  return changed;
}

/**
 * Stops Postgres analysing database `name`'s tables and materialized views
 * in the background, in it and every copy made from it, so a test's queries
 * are always priced as on a database never analysed, as the query-cost check
 * means (tests/query-costs.ts). Autovacuum analyses a table once enough of
 * its rows change, a minute or more after, so in a slow run it could catch
 * a test part-way: some tables analysed and the rest not, which Postgres
 * prices a hundred times higher than either, over the check's limit.
 */
export function withoutAutovacuum(name) {
  runSql(
    name,
    `DO $$
     DECLARE r record;
     BEGIN
       FOR r IN SELECT c.oid::regclass AS relation, c.relkind FROM pg_class c
                  JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE c.relkind IN ('r', 'm') AND n.nspname = 'public'
       LOOP
         EXECUTE format('ALTER %s %s SET (autovacuum_enabled = false)',
           CASE r.relkind WHEN 'm' THEN 'MATERIALIZED VIEW' ELSE 'TABLE' END, r.relation);
       END LOOP;
     END $$`,
  );
}

/** Runs `sql` in database `name`, and returns the rows it printed, one per line, tab-separated. */
export function runSql(name, sql) {
  return psql(databaseUrl(checkName(name)), "-At", "-F", "\t", "-c", sql)
    .split("\n")
    .filter((line) => line !== "");
}

/** The names of the databases on the server that start with `prefix`. */
export function databaseNames(prefix) {
  return runSql("postgres", `SELECT datname FROM pg_database WHERE datname LIKE '${checkName(prefix)}%' ORDER BY 1`);
}

/**
 * How production's database sorts and compares text: Postgres's builtin
 * C.UTF-8, by code point, capitals before lowercase and accented letters
 * after z (docs/development.md, "Collation"). Every database made here has
 * it, whatever the server's own default, so a sort in a test, the
 * storyboard or dev comes out as it does live. From template0, as a
 * database with a locale of its own must be.
 */
const PRODUCTION_LOCALE =
  "TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8' LOCALE 'C.UTF-8'";

/**
 * `singleTransaction` wraps each file in a transaction, as Netlify may: the
 * migrations must work either way.
 */
export function freshDatabase(name, { singleTransaction = false, upTo } = {}) {
  return resetDatabase(databaseUrl(name), { singleTransaction, upTo });
}

/**
 * Drops and recreates the database `url` names, on the server it names, and
 * applies the migrations: all of them, or with `upTo` ("0012"), only those
 * up to that number, for a test of what the next one does to a database
 * that's been in use. Returns `url`.
 */
export function resetDatabase(url, { singleTransaction = false, upTo } = {}) {
  const target = new URL(url);
  const name = checkName(decodeURIComponent(target.pathname.slice(1)));
  // The same server, its "postgres" database, to drop and create from.
  const server = new URL(url);
  server.pathname = "/postgres";
  try {
    psql(server.toString(), "-c", `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  } catch (cause) {
    throw new Error(noServer(server.toString()), { cause });
  }
  psql(server.toString(), "-c", `CREATE DATABASE "${name}" ${PRODUCTION_LOCALE}`);
  // One psql for every file, in order, stopping at the first error: a
  // process each would make a fresh database slower with every migration,
  // and much slower on a loaded machine. No migration sets anything for its
  // session, so the files share one as they would each have their own.
  const files = migrationFiles().filter((file) => upTo === undefined || basename(file).slice(0, upTo.length) <= upTo);
  psql(
    url,
    ...files.flatMap((file) => (singleTransaction ? ["-c", "BEGIN", "-f", file, "-c", "COMMIT"] : ["-f", file])),
  );
  return url;
}

/**
 * Adds just the test MPs (lib/politicians/test-mps.json), with their statuses, as the
 * nightly sync would, for a database that needs no real MPs.
 */
export function addTestMps(url, email) {
  // SQL string literals: psql -c doesn't substitute variables.
  const literal = (value) => `'${String(value).replace(/'/g, "''")}'`;
  const sql = TEST_MPS.map((mp) => [
    `WITH person AS (INSERT INTO notable_people (kind, name, salutation, email) VALUES ('politician', ${[mp.name, mp.salutation].map(literal).join(", ")}, ${mp.noEmail ? "NULL" : literal(mp.email ?? email)}) RETURNING id)
     INSERT INTO politicians (id, house, constituency, is_test, test_postcode) SELECT id, 'commons', ${literal(mp.constituency)}, true, ${literal(mp.postcode)} FROM person;`,
    ...Object.entries(mp.statuses).map(
      ([ask, status]) =>
        `INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, updated_by) SELECT p.id, a.slug, a.kind, ${literal(status)}, 'sync' FROM politicians p, asks a WHERE p.test_postcode = ${literal(mp.postcode)} AND a.slug = ${literal(ask)};`,
    ),
  ]).flat();
  psql(url, "-c", sql.join("\n"));
}

/**
 * Gives the migrations' admin account the supporters permission too, so a
 * local database opens every staff page to it, and puts it on All for the
 * parts with notifications that permission opens, as the migrations would
 * have had it had the permission then. Live databases keep the migration's
 * admin alone. And forgets the pages a migration marked it as having seen,
 * so it starts as a new account does, with only pages that have just gone
 * live marked new.
 */
export function giveAdminSupporters(url) {
  psql(
    url,
    "-c",
    `UPDATE staff_accounts SET permissions = '{admin,supporters}' WHERE email = 'admin@pauseai.uk';
     INSERT INTO deals_with (email, part) VALUES ('admin@pauseai.uk', 'supporters/broadcasts'),
       ('admin@pauseai.uk', 'supporters/waiting-room'), ('admin@pauseai.uk', 'supporters/campaigns')
       ON CONFLICT DO NOTHING;
     DELETE FROM staff_nav_seen WHERE email = 'admin@pauseai.uk'`,
  );
}

/**
 * Adds the fake supporters (tests/fixtures/staff-data.sql): Luma guests and
 * contacts, letters to the test MPs, an opt-out; then links them to
 * supporters with the site's own linking (scripts/link-supporters.mjs), and
 * adds what's found by a supporter (staff-data-linked.sql). For a
 * development database with DATA_FIXTURES=1, after addTestMps.
 */
export function addFixtureData(url) {
  psql(url, "-1", "-f", FIXTURE_DATA);
  execFileSync("node", [LINK_SUPPORTERS], {
    env: { ...process.env, NETLIFY_DB_URL: url },
    stdio: ["ignore", "ignore", "inherit"],
  });
  psql(url, "-1", "-f", FIXTURE_DATA_LINKED);
}

/** The mailbox broadcasts go from and their replies come to (BROADCAST_SENDER in lib/broadcasts/broadcasts.ts). */
const BROADCAST_MAILBOX = "hello@pauseai.uk";

/**
 * Connects the fake Gmail of the broadcasts' mailbox, so answers to the fake
 * data's replies go from it, as they would once the real one is connected.
 */
export function connectBroadcastMailbox(url, key) {
  connectLettersInbox(url, BROADCAST_MAILBOX, key, "PauseAI UK");
}

/**
 * Connects the fake Gmail of `email`, the letters inbox of a fixture build
 * (LETTERS_INBOX), as someone logged in as it would on /staff/me: a staff
 * account holding the fixture's refresh token for it, encrypted with `key`
 * (GMAIL_TOKEN_KEY) as lib/email/gmail-tokens.server.ts does, read from the fake
 * mailbox's first history ID, under the name `name`.
 */
export function connectLettersInbox(url, email, key, name = "Letters") {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "base64"), iv);
  const sealed = Buffer.concat([cipher.update(`fixture-refresh:${email}`, "utf8"), cipher.final()]);
  const token = Buffer.concat([iv, sealed, cipher.getAuthTag()]).toString("hex");
  psql(
    url,
    "-c",
    `INSERT INTO staff_accounts (email, added_by, gmail_token, gmail_connected_at, gmail_history_id, gmail_name)
     VALUES ('${email}', 'migration', '\\x${token}', now(), '1000', '${name}')`,
  );
}

//   node scripts/fresh-database.mjs <name> [--test-mp <email>]
if (basename(process.argv[1] ?? "") === "fresh-database.mjs") {
  const url = freshDatabase(process.argv[2] ?? "pauseai_dev");
  const testMp = process.argv.indexOf("--test-mp");
  if (testMp !== -1) addTestMps(url, process.argv[testMp + 1]);
  console.log(url);
}
