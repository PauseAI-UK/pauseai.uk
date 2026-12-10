#!/usr/bin/env node
// Links every source record in the database NETLIFY_DB_URL names to a
// supporter, with the site's own linking (linkSupporters in
// lib/supporters/records.server.ts), as the imports do after each run: for
// the fake data (tests/fixtures/staff-data.sql, addFixtureData in
// fresh-database.mjs), whose supporters are the linking's, not a copy of it.
//
// The site's TypeScript is loaded with jiti, as Vitest loads it: `@/` is the
// repo, and "server-only", which throws outside a server bundle, is empty.
import { createJiti } from "jiti";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const jiti = createJiti(import.meta.url, {
  alias: { "@": root, "server-only": join(root, "node_modules/server-only/empty.js") },
});

const { linkSupporters } = await jiti.import("@/lib/supporters/records.server.ts");
const { closeDb } = await jiti.import("@/lib/server/db.server.ts");
const { inOrganisation } = await jiti.import("@/lib/server/organisation.server.ts");
const { ORGANISATIONS } = await jiti.import("@/lib/organisations.ts");
try {
  // Each organisation's records make its own supporters.
  for (const organisation of ORGANISATIONS) await inOrganisation(organisation, () => linkSupporters(undefined, true));
} finally {
  await closeDb();
}
