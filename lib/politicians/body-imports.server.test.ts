import { expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { BODIES } from "@/lib/politician-houses";
import { transaction } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { afterApplying, beforeApplying, BODY_IMPORTS, membersNow } from "./body-imports.server";

const NOW = new Date("2026-11-13T12:00:00Z");

it("reads each body's sitting members from its own site, Parliament's from both Houses", async () => {
  expect((await membersNow("parliament", NOW)).map((m) => [m.house, m.name])).toEqual([
    ["commons", "Ms Dora Dummy"],
    ["commons", "Polly Placeholder"],
    ["commons", "Mo Example"],
    ["lords", "Lord Seedling of Example"],
  ]);
  expect((await membersNow("scottish-parliament", NOW)).map((m) => m.name)).toEqual(["Morag Example"]);
  expect((await membersNow("senedd", NOW)).map((m) => m.name)).toEqual(["Gwen Example"]);
  expect((await membersNow("ni-assembly", NOW)).map((m) => m.name)).toEqual(["Aoife Example"]);
});

it("fails as the body's own service when its site refuses a list", async () => {
  server.use(
    http.get("https://data.niassembly.gov.uk/members.asmx/GetAllMemberContactDetails_JSON", () =>
      HttpResponse.text("Down", { status: 503 }),
    ),
  );
  await expect(membersNow("ni-assembly", NOW)).rejects.toMatchObject({ service: "ni-assembly", status: 503 });
});

it("has every body say why its members left: Parliament by asking, the devolved bodies that their lists don't say", async () => {
  expect((await BODY_IMPORTS.parliament.endings([7])).get(7)).toMatchObject({ status: "retired" });
  for (const body of BODIES.filter((each) => BODY_IMPORTS[each].endings !== BODY_IMPORTS.parliament.endings)) {
    expect(await BODY_IMPORTS[body].endings([7]), body).toEqual(new Map());
  }
});

describeWithDatabase("a body's own steps", () => {
  useTestDatabase();

  it("are Parliament's alone: the test MPs before, and the seats with no MP after", async () => {
    await transaction((db) => beforeApplying("parliament", db));
    expect((await afterApplying("parliament")).vacant).toHaveLength(650);
    for (const body of BODIES.filter((each) => BODY_IMPORTS[each].before === null)) {
      await transaction((db) => beforeApplying(body, db));
      expect(await afterApplying(body), body).toEqual({});
      expect(BODY_IMPORTS[body].after, body).toBeNull();
    }
    expect(BODIES.filter((each) => BODY_IMPORTS[each].before !== null)).toEqual(["parliament"]);
  });
});
