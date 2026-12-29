import { describe, expect, it, vi } from "vitest";
import {
  addAuditEntry,
  addRow,
  addRows,
  addTestLetter,
  addTestMp,
  addTestPolitician,
  describeWithDatabase,
  useTestDatabase,
} from "@/tests/database";
import { INVITED, NEVER_ASKED, REPLIED } from "@/lib/asks/asks";
import { query, transaction } from "@/lib/server/db.server";
import {
  addPolitician,
  closestPoliticians,
  countPoliticians,
  findMpInOffice,
  findTestMp,
  getPolitician,
  listParties,
  listPoliticians,
  mailingPoliticians,
  politicianHistory,
  politiciansPage,
  setStatus,
  signatories,
  statusesOf,
  emailsIn,
  findPasted,
  findPastedLines,
  looksLikeName,
  pastedName,
  politicianNames,
} from "./records.server";
import { POLITICIANS_LIST } from "./list-search";
import { recordProblem } from "@/lib/email/email.server";
import { logChange } from "@/lib/server/audit.server";
import { STAND_IN_PHOTO } from "./photo-hosts";

const PM = "frontier-ai-letter";
const BILL = "controlai-letter";
const EDINBURGH = "edinburgh-conference-2026";
/** A mailing that put Edinburgh to politicians, copied from Airtable. */
const EDINBURGH_MAILING = {
  title: "Edinburgh",
  ask: EDINBURGH,
  audience: "politicians",
  state: "sent",
  airtable_sent_between: "[2026-01-01,2026-01-02)",
};
const PEER = {
  house: "lords" as const,
  name: "Lord Example",
  salutation: "Lord Example",
  constituency: null,
  party: "Crossbench",
  email: null,
};
/** A peer, as the signatory import adds them. */
const addPeer = () => addTestPolitician({ ...PEER, airtableId: null });

describe("looksLikeName", () => {
  it("is two to four capitalised words with no digits", () => {
    expect(looksLikeName("Jane Smith")).toBe(true);
    expect(looksLikeName("Ána de la Cruz")).toBe(false);
    expect(looksLikeName("Labour")).toBe(false);
    expect(looksLikeName("One Two Three Four Five")).toBe(false);
    expect(looksLikeName("Jane Smith 2")).toBe(false);
    expect(looksLikeName("Area 51")).toBe(false);
  });
});

describe("emailsIn", () => {
  it("finds every email address in some text, lowercase", () => {
    expect(emailsIn("Email: Treascom@Parliament.UK, or <jo@example.org>.")).toEqual([
      "treascom@parliament.uk",
      "jo@example.org",
    ]);
    expect(emailsIn("no address here")).toEqual([]);
  });
});

describe("pastedName", () => {
  it("takes the bullet, the brackets, the titles and the letters after a name off a line pasted", () => {
    expect(pastedName("1. The Rt Hon Jane Smith MP (Labour),")).toBe("Jane Smith");
    expect(pastedName("• Dr. Morag Example MSP")).toBe("Morag Example");
    expect(pastedName("- Exampleton West;")).toBe("Exampleton West");
    expect(pastedName("  Jane.Smith.MP@Parliament.uk ")).toBe("Jane.Smith.MP@Parliament.uk");
    expect(pastedName(" MP ")).toBe("");
    // The letters after a member of the Senedd's name, in English and in Welsh.
    expect(pastedName("Rhun ap Iorwerth AS")).toBe("Rhun ap Iorwerth");
    expect(pastedName("Gwen Example MS")).toBe("Gwen Example");
  });
});

