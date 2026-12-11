import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { ORGANISATIONS } from "@/lib/organisations";

// The proxy answers a request to an organisation's address from its folder
// (proxy.ts, pathInApp() in lib/site-hosts.ts), and serves /staff and /api
// as they are. A page or route anywhere else in app/ would be at no
// address: every public one is in an organisation's folder.

const APP = join(__dirname, "..", "..", "app");

/** The folders directly in `dir`. */
const folders = (dir: string) =>
  readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

it("has at the top of app/ only the sites, the staff pages and the API", () => {
  expect(folders(APP)).toEqual(["(sites)", "(staff)", "api"]);
});

it("has in app/(sites)/ only each organisation's folder, by its slug, and what the sites share", () => {
  const slugs = ORGANISATIONS.map((organisation) => organisation.slug);
  expect(folders(join(APP, "(sites)"))).toEqual(["_components", ...slugs].sort());
});
