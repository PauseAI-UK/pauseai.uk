import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { addRow, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { stripsOf, sweepNotifications } from "@/lib/email/notify.server";
import { importHeld } from "./import-notifications.server";
import { notifications } from "@/tests/notifications";
import { NEWER_RUN, NIGHTLY } from "@/lib/import-runs";
import type { PoliticianImport } from "@/lib/import-run-types";
import {
  NI_ASSEMBLY,
  PARLIAMENT_MEMBERS,
  SCOTTISH_PARLIAMENT,
  SENEDD_MEMBERS,
} from "@/lib/server/fixtures/politician-lists";
import { registerProblemKeeper } from "@/lib/server/problems.server";
import { query } from "@/lib/server/db.server";
import { listRuns } from "@/lib/server/import-run-lists.server";
import { editPoliticianDetails } from "./edits.server";
import { decideHeldImport, importPoliticians, isPoliticianImport } from "./imports.server";
import { politicianProblems, politiciansCopy } from "./copy";
import { importRunsCopy } from "@/lib/import-runs-copy";
import { publicText, type ReportedProblem } from "@/lib/problems";

const JO = "jo@pauseai.uk";

const runs = (job: PoliticianImport["job"]) => listRuns(job) as Promise<PoliticianImport[]>;

const people = () =>
  query<{
    name: string;
    house: string;
    officialId: number | null;
    email: string | null;
    salutation: string;
    toCheck: boolean;
    status: string;
    constituency: string | null;
    party: string;
    country: string | null;
  }>(
    `SELECT n.name, p.house, p.official_id AS "officialId", n.email, n.salutation, n.salutation_to_check AS "toCheck",
       n.status, p.constituency, p.party, p.country
     FROM notable_people n JOIN politicians p ON p.id = n.id WHERE NOT p.is_test ORDER BY n.name`,
  );

const addresses = () =>
  query<{ name: string; address: string }>(
    `SELECT n.name, a.address FROM politician_addresses a JOIN notable_people n ON n.id = a.notable_person_id
     WHERE a.source = 'parliament' ORDER BY n.name, a.address`,
  );

/** An MP as Parliament lists them, with whichever addresses a test gives. */
type Member = Omit<(typeof PARLIAMENT_MEMBERS.Commons.Members.Member)[number], "Addresses"> & {
  Addresses: { Address: object | object[] };
};

/** Parliament lists these MPs, and the fixture's Lords. */
function commonsHas(members: Member[]) {
  server.use(
    http.get(
      "https://data.parliament.uk/membersdataplatform/services/mnis/members/query/:query/Addresses/",
      ({ params }) =>
        String(params.query).startsWith("house=Commons")
          ? HttpResponse.json({ Members: { Member: members } })
          : HttpResponse.json(PARLIAMENT_MEMBERS.Lords),
    ),
  );
}

const [DORA, POLLY, MO] = PARLIAMENT_MEMBERS.Commons.Members.Member;

/** A member's address at Parliament, with `email`. */
const address = (Email: string | null) => ({ "@Type_Id": "1", IsPreferred: "True", Address1: null, Email });

/** A member as the Senedd's XML lists them, with no party, email or photo. */
const memberOfSenedd = (id: number, name: string) =>
  `<councillor><councillorid>${id}</councillorid><fullusername>${name} MS</fullusername><politicalpartytitle></politicalpartytitle>` +
  `<photobigurl></photobigurl><workaddress><email></email></workaddress></councillor>`;

/** `count` made-up MPs, each in a seat of their own. */
const many = (count: number): Member[] =>
  Array.from({ length: count }, (_, i) => ({
    ...DORA,
    "@Member_Id": String(80000 + i),
    DisplayAs: `Many ${i}`,
    ListAs: `${i}, Many`,
    MemberFrom: "Manchester Rusholme",
    Addresses: { Address: address(null) },
  })) as Member[];

beforeEach(() => vi.stubEnv("TEST_MP_EMAIL", "test-mp@parliament.example"));
afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("importPoliticians", () => {
  useTestDatabase();

  it("fills each body from its list, with salutations, emails and the test MPs, and records each run", async () => {
    for (const body of ["parliament", "scottish-parliament", "senedd", "ni-assembly"] as const) {
      expect((await importPoliticians(body, NIGHTLY)).status).toBe("applied");
    }
    expect(await people()).toEqual([
      expect.objectContaining({
        name: "Aoife Example",
        house: "ni-assembly",
        officialId: 93001,
        salutation: "Ms Example",
      }),
      expect.objectContaining({
        name: "Gwen Example",
        house: "senedd",
        email: "gwen.example-ms@senedd.wales",
        salutation: "Ms Example",
        toCheck: false,
        country: "wales",
      }),
      expect.objectContaining({
        name: "Lord Seedling of Example",
        house: "lords",
        officialId: 90101,
        email: null,
        salutation: "Lord Seedling",
      }),
      expect.objectContaining({ name: "Mo Example", salutation: "Mx Example", email: "mp90003.office@parliament.uk" }),
      expect.objectContaining({ name: "Morag Example", constituency: "Exampleshire North", salutation: "Ms Example" }),
      expect.objectContaining({ name: "Ms Dora Dummy", officialId: 90001, country: "england", party: "Labour" }),
      expect.objectContaining({ name: "Polly Placeholder", email: "polly.placeholder.mp@parliament.uk" }),
    ]);
    // Never the Lords' shared inbox, which the constraint would refuse anyway.
    expect((await addresses()).map((a) => a.address)).not.toContain("contactholmember@parliament.uk");
    expect(await query("SELECT domain FROM politician_domains ORDER BY domain")).toEqual([
      { domain: "parliament.example" },
      { domain: "polly.example" },
    ]);
    expect(await query("SELECT count(*)::int AS n FROM politicians WHERE is_test")).toEqual([{ n: 5 }]);
    const [run] = await runs("import-parliament");
    expect(run).toMatchObject({ status: "applied", startedBy: NIGHTLY });
    expect(run.result.changes.added).toHaveLength(4);
    expect(run.result.relinked).toEqual({ read: 0, unread: 0, linked: 0, unlinked: 0, offices: 0 });
    // Every constituency but the fixture's three has no MP.
    expect(run.result.vacant).toHaveLength(647);
    expect((await importPoliticians("parliament", JO)).status).toBe("unchanged");
  });

  it("keeps each member's photo as their body lists it, made secure, and none where it lists none", async () => {
    for (const body of ["parliament", "scottish-parliament", "senedd", "ni-assembly"] as const) {
      await importPoliticians(body, NIGHTLY);
    }
    const photos = () =>
      query<{ name: string; photo: string | null }>(
        `SELECT n.name, p.photo_url AS photo FROM notable_people n JOIN politicians p ON p.id = n.id
         WHERE NOT p.is_test AND n.name IN ('Aoife Example', 'Gwen Example', 'Morag Example', 'Polly Placeholder')
         ORDER BY n.name`,
      );
    expect(await photos()).toEqual([
      { name: "Aoife Example", photo: "https://aims.niassembly.gov.uk/images/mla/93001_s.jpg" },
      { name: "Gwen Example", photo: "https://business.senedd.wales/UserData/1/0/0/Info00092001/bigpic.jpg" },
      {
        name: "Morag Example",
        photo: "https://scottishparliament.chorus-mk.thirdlight.com/file/24/Example91001/_Morag%20Example.jpg",
      },
      { name: "Polly Placeholder", photo: "https://members-api.parliament.uk/api/Members/90002/Thumbnail" },
    ]);
    // A body that stops listing one: none, and the run changes nothing else.
    server.use(
      http.get("https://business.senedd.wales/mgwebservice.asmx/GetCouncillorsByWard", () =>
        HttpResponse.text(SENEDD_MEMBERS.replace(/(<photo\w+>)[^<]*/g, "$1")),
      ),
    );
    expect((await importPoliticians("senedd", JO)).status).toBe("unchanged");
    expect((await photos())[1]).toEqual({ name: "Gwen Example", photo: null });
  });

  it("links the politicians we have by name, keeping their emails, and lists salutations unlike the rule's once", async () => {
    await addTestPolitician({ name: "Polly Placeholder", salutation: "Polly", email: "polly@example.org" });
    await addTestPolitician({ name: "Dora Dummy", salutation: "Ms Dummy", email: null, airtableId: "recDummy" });
    const { result } = await importPoliticians("parliament", JO);
    expect(result.changes.salutations).toEqual([
      expect.objectContaining({ name: "Polly Placeholder", ours: "Polly", rule: "Ms Placeholder" }),
    ]);
    const polly = (await people()).find((p) => p.name === "Polly Placeholder")!;
    expect(polly).toMatchObject({ officialId: 90002, email: "polly@example.org", salutation: "Polly" });
    expect((await addresses()).filter((a) => a.name === "Polly Placeholder")).toEqual([
      { name: "Polly Placeholder", address: "polly.placeholder.mp@parliament.uk" },
    ]);
    // Dora, matched by name without her title, takes the address her body lists, as we had none.
    expect((await people()).find((p) => p.officialId === 90001)).toMatchObject({
      email: "mp90001.office@parliament.uk",
    });
    expect((await importPoliticians("parliament", JO)).result.changes.salutations).toEqual([]);
  });

  it("moves to the body's new address once it stops listing ours, keeping the old one as theirs", async () => {
    await importPoliticians("parliament", JO);
    commonsHas([{ ...POLLY, Addresses: { Address: address("polly.new@parliament.uk") } }, DORA, MO]);
    await importPoliticians("parliament", JO);
    expect((await people()).find((p) => p.name === "Polly Placeholder")!.email).toBe("polly.new@parliament.uk");
    expect((await addresses()).filter((a) => a.name === "Polly Placeholder").map((a) => a.address)).toEqual([
      "polly.new@parliament.uk",
      "polly.placeholder.mp@parliament.uk",
    ]);
  });

  it("marks who left, with why and when from Parliament, and logs it", async () => {
    await importPoliticians("parliament", JO);
    commonsHas([POLLY, MO]);
    const { status, result } = await importPoliticians("parliament", JO);
    expect(status).toBe("applied");
    expect(result.changes.left).toEqual([
      expect.objectContaining({ name: "Ms Dora Dummy", status: "retired", date: "2026-10-01", reason: "Retirement" }),
    ]);
    expect((await people()).find((p) => p.name === "Ms Dora Dummy")!.status).toBe("retired");
    const [logged] = await query<{ details: object }>(
      "SELECT details FROM audit_log WHERE action = 'edit politician' AND details->'changed' ? 'status'",
    );
    expect(logged.details).toMatchObject({
      date: "2026-10-01",
      note: "Retirement",
      changed: { status: ["in_office", "retired"] },
    });
    expect(result.vacant).toContain("Hackney North and Stoke Newington");
  });

  it("gives an address two members list to neither", async () => {
    commonsHas([
      { ...DORA, Addresses: { Address: address("shared@parliament.uk") } },
      { ...POLLY, Addresses: { Address: address("shared@parliament.uk") } },
    ]);
    await importPoliticians("parliament", JO);
    expect((await addresses()).map((a) => a.address)).not.toContain("shared@parliament.uk");
    expect((await people()).find((p) => p.name === "Polly Placeholder")!.email).toBeNull();
  });

  it("holds a run that would change too much, emails once, and applies or discards it when staff say", async () => {
    await importPoliticians("parliament", JO);
    commonsHas([DORA, POLLY, MO, ...many(21)]);
    const sent = await notifications();
    const held = await importPoliticians("parliament", NIGHTLY);
    expect(held.status).toBe("held");
    expect(held.result.members).toHaveLength(25);
    expect((await people()).filter((p) => p.name.startsWith("Many"))).toEqual([]);
    expect((await importPoliticians("parliament", NIGHTLY)).status).toBe("held");
    const title = politiciansCopy.politicianImports.titles["import-parliament"];
    expect(sent.filter((n) => n.Subject === politiciansCopy.notifications.importHeld.title(title, 21))).toHaveLength(1);
    const open = () => query("SELECT kind, facts FROM notifications WHERE ended_at IS NULL");
    expect(await open()).toEqual([{ kind: "import-held", facts: { job: "import-parliament" } }]);
    // The sweep leaves it while the import is held, and its strip leads to the decision.
    await sweepNotifications([importHeld]);
    expect(await stripsOf({ kinds: [importHeld] }, JO)).toEqual([
      expect.objectContaining({
        title: politiciansCopy.notifications.importHeld.title(title, 21),
        action: politiciansCopy.notifications.importHeld.action,
        tone: "amber",
        href: "/staff/admin/scheduled-jobs/parliament",
      }),
    ]);
    // The newer run replaced the older, which can no longer be applied.
    const [newest, oldest] = await runs("import-parliament");
    expect(await decideHeldImport(oldest.id, "apply", JO)).toBe(false);
    expect(await decideHeldImport(newest.id, "apply", JO)).toBe(true);
    // Deciding it ends its notification.
    expect(await open()).toEqual([]);
    expect(await decideHeldImport(newest.id, "apply", JO)).toBe(false);
    expect((await people()).filter((p) => p.name.startsWith("Many"))).toHaveLength(21);
    expect((await runs("import-parliament")).map((r) => [r.status, r.decidedBy])).toEqual([
      ["applied", JO],
      ["discarded", NEWER_RUN],
      ["applied", null],
    ]);
  });

  it("applies a held import of Parliament's with its own steps: the test MPs in step, and the seats with no MP or two", async () => {
    await importPoliticians("parliament", JO);
    // The made-up MPs share one seat, so applying them leaves it with more than one MP.
    commonsHas([DORA, POLLY, MO, ...many(21)]);
    expect((await importPoliticians("parliament", NIGHTLY)).status).toBe("held");
    const [held] = await runs("import-parliament");
    expect(held.result.vacant).toBeUndefined();
    // The setting changes while the run waits, so only a step run as it's applied can bring the test MPs in step.
    vi.stubEnv("TEST_MP_EMAIL", "moved@parliament.example");
    const kept: ReportedProblem[] = [];
    registerProblemKeeper((reported) => kept.push(reported));
    try {
      expect(await decideHeldImport(held.id, "apply", JO)).toBe(true);
    } finally {
      registerProblemKeeper(undefined);
    }
    expect(
      await query("SELECT 1 FROM notable_people n JOIN politicians p ON p.id = n.id WHERE p.is_test AND n.email = $1", [
        "moved@parliament.example",
      ]),
    ).not.toEqual([]);
    const [applied] = await runs("import-parliament");
    expect(applied.status).toBe("applied");
    // Every constituency but the fixture's three and the one the made-up MPs share.
    expect(applied.result.vacant).toHaveLength(646);
    expect(applied.result.vacant).not.toContain("Manchester Rusholme");
    expect(kept).toEqual([
      expect.objectContaining(politicianProblems.twoMps({ constituencies: [publicText("Manchester Rusholme")] })),
    ]);
  });

  it("applies a held import of a body with no steps of its own, and discards one, running none", async () => {
    await importPoliticians("senedd", JO);
    const renamed = SENEDD_MEMBERS.replace("Gwen Example MS", "Gwyneth Example MS");
    server.use(
      http.get("https://business.senedd.wales/mgwebservice.asmx/GetCouncillorsByWard", () =>
        HttpResponse.text(renamed),
      ),
    );
    expect((await importPoliticians("senedd", NIGHTLY)).status).toBe("held");
    const [held] = await runs("import-senedd");
    expect(await decideHeldImport(held.id, "apply", JO)).toBe(true);
    expect((await people()).map((p) => p.name)).toEqual(["Gwyneth Example"]);
    expect((await runs("import-senedd"))[0].result.vacant).toBeUndefined();
    // Parliament's, discarded: nothing of its steps is kept on the run.
    await importPoliticians("parliament", JO);
    commonsHas([DORA, POLLY, MO, ...many(21)]);
    await importPoliticians("parliament", NIGHTLY);
    const [waiting] = await runs("import-parliament");
    expect(await decideHeldImport(waiting.id, "discard", JO)).toBe(true);
    expect((await runs("import-parliament"))[0].result.vacant).toBeUndefined();
  });

  it("drops what a body lists as an email that isn't an address, so the import is applied", async () => {
    server.use(
      http.get("https://data.parliament.scot/api/emailaddresses", () =>
        HttpResponse.json([{ PersonID: 91001, Address: "n/a", IsDefault: true }]),
      ),
    );
    expect((await importPoliticians("scottish-parliament", NIGHTLY)).status).toBe("applied");
    expect((await people()).find((p) => p.name === "Morag Example")!.email).toBeNull();
    expect(await addresses()).toEqual([]);
    expect(SCOTTISH_PARLIAMENT.emailaddresses).toHaveLength(1);
  });

  it("makes the salutation of an MLA whose list records no title from their gender in Wikidata", async () => {
    const [aoife] = NI_ASSEMBLY.members.AllMembersList.Member;
    server.use(
      http.get("https://data.niassembly.gov.uk/members.asmx/GetAllCurrentMembers_JSON", () =>
        HttpResponse.json({
          AllMembersList: {
            Member: [
              { ...aoife, MemberPrefix: null },
              { ...aoife, PersonId: "93002", MemberFirstName: "Dara", MemberPrefix: "Dr" },
            ],
          },
        }),
      ),
    );
    let asked = "";
    server.use(
      http.post("https://query.wikidata.org/sparql", async ({ request }) => {
        const query = new URLSearchParams(await request.text()).get("query") ?? "";
        if (query.includes("wdt:P21")) asked = query;
        return HttpResponse.json({
          results: {
            bindings: [{ id: { value: "93001" }, gender: { value: "http://www.wikidata.org/entity/Q6581072" } }],
          },
        });
      }),
    );
    await importPoliticians("ni-assembly", JO);
    expect((await people()).map((p) => [p.name, p.salutation, p.toCheck])).toEqual([
      ["Aoife Example", "Ms Example", false],
      // The title the Assembly records stands: Wikidata isn't asked about her.
      ["Dara Example", "Dr Example", false],
    ]);
    expect(asked).toContain("wdt:P5870");
    expect(asked).toContain('"93001"');
    expect(asked).not.toContain('"93002"');
  });

  it("keeps an MLA's title that isn't one a salutation uses, and asks Wikidata only of one with no title", async () => {
    const [aoife] = NI_ASSEMBLY.members.AllMembersList.Member;
    const mla = (PersonId: string, MemberFirstName: string, MemberPrefix: string | null) => ({
      ...aoife,
      PersonId,
      MemberFirstName,
      MemberPrefix,
    });
    server.use(
      http.get("https://data.niassembly.gov.uk/members.asmx/GetAllCurrentMembers_JSON", () =>
        HttpResponse.json({
          AllMembersList: {
            Member: [
              mla("93001", "Aoife", "Rev"),
              mla("93002", "Brendan", "Lord"),
              mla("93003", "Ciara", ""),
              mla("93004", "Declan", "Mr."),
            ],
          },
        }),
      ),
    );
    const asked: string[] = [];
    server.use(
      http.post("https://query.wikidata.org/sparql", async ({ request }) => {
        const query = new URLSearchParams(await request.text()).get("query") ?? "";
        if (query.includes("wdt:P21")) asked.push(query);
        return HttpResponse.json({
          results: {
            bindings: ["93001", "93002", "93003", "93004"].map((id) => ({
              id: { value: id },
              gender: { value: "http://www.wikidata.org/entity/Q6581072" },
            })),
          },
        });
      }),
    );
    await importPoliticians("ni-assembly", JO);
    expect((await people()).map((p) => [p.name, p.salutation, p.toCheck])).toEqual([
      // A proper salutation, so not one waiting to be made from their name.
      ["Aoife Example", "Rev Example", false],
      ["Brendan Example", "Lord Example", false],
      // No title at all: her gender chooses one.
      ["Ciara Example", "Ms Example", false],
      ["Declan Example", "Mr Example", false],
    ]);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('"93003"');
    for (const titled of ["93001", "93002", "93004"]) expect(asked[0]).not.toContain(`"${titled}"`);
    // The next run changes nothing, and asks Wikidata about no one: a kept title isn't made again from a gender.
    expect((await importPoliticians("ni-assembly", JO)).status).toBe("unchanged");
    expect(asked).toHaveLength(1);
  });

  it("gives a domain two bodies list to whichever body's import ran last", async () => {
    // Someone who sits in two bodies has a row for each house, and both lists give their website.
    const site = { ...(SCOTTISH_PARLIAMENT.websites[0] as object), WebURL: "https://www.polly.example" };
    server.use(http.get("https://data.parliament.scot/api/websites", () => HttpResponse.json([site])));
    const owner = async () =>
      (
        await query<{ house: string }>(
          `SELECT p.house FROM politician_domains d JOIN politicians p ON p.id = d.notable_person_id
           WHERE d.domain = 'polly.example'`,
        )
      ).map((row) => row.house);
    await importPoliticians("parliament", JO);
    expect(await owner()).toEqual(["commons"]);
    await importPoliticians("scottish-parliament", JO);
    expect(await owner()).toEqual(["scottish-parliament"]);
    await importPoliticians("parliament", JO);
    expect(await owner()).toEqual(["commons"]);
  });

  it("discards a held run when a newer one isn't held, as its list is out of date", async () => {
    await importPoliticians("parliament", JO);
    commonsHas([DORA, POLLY, MO, ...many(21)]);
    await importPoliticians("parliament", NIGHTLY);
    commonsHas([DORA, POLLY, MO]);
    expect((await importPoliticians("parliament", NIGHTLY)).status).toBe("unchanged");
    expect((await runs("import-parliament")).map((r) => [r.status, r.decidedBy])).toEqual([
      ["unchanged", null],
      ["discarded", NEWER_RUN],
      ["applied", null],
    ]);
    // Its notification has no strip, as nothing is held, and ends at the sweep.
    expect(await stripsOf({ kinds: [importHeld] }, JO)).toEqual([]);
    await sweepNotifications([importHeld]);
    expect(await query("SELECT 1 FROM notifications WHERE ended_at IS NULL")).toEqual([]);
  });

  it("holds a run that renames someone, or gives an MP a seat no postcode finds", async () => {
    await importPoliticians("parliament", JO);
    commonsHas([{ ...DORA, DisplayAs: "Someone Else" }, POLLY, MO]);
    expect((await importPoliticians("parliament", JO)).result.changes.renamed).toEqual([
      expect.objectContaining({ from: "Ms Dora Dummy", to: "Someone Else" }),
    ]);
    commonsHas([{ ...DORA, MemberFrom: "Hackney North & Stoke Newington" }, POLLY, MO]);
    const { status, result } = await importPoliticians("parliament", JO);
    expect(status).toBe("held");
    expect(result.changes.unofficial).toEqual([
      { name: "Ms Dora Dummy", constituency: "Hackney North & Stoke Newington" },
    ]);
  });

  it("reports two MPs in office for one seat, as a postcode there finds the wrong one", async () => {
    commonsHas([DORA, { ...POLLY, MemberFrom: DORA.MemberFrom }]);
    await importPoliticians("parliament", JO);
    const [run] = await runs("import-parliament");
    expect(run.problems).toEqual([
      politicianProblems.twoMps({ constituencies: [publicText("Hackney North and Stoke Newington")] }),
    ]);
  });

  it("leaves a new member's salutation as their name, to check, when Wikidata can't be asked, and makes it next time", async () => {
    server.use(http.post("https://query.wikidata.org/sparql", () => new HttpResponse("down", { status: 503 })));
    await importPoliticians("senedd", JO);
    expect((await people())[0]).toMatchObject({ name: "Gwen Example", salutation: "Gwen Example", toCheck: true });
    const [run] = await runs("import-senedd");
    expect(run.problems).toEqual([
      expect.objectContaining(politicianProblems.genderLookupFailed()),
      expect.objectContaining(politicianProblems.honourLookupFailed()),
    ]);
    server.resetHandlers();
    await importPoliticians("senedd", JO);
    expect((await people())[0]).toMatchObject({ salutation: "Ms Example", toCheck: false });
  });

  it("asks Wikidata only about members who need a salutation, making a surname from the name when it has none", async () => {
    await importPoliticians("senedd", JO);
    let asked = 0;
    server.use(
      http.post("https://query.wikidata.org/sparql", async ({ request }) => {
        // Who's Sir or Dame is asked every time; genders only for those who need them.
        if (new URLSearchParams(await request.text()).get("query")?.includes("wdt:P21")) asked++;
        return HttpResponse.json({
          results: {
            bindings: [{ id: { value: "92002" }, gender: { value: "http://www.wikidata.org/entity/Q6581097" } }],
          },
        });
      }),
    );
    expect((await importPoliticians("senedd", JO)).status).toBe("unchanged");
    expect(asked).toBe(0);
    server.use(
      http.get("https://business.senedd.wales/mgwebservice.asmx/GetCouncillorsByWard", () =>
        HttpResponse.text(
          `<wards><ward><wardtitle>Ynys Môn</wardtitle>${memberOfSenedd(92002, "Rhun ap Iorwerth")}${memberOfSenedd(92003, "Sam Unknown")}</ward></wards>`,
        ),
      ),
    );
    const { result } = await importPoliticians("senedd", JO);
    expect(asked).toBe(1);
    expect(result.changes.left).toEqual([
      expect.objectContaining({ name: "Gwen Example", status: "left_office", reason: null }),
    ]);
    expect((await people()).map((p) => [p.name, p.salutation, p.toCheck, p.status])).toEqual([
      ["Gwen Example", "Ms Example", false, "left_office"],
      ["Rhun ap Iorwerth", "Mr ap Iorwerth", false, "in_office"],
      ["Sam Unknown", "Sam Unknown", true, "in_office"],
    ]);
    const [logged] = await query<{ details: { note: string } }>(
      "SELECT details FROM audit_log WHERE action = 'edit politician' AND details->>'name' = 'Gwen Example'",
    );
    expect(logged.details.note).toBe("");
  });

  it("uses Wikidata's surname only where the member's name ends with it, and it's longer than the name's own", async () => {
    const female = { value: "http://www.wikidata.org/entity/Q6581072" };
    const male = { value: "http://www.wikidata.org/entity/Q6581097" };
    server.use(
      http.post("https://query.wikidata.org/sparql", () =>
        HttpResponse.json({
          results: {
            bindings: [
              { id: { value: "92004" }, gender: female, surname: { value: "Cooper" } },
              { id: { value: "92005" }, gender: female, surname: { value: "Long Bailey" } },
              { id: { value: "92006" }, gender: male, surname: { value: "Iorwerth" } },
            ],
          },
        }),
      ),
      http.get("https://business.senedd.wales/mgwebservice.asmx/GetCouncillorsByWard", () =>
        HttpResponse.text(
          `<wards><ward><wardtitle>Ynys Môn</wardtitle>` +
            memberOfSenedd(92004, "Sarah Cooper-Lesadd") +
            memberOfSenedd(92005, "Jane Long Bailey") +
            memberOfSenedd(92006, "Rhun ap Iorwerth") +
            `</ward></wards>`,
        ),
      ),
    );
    await importPoliticians("senedd", JO);
    expect((await people()).map((p) => [p.name, p.salutation])).toEqual([
      ["Jane Long Bailey", "Ms Long Bailey"],
      ["Rhun ap Iorwerth", "Mr ap Iorwerth"],
      ["Sarah Cooper-Lesadd", "Ms Cooper-Lesadd"],
    ]);
  });

  it("takes the salutation a title Parliament records makes over ours, but keeps one staff set, as a problem", async () => {
    await importPoliticians("parliament", JO);
    const [dora, mo] = await query<{ id: number }>(
      "SELECT id::int AS id FROM notable_people WHERE name IN ('Ms Dora Dummy', 'Mo Example') ORDER BY name DESC",
    );
    // Dora's salutation is wrong, and the import's own change of it isn't staff's; Mo's, staff set.
    await query("UPDATE notable_people SET salutation = 'Mrs Dummy' WHERE id = $1", [dora.id]);
    await addRow("audit_log", {
      actor: "import-parliament",
      action: "edit politician",
      details: { id: dora.id, name: "Ms Dora Dummy", changed: { salutation: ["Ms Dummy", "Mrs Dummy"] } },
    });
    await editPoliticianDetails(mo.id, { salutation: "Mo", note: "How he signs" }, JO);
    const sent = await notifications();
    const { result } = await importPoliticians("parliament", NIGHTLY);
    expect(result.changes.changed).toEqual([
      expect.objectContaining({ name: "Ms Dora Dummy", changed: { salutation: ["Mrs Dummy", "Ms Dummy"] } }),
    ]);
    expect((await people()).map((p) => [p.name, p.salutation])).toEqual(
      expect.arrayContaining([
        ["Ms Dora Dummy", "Ms Dummy"],
        ["Mo Example", "Mo"],
      ]),
    );
    const kept = politicianProblems.keptSalutation({
      name: publicText("Mo Example"),
      ours: publicText("Mo"),
      body: "parliament",
      theirs: publicText("Mx Example"),
    });
    expect(kept.what).toBe("Mo Example: staff set Mo; Parliament records Mx Example");
    await importPoliticians("parliament", NIGHTLY);
    const [newest, before] = await runs("import-parliament");
    expect([newest.problems, before.problems]).toEqual([[kept], [kept]]);
    // Staff are emailed about it once, not each night it stays.
    const title = politiciansCopy.politicianImports.titles["import-parliament"];
    expect(sent.filter((n) => n.Subject === importRunsCopy.notifications.importProblems.title(title))).toHaveLength(1);
  });

  it("reports a salutation that doesn't spell the name, and one without the Sir or Dame Wikidata records, peers aside", async () => {
    await importPoliticians("parliament", JO);
    const [dora] = await query<{ id: number }>("SELECT id::int AS id FROM notable_people WHERE name = 'Ms Dora Dummy'");
    await editPoliticianDetails(dora.id, { salutation: "Ms Dumy", note: "A slip" }, JO);
    let asked = "";
    const dame = { value: "http://www.wikidata.org/entity/Q901407" };
    server.use(
      http.post("https://query.wikidata.org/sparql", async ({ request }) => {
        asked = new URLSearchParams(await request.text()).get("query") ?? "";
        return HttpResponse.json({
          results: {
            bindings: [
              { id: { value: "90002" }, honour: dame },
              { id: { value: "90101" }, honour: dame },
            ],
          },
        });
      }),
    );
    await importPoliticians("parliament", NIGHTLY);
    // A peer's title outranks a knighthood, so Wikidata isn't asked about Lord Seedling.
    expect(asked).toContain('"90002"');
    expect(asked).not.toContain('"90101"');
    const [run] = await runs("import-parliament");
    const [dummy, dumy] = [publicText("Ms Dora Dummy"), publicText("Ms Dumy")];
    expect(run.problems).toEqual([
      politicianProblems.keptSalutation({
        name: dummy,
        ours: dumy,
        body: "parliament",
        theirs: publicText("Ms Dummy"),
      }),
      politicianProblems.misspeltSalutation({ name: dummy, salutation: dumy }),
      politicianProblems.missingHonour({
        name: publicText("Polly Placeholder"),
        salutation: publicText("Ms Placeholder"),
        honour: "Dame",
      }),
    ]);
  });

  it("adds the test MPs with no email when TEST_MP_EMAIL isn't set", async () => {
    vi.stubEnv("TEST_MP_EMAIL", "");
    await importPoliticians("parliament", JO);
    const emails = await query<{ email: string | null }>(
      "SELECT n.email FROM notable_people n JOIN politicians p ON p.id = n.id WHERE p.is_test ORDER BY n.email",
    );
    expect(emails.filter((row) => row.email === null).length).toBeGreaterThan(1);
  });

  it("knows which jobs are a body's import", () => {
    expect(isPoliticianImport("import-senedd")).toBe(true);
    expect(isPoliticianImport("sync-politicians")).toBe(false);
  });
});
