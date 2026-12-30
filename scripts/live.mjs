#!/usr/bin/env node
// Whether a merge is on the live site, as main's commits show nothing of
// their deploys on GitHub:
//
//   npm run live                  # origin/main, as last fetched
//   npm run live -- 783           # a PR's merge, or a commit
//   npm run live -- 783 --wait    # waits until it's live, or its deploy fails
//
// It reads Netlify's public list of the site's deploys, which needs no
// token. That says whether a deploy failed and never why: the log is private
// (docs/operations.md, "Deploying"). It exits 0 when the commit is live or
// its build was skipped, 1 when its deploy failed, and 3 when it isn't live
// yet. A preview's state is among its PR's checks (gh pr checks).
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://api.netlify.com/api/v1/sites/pauseaiuk.netlify.app";
const WAIT_MINUTES = 20;

/** What the command line asks for, or undefined when it's not one this takes. */
export function parseArgs(args) {
  const [of = "origin/main", ...rest] = args.filter((arg) => arg !== "--wait");
  return rest.length > 0 || of.startsWith("-") ? undefined : { of, wait: args.includes("--wait") };
}

/** The `ignore` command of a netlify.toml's `text`, by which Netlify skips a build. */
export function ignoreCommand(text) {
  const command = /^\s*ignore = """\n([^]*?)"""/m.exec(text)?.[1];
  if (!command) throw new Error("netlify.toml has no ignore command.");
  return command;
}

/**
 * How `commit` stands. `deploys` are production's, newest first, and `live`
 * is the one the site serves, which isn't the newest after a rollback.
 * `contains(a, b)` is whether commit `a` has `b` in it, and
 * `skips(from, to)` whether Netlify skips building `to` after `from`:
 * its list calls a skipped build an error, as it does a failed one.
 */
export function standing({ commit, deploys, live, contains, skips }) {
  if (contains(live.commit_ref, commit)) {
    const since = deploys
      .filter((deploy) => deploy.published_at && contains(deploy.commit_ref, commit))
      .map((deploy) => deploy.published_at)
      .sort()[0];
    return { state: "live", since };
  }
  const at = deploys.findIndex((deploy) => deploy.commit_ref === commit);
  if (at === -1) return { state: "waiting", why: "Netlify hasn't started its deploy" };
  if (deploys[at].state === "error") {
    const built = deploys.slice(at + 1).find((deploy) => deploy.state === "ready");
    return { state: built && skips(built.commit_ref, commit) ? "skipped" : "failed" };
  }
  return {
    state: "waiting",
    why: deploys[at].state === "ready" ? "it's built, and the site serves another deploy" : "its deploy is under way",
  };
}

/** What to say of a commit, named `name`, that stands as `standing` gives. */
export function describe(name, { state, since, why }) {
  if (state === "live") return `${name} is live${since ? `, since ${since.slice(0, 16).replace("T", " ")} UTC` : ""}.`;
  if (state === "skipped")
    return `${name} changes nothing on the site, so Netlify skipped its build. It goes out with the next deploy.`;
  if (state === "failed")
    return `${name} isn't live: its deploy failed. Why is in its log, which needs a Netlify login.`;
  return `${name} isn't live yet: ${why}.`;
}

const EXITS = { live: 0, skipped: 0, failed: 1, waiting: 3 };

async function get(url) {
  const answer = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!answer.ok) throw new Error(`Netlify answered ${answer.status} for ${url}.`);
  return answer.json();
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

/** The commit `of` names: a PR's merge, by its number, or anything git knows. */
function commitOf(of) {
  if (!/^\d{1,6}$/.test(of)) return git("rev-parse", "--verify", `${of}^{commit}`);
  const merge = execFileSync("gh", ["pr", "view", of, "--json", "mergeCommit", "--jq", ".mergeCommit.oid // empty"], {
    encoding: "utf8",
  }).trim();
  if (!merge) throw new Error(`#${of} hasn't merged.`);
  return merge;
}

/** Whether commit `a` has `b` in it. */
function contains(a, b) {
  const { status, stderr } = spawnSync("git", ["merge-base", "--is-ancestor", b, a], { encoding: "utf8" });
  if (status !== 0 && status !== 1) throw new Error(stderr.trim());
  return status === 0;
}

/** Whether Netlify skips building `to` when it last built `from`, by running the command it does. */
function skips(from, to) {
  const env = { ...process.env, CACHED_COMMIT_REF: from, COMMIT_REF: to };
  return spawnSync("bash", ["-c", ignoreCommand(readFileSync("netlify.toml", "utf8"))], { env }).status === 0;
}

async function main(args) {
  const asked = parseArgs(args);
  if (!asked) {
    console.error("Usage: npm run live -- [<PR number> | <commit>] [--wait]");
    process.exit(2);
  }
  git("fetch", "--quiet", "origin", "main");
  const commit = commitOf(asked.of);
  if (!contains("origin/main", commit)) throw new Error(`${asked.of} isn't on main, so it has no deploy of its own.`);
  const name = git("log", "-1", "--format=%h (%s)", commit);
  const deadline = Date.now() + WAIT_MINUTES * 60_000;
  for (let said = ""; ;) {
    const [site, deploys] = await Promise.all([get(SITE), get(`${SITE}/deploys?production=true&per_page=100`)]);
    // A merge since the last look is a commit this checkout may not have.
    git("fetch", "--quiet", "origin", "main");
    const stands = standing({ commit, deploys, live: site.published_deploy, contains, skips });
    const words = describe(name, stands);
    if (words !== said) console.log(words);
    said = words;
    if (!asked.wait || stands.state !== "waiting" || Date.now() > deadline) process.exit(EXITS[stands.state]);
    await new Promise((done) => setTimeout(done, 15_000));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