describeWithDatabase("politicians", () => {
  useTestDatabase();

  it("finds the MP in office for a constituency, never one who has left or the test MP", async () => {
    const id = await addTestPolitician();
    await addTestPolitician({ airtableId: "rec1", name: "Old MP", constituency: "Ipswich", status: "retired" });
    await addTestMp();
    expect(await findMpInOffice("Cities of London and Westminster")).toEqual({
      id,
      name: "Polly Placeholder",
      salutation: "Ms Placeholder",
      constituency: "Cities of London and Westminster",
      email: "polly.placeholder.mp@parliament.uk",
      isTest: false,
      unreachable: false,
    });
    expect(await findMpInOffice("Ipswich")).toBeUndefined();
    expect(await findMpInOffice("Testshire")).toBeUndefined();
  });

  it("finds a test MP by their postcode", async () => {
    expect(await findTestMp("ZZ99ZZ")).toBeUndefined();
    const id = await addTestMp();
    expect(await findTestMp("ZZ99ZZ")).toMatchObject({
      id,
      name: "Testy McTestface MP",
      email: "test-mp@parliament.example",
    });
    expect(await findTestMp("ZZ99ZS")).toBeUndefined();
  });

  it("gives their photo as their body lists it, or in a fixture build a stand-in, and none for none", async () => {
    const id = await addTestPolitician();
    const other = await addTestPolitician({ name: "Other Placeholder", airtableId: "recOther" });
    await query(
      "UPDATE politicians SET photo_url = 'https://members-api.parliament.uk/api/Members/1/Thumbnail' WHERE id = $1",
      [id],
    );
    vi.stubEnv("DATA_FIXTURES", "");
    expect((await getPolitician(id))!.photoUrl).toBe("https://members-api.parliament.uk/api/Members/1/Thumbnail");
    vi.stubEnv("DATA_FIXTURES", "1");
    expect((await listPoliticians({ ids: [id, other] })).map((p) => p.photoUrl).sort()).toEqual([STAND_IN_PHOTO, null]);
    vi.unstubAllEnvs();
  });

  it("sets, changes and clears statuses, logging each change", async () => {
    const id = await addTestPolitician();
    await setStatus(id, PM, { status: "signed", date: "2026-10-01", note: "By email" }, "jo@pauseai.uk");
    await setStatus(id, BILL, { status: "signed", date: null, note: "" }, "jo@pauseai.uk");
    // An event's answer isn't a letter's, so Email your MP isn't given it.
    await setStatus(id, EDINBURGH, { status: "declined", date: null, note: "" }, "jo@pauseai.uk");
    expect(await statusesOf(id)).toEqual({ [PM]: "signed", [BILL]: "signed" });
    expect((await getPolitician(id))!.statuses[EDINBURGH]).toMatchObject({ status: "declined" });
    await setStatus(id, EDINBURGH, { status: null, date: null, note: "" }, "jo@pauseai.uk");

    await setStatus(id, BILL, { status: null, date: null, note: "" }, "samuel.whitlock@pauseai.uk");
    expect(await statusesOf(id)).toEqual({ [PM]: "signed" });

    const politician = await getPolitician(id);
    expect(politician!.statuses[PM]).toMatchObject({
      status: "signed",
      date: "2026-10-01",
      note: "By email",
      updatedBy: "jo@pauseai.uk",
    });
    const log = await query<{ actor: string; action: string }>("SELECT actor, action FROM audit_log ORDER BY id");
    expect(log).toEqual([
      ...Array(4).fill({ actor: "jo@pauseai.uk", action: "set status" }),
      { actor: "samuel.whitlock@pauseai.uk", action: "set status" },
    ]);
  });

  it("refuses a status the ask's kind doesn't allow", async () => {
    const id = await addTestPolitician();
    await expect(setStatus(id, PM, { status: "going", date: null, note: "" }, "jo@pauseai.uk")).rejects.toThrow(
      /foreign key/,
    );
    expect(await statusesOf(id)).toEqual({});
  });

  it("gives the politicians page: the list, its count and pages, and for a search, the others it finds", async () => {
    await addTestPolitician({ name: "Polly Placeholder" });
    await addTestPolitician({ name: "Peter Placeholder", status: "retired", airtableId: "recPeter" });
    await addTestPolitician({ ...PEER, name: "Lord Placeholder", airtableId: "recLord" });
    const page = (filter: Parameters<typeof politiciansPage>[0]) => politiciansPage(filter);

    expect(await page({ status: "in_office" })).toMatchObject({ total: 2, page: 1, pages: 1, closest: [] });
    // A search of those in office: how many are out of it.
    expect(await page({ search: "placeholder", status: "in_office" })).toMatchObject({ total: 2, outOfOffice: 1 });
    // A search of one house that finds no one there: how many in others, and the nearest names.
    const lords = await page({ search: "Polly", house: "lords", status: "in_office" });
    expect(lords).toMatchObject({ total: 0, otherHouses: 1, outOfOffice: 0 });
    const typo = await page({ search: "Plaseholder", house: "lords" });
    expect(typo.closest.map((p) => p.name)).toEqual(["Lord Placeholder"]);
    expect(await page({ search: "zzz", status: "in_office" })).toMatchObject({ otherHouses: 0, closest: [] });
    // A search that finds no one, as test politicians are left out: how many it finds among them, whatever
    // else of Marked is left out; and none when it finds someone, or they aren't left out.
    await addTestMp();
    const hidden = {
      search: "McTestface",
      status: "in_office" as const,
      not: { flags: ["test" as const] },
    };
    expect(await page(hidden)).toMatchObject({ total: 0, tests: 1 });
    expect(await page({ ...hidden, search: "placeholder" })).toMatchObject({ tests: 0 });
    expect(await page({ ...hidden, not: undefined })).toMatchObject({ total: 1, tests: 0 });
    expect(await page({ page: 2 })).toMatchObject({ page: 2, politicians: [] });
  });

  it("finds those who agreed in the last so many days, signing or going, once each, not by Airtable's record", async () => {
    vi.stubEnv("FIXTURE_NOW", "2026-10-21T12:00:00.000Z");
    const signer = await addTestPolitician();
    const before = await addTestPolitician({ name: "Old Placeholder", airtableId: "recOld" });
    const byAirtable = await addTestPolitician({ name: "Air Placeholder", airtableId: "recAir" });
    const going = await addTestPolitician({ name: "Going Placeholder", airtableId: "recGoing" });
    const other = await addTestPolitician({ name: "Maybe Placeholder", airtableId: "recMaybe" });
    const answer = (person: number, ask: string, ask_kind: string, status: string, updated_at: string) => ({
      notable_person_id: person,
      ask,
      ask_kind,
      status,
      updated_by: "x",
      updated_at,
    });
    await addRows(
      "ask_statuses",
      answer(signer, "frontier-ai-letter", "letter", "signed", "2026-10-20T00:00:00Z"),
      answer(signer, "deepmind-letter", "letter", "signed", "2026-10-19T00:00:00Z"),
      answer(before, "deepmind-letter", "letter", "signed", "2026-09-30T00:00:00Z"),
      { ...answer(byAirtable, "deepmind-letter", "letter", "signed", "2026-10-20T00:00:00Z"), updated_by: "airtable" },
      answer(going, "edinburgh-conference-2026", "event", "going", "2026-10-20T00:00:00Z"),
      answer(other, "edinburgh-conference-2026", "event", "other", "2026-10-20T00:00:00Z"),
    );
    expect((await listPoliticians({ agreedDays: 7 })).map((p) => p.id).sort()).toEqual([signer, going].sort());
    expect((await listPoliticians({ agreedDays: 30 })).map((p) => p.id).sort()).toEqual([signer, before, going].sort());
    vi.unstubAllEnvs();
  });

  it("finds those in office, or out of it, and counts them", async () => {
    const mp = await addTestPolitician();
    const retired = await addTestPolitician({ name: "Old Placeholder", status: "retired", airtableId: "recOld" });
    expect((await listPoliticians({ status: "in_office" })).map((p) => p.id)).toEqual([mp]);
    expect((await listPoliticians({ status: "out" })).map((p) => p.id)).toEqual([retired]);
    expect(await countPoliticians({ search: "placeholder", status: "out" })).toBe(1);
    expect(await countPoliticians({})).toBe(2);
  });

  it("finds them by their other addresses, but not one staff said isn't theirs, and by their proxy", async () => {
    vi.stubEnv("LETTERS_INBOX", "letters@example.org");
    const mp = await addTestPolitician();
    await addTestPolitician({ name: "Other Placeholder", airtableId: "recOther" });
    await addRows(
      "politician_addresses",
      { address: "caseworker@example.org", notable_person_id: mp, source: "office", added_by: null },
      { address: "wrong.person@example.org", notable_person_id: mp, source: "rejected", added_by: "jo@pauseai.uk" },
    );
    await addRow("proxies", { tag: "polly.mp", notable_person_id: mp });
    const found = async (search: string) => (await listPoliticians({ search })).map((p) => p.id);
    expect(await found("caseworker@")).toEqual([mp]);
    expect(await found("wrong.person")).toEqual([]);
    expect(await found("polly.mp")).toEqual([mp]);
    expect(await found("Letters+Polly.MP@example.org")).toEqual([mp]);
    expect(await found("letters+nobody@example.org")).toEqual([]);
    vi.unstubAllEnvs();
  });

  it("offers those whose name or constituency is nearest a search that finds no one, nearest first", async () => {
    const mp = await addTestPolitician({ name: "Tristan Osborne", constituency: "Chatham and Aylesford" });
    const other = await addTestPolitician({ name: "Tristram Hunt", constituency: "Stoke", airtableId: "recHunt" });
    await addPeer();
    expect((await closestPoliticians({ search: "Tristian Osbourne" })).map((p) => p.id)).toEqual([mp]);
    expect((await closestPoliticians({ search: "Tristan" })).map((p) => p.id)).toEqual([mp, other]);
    expect((await closestPoliticians({ search: "Aylesfrod" })).map((p) => p.id)).toEqual([mp]);
    // Within the other filters.
    expect(await closestPoliticians({ search: "Tristian Osbourne", house: "lords" })).toEqual([]);
    expect(await closestPoliticians({ search: "Tristan", status: "in_office" }, 1)).toHaveLength(1);
    expect(await closestPoliticians({ search: "zzzz" })).toEqual([]);
  });

  it("finds who a line pasted names, by name, constituency or email, or those it might be", async () => {
    const jane = await addTestPolitician({
      name: "Jane Smith",
      constituency: "Exampleton West",
      email: "jane@example.org",
    });
    const david = await addTestPolitician({ name: "David Smith", constituency: "Sampleford", airtableId: "rec2" });
    const lord = await addTestPolitician({
      name: "David Smith",
      house: "lords",
      constituency: null,
      airtableId: "rec3",
    });
    const ben = await addTestPolitician({ name: "Ben Owen", constituency: "Bath", airtableId: "rec4" });
    const nina = await addTestPolitician({ name: "Nina Noemail", email: null, airtableId: "rec5" });
    await addTestPolitician({ name: "Ann Gone", status: "retired", airtableId: "rec6" });
    const found = async (line: string) => {
      const { matches, by, choices, near } = await findPasted(line);
      return { matches: matches.map((one) => one.id), by, choices: choices.map((one) => one.id), near };
    };
    expect(await found("Jane Smith MP")).toEqual({
      matches: [jane],
      by: { [jane]: "name" },
      choices: [],
      near: undefined,
    });
    expect(await found("Nina Noemail")).toMatchObject({ matches: [nina], by: { [nina]: "name" } });
    // Everyone a line names, however much else is there: a row copied from the table, a list, a page.
    expect(await found("Jane Smith\tHouse of Commons\tExampleton West\tLabour\tNone\t0\t0")).toMatchObject({
      matches: [jane],
    });
    expect(await found("Dear Ann Gone, Jane Smith and David Smith,")).toEqual({
      matches: [jane],
      by: { [jane]: "name" },
      choices: [david, lord],
      near: undefined,
    });
    // A constituency as it's written, capitals and all, anywhere in a line; an email anywhere, in any case.
    expect(await found("The MPs for Exampleton West and Bath")).toEqual({
      matches: [ben, jane],
      by: { [ben]: "constituency", [jane]: "constituency" },
      choices: [],
      near: undefined,
    });
    expect(await found("Run a bath")).toEqual({ matches: [], by: {}, choices: [] });
    expect(await found("Write to JANE@example.org, please")).toMatchObject({
      matches: [jane],
      by: { [jane]: "email" },
    });
    // A line that looks like a name: every word in a name or constituency, one found, more to choose from.
    expect(await found("David Samplef")).toMatchObject({ matches: [david], by: { [david]: "words" } });
    expect(await found("David Smit")).toMatchObject({ matches: [], by: {}, choices: [david, lord] });
    // Then the nearest names, by name alone, only those in office, and only those near.
    const nearest = await found("Jane Smoth");
    expect([nearest.matches, nearest.choices[0], nearest.near]).toEqual([[], jane, true]);
    expect(await found("Ann Gone")).toEqual({ matches: [], by: {}, choices: [], near: true });
    expect(await found("West Bathwick")).toEqual({ matches: [], by: {}, choices: [], near: true });
    // Not a name: a party, a heading, one word.
    expect(await found("Labour")).toEqual({ matches: [], by: {}, choices: [] });
    expect(await found("Skip to main content")).toEqual({ matches: [], by: {}, choices: [] });
    expect(await found("(nobody)")).toEqual({ matches: [], by: {}, choices: [] });
  });

  it("keeps of the lines pasted those that found someone not found before, and counts those that found no one", async () => {
    const jane = await addTestPolitician({ name: "Jane Smith", constituency: "Exampleton West" });
    const { lines, skipped } = await findPastedLines(["Jane Smith MP", "Exampleton West", "Labour", "Chair"]);
    expect(lines.map((line) => [line.line, line.matches.map((one) => one.id)])).toEqual([["Jane Smith MP", [jane]]]);
    expect(skipped).toBe(2);
  });

  it("names politicians by their IDs, and finds only those IDs", async () => {
    const jane = await addTestPolitician({ name: "Jane Smith" });
    const david = await addTestPolitician({ name: "David Smith", airtableId: "rec2" });
    expect(await politicianNames([jane, david, 999999])).toEqual({ [jane]: "Jane Smith", [david]: "David Smith" });
    expect((await listPoliticians({ ids: [david] })).map((p) => p.id)).toEqual([david]);
    expect(await listPoliticians({ ids: [] })).toEqual([]);
  });

  it("lists politicians by name, filtered by search, house and ask", async () => {
    const mp = await addTestPolitician();
    const peer = await addPeer();
    await addTestMp();
    await setStatus(peer, PM, { status: "signed", date: null, note: "" }, "jo@pauseai.uk");

    expect((await listPoliticians()).map((p) => p.name)).toEqual([
      "Lord Example",
      "Polly Placeholder",
      "Testy McTestface MP",
    ]);
    expect((await listPoliticians({ search: "westminster" })).map((p) => p.id)).toEqual([mp]);
    expect((await listPoliticians({ search: "CROSSBENCH" })).map((p) => p.id)).toEqual([peer]);
    expect((await listPoliticians({ house: "lords" })).map((p) => p.id)).toEqual([peer]);
    // Sorted by a column, either way.
    const byParty = (dir: "asc" | "desc") =>
      listPoliticians({ sort: { key: "party", dir } }).then((rows) =>
        rows.filter((p) => !p.isTest).map((p) => p.party),
      );
    expect(await byParty("asc")).toEqual([...(await byParty("asc"))].sort());
    expect(await byParty("desc")).toEqual([...(await byParty("asc"))].reverse());
    expect((await listPoliticians({ asks: [{ ask: PM }] })).map((p) => p.id)).toEqual([peer]);
    expect((await listPoliticians({ party: [(await getPolitician(peer))!.party] })).map((p) => p.id)).toEqual([peer]);
    expect(await listPoliticians({}, 1)).toHaveLength(1);
    // A page further on.
    expect((await listPoliticians({ page: 2 }, 1)).map((p) => p.name)).toEqual(["Polly Placeholder"]);
    // Each word anywhere, ignoring case and accents; a % or _ is only itself.
    expect((await listPoliticians({ search: "poll westminster" })).map((p) => p.id)).toEqual([mp]);
    expect((await listPoliticians({ search: "Pólly lords" })).map((p) => p.id)).toEqual([]);
    expect((await listPoliticians({ search: "Lord Exámple" })).map((p) => p.id)).toEqual([peer]);
    expect((await listPoliticians({ search: "%" })).map((p) => p.id)).toEqual([]);
    expect((await listPoliticians({ search: "Polly" }))[0]).toEqual({
      id: mp,
      airtableId: "recPlaceholder",
      officialId: null,
      photoUrl: null,
      house: "commons",
      name: "Polly Placeholder",
      salutation: "Ms Placeholder",
      salutationToCheck: false,
      constituency: "Cities of London and Westminster",
      party: "Labour (Co-op)",
      country: null,
      email: "polly.placeholder.mp@parliament.uk",
      status: "in_office",
      importantTarget: false,
      personalConnection: false,
      isTest: false,
      emailBlocked: false,
      emailsToThem: 0,
      emailsFromThem: 0,
      firstActivityAt: null,
      lastActivityAt: null,
      statuses: {},
      askedByLetter: {},
    });
    // The Asks column sorts by when their newest answer was recorded, newest first, those without last.
    await setStatus(mp, PM, { status: "signed", date: null, note: "" }, "jo@pauseai.uk");
    const byAsks = await listPoliticians({ sort: { key: "asks", dir: "desc" } });
    expect(byAsks.filter((p) => !p.isTest).map((p) => p.id)).toEqual([mp, peer]);
    // An answer is activity: first and last activity sort by it, those with none last.
    const polly = (await listPoliticians({ search: "Polly" }))[0];
    expect(polly.firstActivityAt).toEqual(polly.lastActivityAt);
    expect(polly.lastActivityAt).not.toBeNull();
    for (const [key, field] of [
      ["first", "firstActivityAt"],
      ["active", "lastActivityAt"],
    ] as const) {
      const dir = POLITICIANS_LIST.columns[key];
      const times = (await listPoliticians({ sort: { key, dir } }))
        .filter((p) => !p.isTest)
        .map((p) => (p[field] ? new Date(p[field]!).getTime() : null));
      const known = times.filter((t): t is number => t !== null);
      expect(times).toEqual([
        ...known.toSorted((a, b) => (dir === "asc" ? a - b : b - a)),
        ...times.filter((t) => t === null),
      ]);
    }
  });

  it("knows whose address is blocked, whatever its case, in the list too", async () => {
    const mp = await addTestPolitician();
    await addPeer();
    await recordProblem({
      address: "Polly.Placeholder.MP@parliament.uk",
      messageId: null,
      kind: "hard",
      reason: "",
      canReset: true,
    });
    expect(await findMpInOffice("Cities of London and Westminster")).toMatchObject({ unreachable: true });
    expect((await getPolitician(mp))!.emailBlocked).toBe(true);
    expect((await listPoliticians()).filter((p) => p.emailBlocked).map((p) => p.id)).toEqual([mp]);
  });

  it("filters by status, party, Airtable's markers, and an answer to an ask or none", async () => {
    const mp = await addTestPolitician();
    const peer = await addPeer();
    const retired = await addTestPolitician({ airtableId: "rec3", name: "Rita Retired", status: "retired", party: "" });
    await query("UPDATE notable_people SET important_target = true WHERE id = $1", [mp]);
    await query("UPDATE notable_people SET personal_connection = true WHERE id = $1", [peer]);
    await setStatus(mp, EDINBURGH, { status: "declined", date: null, note: "" }, "airtable");
    await setStatus(peer, EDINBURGH, { status: "going", date: null, note: "" }, "airtable");
    const ids = async (filter: Parameters<typeof listPoliticians>[0]) =>
      (await listPoliticians(filter)).map((p) => p.id).sort();
    expect(await ids({ status: "retired" })).toEqual([retired]);
    expect(await ids({ status: "in_office" })).toEqual([mp, peer].sort());
    expect(await ids({ party: ["Crossbench"] })).toEqual([peer]);
    expect(await ids({ party: ["Crossbench", "Labour (Co-op)"] })).toEqual([mp, peer].sort());
    expect(await ids({ flags: ["important"] })).toEqual([mp]);
    expect(await ids({ flags: ["connection"] })).toEqual([peer]);
    expect(await ids({ flags: ["important", "connection"] })).toEqual([mp, peer].sort());
    const test = await addTestMp();
    expect(await ids({ flags: ["test"], status: undefined })).toEqual([test]);
    expect(await ids({ not: { flags: ["test"] }, status: undefined })).toEqual([mp, peer, retired].sort());
    await query("DELETE FROM notable_people WHERE id = $1", [test]);
    // By nation; and by whether we can write to them: an address, none, or a blocked one.
    await query("UPDATE politicians SET country = 'wales' WHERE id = $1", [peer]);
    expect(await ids({ country: ["wales"] })).toEqual([peer]);
    expect(await ids({ country: ["wales", "scotland"], status: undefined })).toEqual([peer]);
    await query("UPDATE notable_people SET email = NULL WHERE id = $1", [retired]);
    await query("UPDATE notable_people SET email = 'Peer@Example.org' WHERE id = $1", [peer]);
    await query("UPDATE notable_people SET email = 'mp@example.org' WHERE id = $1", [mp]);
    await recordProblem({ address: "peer@example.org", messageId: null, kind: "hard", reason: "gone", canReset: true });
    expect(await ids({ email: ["none"] })).toEqual([retired]);
    expect(await ids({ email: ["blocked"] })).toEqual([peer]);
    expect(await ids({ email: ["yes"] })).toEqual([mp]);
    expect(await ids({ email: ["yes", "none"] })).toEqual([mp, retired].sort());
    // Leaving out: those with none of a filter's values; no nation at all is none of them.
    expect(await ids({ not: { party: ["Crossbench"] } })).toEqual([mp, retired].sort());
    expect(await ids({ party: ["Crossbench", "Labour (Co-op)"], not: { party: ["Crossbench"] } })).toEqual([mp]);
    expect(await ids({ party: ["Crossbench"], not: { party: ["Crossbench"] } })).toEqual([]);
    expect(await ids({ not: { flags: ["important", "connection"] } })).toEqual([retired]);
    expect(await ids({ not: { country: ["wales"] } })).toEqual([mp, retired].sort());
    expect(await ids({ not: { email: ["blocked"] } })).toEqual([mp, retired].sort());
    expect(await ids({ asks: [{ ask: EDINBURGH }] })).toEqual([mp, peer].sort());
    expect(await ids({ asks: [{ ask: EDINBURGH, answer: ["going"] }] })).toEqual([peer]);
    expect(await ids({ asks: [{ ask: EDINBURGH, answer: [NEVER_ASKED] }] })).toEqual([retired]);
    // Several answers find any of them, those never asked among them.
    expect(await ids({ asks: [{ ask: EDINBURGH, answer: ["going", "declined"] }] })).toEqual([mp, peer].sort());
    expect(await ids({ asks: [{ ask: EDINBURGH, answer: ["going", NEVER_ASKED] }] })).toEqual([peer, retired].sort());
    // Leaving out an answer keeps to those asked: of them, those who didn't give it.
    expect(await ids({ asks: [{ ask: EDINBURGH, not: ["going"] }] })).toEqual([mp]);
    expect(await ids({ asks: [{ ask: EDINBURGH, answer: ["going", "declined"], not: ["declined"] }] })).toEqual([peer]);
    // Each ask chosen must hold.
    expect(
      await ids({
        asks: [
          { ask: EDINBURGH, answer: ["going"] },
          { ask: EDINBURGH, not: [NEVER_ASKED] },
        ],
      }),
    ).toEqual([peer]);
    expect(
      await ids({
        asks: [
          { ask: EDINBURGH, answer: ["going"] },
          { ask: EDINBURGH, answer: ["declined"] },
        ],
      }),
    ).toEqual([]);
    // One no ask allows finds no one.
    expect(await ids({ asks: [{ ask: EDINBURGH, answer: ["maybe"] }] })).toEqual([]);
    // Mailed about an ask: a mailing about it went or is going to them, not one stopped or skipped.
    const { id: mailing } = await addRow("mailings", EDINBURGH_MAILING);
    for (const [who, status] of [
      [mp, "sent"],
      [peer, "skipped"],
    ] as const) {
      const { id } = await addRow("letters", { kind: "pauseai", notable_person_id: who, status });
      await addRow("letters_from_pauseai", { id, mailing_id: mailing });
    }
    expect(await ids({ mailed: [EDINBURGH] })).toEqual([mp]);
    expect(await ids({ not: { mailed: [EDINBURGH] } })).toEqual([peer, retired].sort());
    // The parties to choose from, without the blank one.
    expect(await listParties()).toEqual(["Crossbench", "Labour (Co-op)"]);
  });

  it("knows who's invited to an ask, by a letter that reached them or as staff marked them, and who was never asked", async () => {
    const written = await addTestPolitician({ airtableId: "rec1", name: "Wendy Written" });
    const marked = await addTestPolitician({ airtableId: "rec2", name: "Mark Marked" });
    const answered = await addTestPolitician({ airtableId: "rec3", name: "Anna Answered" });
    const never = await addTestPolitician({ airtableId: "rec4", name: "Neil Never" });
    const bounced = await addTestPolitician({ airtableId: "rec5", name: "Bob Bounced" });
    const { id: mailing } = await addRow("mailings", EDINBURGH_MAILING);
    const mail = async (who: number, status: string, sentAt: string) => {
      const { id } = await addRow("letters", { kind: "pauseai", notable_person_id: who, status, sent_at: sentAt });
      await addRow("letters_from_pauseai", { id, mailing_id: mailing });
    };
    // Our mailing put Edinburgh to three, one of whom answered, and its letter to a fourth bounced.
    await mail(written, "sent", "2026-01-01T09:00:00Z");
    await mail(written, "sent", "2026-01-05T09:00:00Z");
    await mail(answered, "sent", "2026-01-01T09:00:00Z");
    await mail(bounced, "bounced", "2026-01-01T09:00:00Z");
    await setStatus(answered, EDINBURGH, { status: "going", date: null, note: "" }, "jo@pauseai.uk");
    // Staff marked one invited, asked another way. A supporter's letter put its campaign's ask, the letter to the PM.
    await setStatus(marked, EDINBURGH, { status: INVITED, date: "2026-01-02", note: "At a dinner" }, "jo@pauseai.uk");
    await addTestLetter({ politicianId: written, sentAt: "2026-02-01T09:00:00Z" });
    await addTestLetter({ politicianId: marked, status: "queued" });

    // Each record says which asks a letter put to them, and when the last did.
    const wendy = (await getPolitician(written))!;
    expect(wendy.askedByLetter).toEqual({
      [EDINBURGH]: new Date("2026-01-05T09:00:00Z"),
      [PM]: new Date("2026-02-01T09:00:00Z"),
    });
    expect(wendy.statuses).toEqual({});
    expect((await getPolitician(bounced))!.askedByLetter).toEqual({});
    expect((await getPolitician(marked))!.statuses[EDINBURGH]).toMatchObject({ status: INVITED, note: "At a dinner" });
    expect(Object.keys((await getPolitician(marked))!.askedByLetter)).toEqual([PM]);

    const ids = async (filter: Parameters<typeof listPoliticians>[0]) =>
      (await listPoliticians(filter)).map((p) => p.id).sort();
    // Invited to it: written to, or marked, with no answer. Not one who answered, nor one whose letter bounced.
    expect(await ids({ asks: [{ ask: EDINBURGH, answer: [INVITED] }] })).toEqual([written, marked].sort());
    expect(await ids({ asks: [{ ask: EDINBURGH, answer: [NEVER_ASKED] }] })).toEqual([never, bounced].sort());
    expect(await ids({ asks: [{ ask: EDINBURGH, answer: [INVITED, "going"] }] })).toEqual(
      [written, marked, answered].sort(),
    );
    expect(await ids({ asks: [{ ask: EDINBURGH, answer: [INVITED, NEVER_ASKED] }] })).toEqual(
      [written, marked, never, bounced].sort(),
    );
    // Everyone asked, answered or not: all but those never asked. Any reply is an answer, which being marked invited
    // isn't.
    expect(await ids({ asks: [{ ask: EDINBURGH }] })).toEqual([written, marked, answered].sort());
    expect(await ids({ asks: [{ ask: EDINBURGH, answer: [REPLIED] }] })).toEqual([answered]);
    expect(await ids({ asks: [{ ask: EDINBURGH, answer: [REPLIED, INVITED] }] })).toEqual(
      [written, marked, answered].sort(),
    );
    expect(await ids({ asks: [{ ask: PM, answer: [INVITED] }] })).toEqual([written, marked].sort());
    expect(await countPoliticians({ asks: [{ ask: EDINBURGH, answer: [INVITED] }] })).toBe(2);

    // Email your MP isn't told of a mark, and the Asks column doesn't sort by it. A mailing's politicians stand on
    // each ask as the filter finds them: an answer, asked by a mark or a letter, or, with none, never asked.
    await setStatus(marked, PM, { status: INVITED, date: null, note: "By phone" }, "jo@pauseai.uk");
    expect(await statusesOf(marked)).toEqual({});
    const recipients = await mailingPoliticians({ ids: [marked, answered, written, bounced] });
    expect(recipients.map((r) => [r.id, r.standings])).toEqual([
      [answered, { [EDINBURGH]: "going" }],
      [bounced, {}],
      [marked, { [EDINBURGH]: INVITED, [PM]: INVITED }],
      [written, { [EDINBURGH]: INVITED, [PM]: INVITED }],
    ]);
    const byAsks = await listPoliticians({ sort: { key: "asks", dir: "desc" } });
    expect(byAsks[0].id).toBe(answered);
  });

  it("adds a politician, as their two rows, and a test MP by their postcode", async () => {
    const id = await transaction((db) => addPolitician({ house: "lords", name: "Lord Added", email: null }, db));
    expect(await getPolitician(id)).toMatchObject({ name: "Lord Added", salutation: "", party: "", isTest: false });
    const test = await transaction((db) =>
      addPolitician({ house: "commons", name: "Testy", email: null, constituency: "Testshire" }, db, "ZZ99ZZ"),
    );
    expect(await findTestMp("ZZ99ZZ")).toMatchObject({ id: test, isTest: true });
  });

  it("finds no politician by an unknown id", async () => {
    expect(await getPolitician(999)).toBeUndefined();
  });

  it("tells one politician's history from the audit log: edits, statuses, and their address blocked or unblocked, newest first", async () => {
    const peer = await addPeer();
    const mp = await addTestPolitician();
    // As the MP sync logs an edit.
    await addAuditEntry("samuel.whitlock@pauseai.uk", "edit politician", { id: peer, name: "Lord Example" });
    await setStatus(mp, PM, { status: "signed", date: null, note: "" }, "jo@pauseai.uk");
    await setStatus(peer, PM, { status: "signed", date: null, note: "" }, "jo@pauseai.uk");
    await recordProblem({
      address: "Polly.Placeholder.MP@parliament.uk",
      kind: "hard",
      reason: "Gone",
      messageId: "m",
      canReset: true,
    });
    // As unblock() logs it, without asking the provider.
    await logChange("jo@pauseai.uk", "unblock address", {
      address: "polly.placeholder.mp@parliament.uk",
      note: "Back",
    });
    // As the imports logged them: added, and, before, gone from Airtable.
    await addAuditEntry("jo@pauseai.uk", "add politician", { id: peer, name: "Lord Example" });
    await addAuditEntry("sync", "remove politician", { id: peer, name: "Lord Example" });
    // Not theirs: a held import's run with the same id, and someone else's status.
    await logChange("jo@pauseai.uk", "apply held politician import", { id: peer, job: "import-parliament" });
    expect((await politicianHistory(peer, null)).map((c) => [c.action, c.actor])).toEqual([
      ["remove politician", "sync"],
      ["add politician", "jo@pauseai.uk"],
      ["set status", "jo@pauseai.uk"],
      ["edit politician", "samuel.whitlock@pauseai.uk"],
    ]);
    const history = await politicianHistory(mp, "Polly.Placeholder.MP@parliament.uk");
    expect(history.map((c) => c.action)).toEqual(["unblock address", "block address", "set status"]);
    expect(history[0].details).toEqual({ address: "polly.placeholder.mp@parliament.uk", note: "Back" });
    expect(await politicianHistory(mp, null)).toHaveLength(1);
  });

  it("gives the title of each campaign a history entry names by its slug, and none for one since gone", async () => {
    const mp = await addTestPolitician();
    // As statuses were logged before asks: by campaign.
    for (const campaign of ["regulate-letter-pm", "gone-campaign"])
      await addRow("audit_log", {
        actor: "jo@pauseai.uk",
        action: "set status",
        details: { politicianId: mp, status: "signed", campaign },
      });
    expect((await politicianHistory(mp, null)).map((change) => change.campaignTitles)).toEqual([
      {},
      { "regulate-letter-pm": "Regulate AI developers now" },
    ]);
  });

  it("lists who signed, by name, never the test MP, those without a status or those who declined", async () => {
    const mp = await addTestPolitician();
    const peer = await addPeer();
    const test = await addTestMp();
    await addTestPolitician({ airtableId: "rec2", name: "Sam Unsigned", constituency: "Ipswich" });
    const decliner = await addTestPolitician({ airtableId: "rec3", name: "Dee Declined", constituency: "Bath" });
    await setStatus(decliner, PM, { status: "declined", date: null, note: "" }, "jo@pauseai.uk");
    for (const id of [mp, peer, test])
      await setStatus(id, PM, { status: "signed", date: null, note: "" }, "jo@pauseai.uk");

    expect(await signatories(PM)).toEqual([
      { name: "Lord Example", party: "Crossbench", constituency: "", house: "lords", memberId: null },
      {
        name: "Polly Placeholder",
        party: "Labour (Co-op)",
        constituency: "Cities of London and Westminster",
        house: "commons",
        memberId: null,
      },
    ]);
    expect(await signatories(BILL)).toEqual([]);
  });

  it("gives a signatory who's an MP or peer their Parliament member ID, and a devolved member none", async () => {
    const mp = await addTestPolitician({ name: "Alice Aardvark", airtableId: "recA", email: null });
    const peer = await addTestPolitician({
      name: "Baroness Badger",
      airtableId: "recB",
      house: "lords",
      constituency: null,
      email: null,
    });
    const msp = await addTestPolitician({
      name: "Carol Crane",
      airtableId: "recC",
      house: "scottish-parliament",
      email: null,
    });
    await query("UPDATE politicians SET official_id = id + 1000 WHERE id = ANY($1::bigint[])", [[mp, peer, msp]]);
    for (const id of [mp, peer, msp])
      await setStatus(id, PM, { status: "signed", date: null, note: "" }, "jo@pauseai.uk");

    expect((await signatories(PM)).map((s) => [s.name, s.memberId])).toEqual([
      ["Alice Aardvark", mp + 1000],
      ["Baroness Badger", peer + 1000],
      ["Carol Crane", null],
    ]);
  });

  it("sorts names in English order: accented letters among the plain, lower case among the capitals", async () => {
    const names = ["Zoe Zed", "de Souza", "Áine Example", "Bea Bee"];
    for (const [i, name] of names.entries()) {
      const id = await addTestPolitician({ airtableId: `rec${i}`, name, constituency: `Seat ${i}` });
      await setStatus(id, PM, { status: "signed", date: null, note: "" }, "jo@pauseai.uk");
    }
    expect((await signatories(PM)).map((one) => one.name)).toEqual(["Áine Example", "Bea Bee", "de Souza", "Zoe Zed"]);
    // The staff list, sorted by its Name column, either way.
    const listed = async (dir: "asc" | "desc") =>
      (await listPoliticians({ search: "e", sort: { key: "name", dir } }))
        .map((one) => one.name)
        .filter((name) => names.includes(name));
    expect(await listed("asc")).toEqual(["Áine Example", "Bea Bee", "de Souza", "Zoe Zed"]);
    expect(await listed("desc")).toEqual(["Zoe Zed", "de Souza", "Bea Bee", "Áine Example"]);
  });
});
