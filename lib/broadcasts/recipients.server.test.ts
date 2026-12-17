import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { expect, it } from "vitest";
import { query } from "@/lib/server/db.server";
import { HAS_MP, isMpStanding, registeredFor, wroteIn } from "./broadcasts";
import { EDM_ASK, FRONTIER_AI_LETTER_ASK, NEVER_ASKED } from "@/lib/asks/asks";
import { listAsks } from "@/lib/asks/records.server";
import { answerCondition, ASKED } from "@/lib/mailings/doc";
import { askChoices } from "@/lib/mailings/recipients.server";
import { politiciansCopy } from "@/lib/politicians/copy";
import { setStatus } from "@/lib/politicians/records.server";
import { SUPPORTER_FILTERS } from "@/lib/supporters/list-filters";
import { addRow, addTestLetter, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql } from "@/tests/build";
import { addFollower } from "@/tests/broadcast-fixtures";
import { audienceSizes, siteCampaigns, supporterAudience } from "./recipients.server";
import { exampleCampaigns } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/campaigns.examples";

const JO = "jo@pauseai.uk";
import { refreshSupportersList } from "@/lib/supporters/facts.server";
import { linkSupporters, supporterChoices } from "@/lib/supporters/records.server";
import { broadcastsCopy } from "./copy";

const copy = broadcastsCopy.broadcastPages;
const FILTER = { list: "supporters" as const, params: {} };
const EMAIL = { channel: "email" as const, topics: ["events" as const] };

describeWithDatabase("who a broadcast to supporters goes to", () => {
  useTestDatabase();

  it("fills in their fields, with a fallback for those without, and says how many lack each", async () => {
    await addRow("postcode_places", {
      postcode: "M11AE",
      latitude: 53.4794,
      longitude: -2.2353,
      place: "Manchester",
      region: "england",
      constituency: "Manchester Central",
      constituency_checked: true,
    });
    const jane = await addFollower("usr-1", "jane@example.com", "Jane Smith", { postcode: "M1 1AE" });
    const sam = await addFollower("usr-2", "sam@example.com", "");
    // One staff made, which has a page, as a link to write to their MP needs.
    await addRow("campaigns", {
      slug: "back-the-pause",
      title: "Back the pause",
      created_by: "jo@pauseai.uk",
      created_at: sql("now()"),
    });
    const { recipients, fields, conditions } = await supporterAudience(FILTER, EMAIL);
    expect(recipients.find((one) => one.id === jane)).toMatchObject({
      name: "Jane Smith",
      address: "jane@example.com",
      values: {
        firstName: "Jane",
        name: "Jane Smith",
      },
      meets: ["has:firstName", "has:name", "event:evt-1"],
    });
    expect(recipients.find((one) => one.id === sam)).toMatchObject({
      // No name, which the email's To is without; where its words name them, a fallback.
      name: null,
      values: { firstName: copy.fallbacks.firstName, name: copy.fallbacks.name },
    });
    expect(fields.map(({ id, lacking, fallback }) => ({ id, lacking, fallback }))).toEqual([
      { id: "firstName", lacking: 1, fallback: true },
      { id: "name", lacking: 1, fallback: true },
      // Manchester Central has no MP here, so nobody has one.
      { id: "mpName", lacking: 2, fallback: undefined },
      { id: "mpConstituency", lacking: 2, fallback: undefined },
      // No campaign has letters: the one staff made first, then the code's, which were made by no one.
      { id: "mpLink:back-the-pause", lacking: 2, fallback: undefined },
      { id: "mpLink:pause-superintelligence", lacking: 2, fallback: undefined },
      { id: "mpLink:regulate-letter-pm", lacking: 2, fallback: undefined },
      { id: "mpLink:support-sobel-bill", lacking: 2, fallback: undefined },
    ]);
    // A link to write to their MP is one lozenge, a campaign each in its menu, one staff made among them.
    expect(fields.find((one) => one.id === "mpLink:back-the-pause")).toMatchObject({
      label: copy.mpFieldWords.link("Back the pause"),
      group: copy.mpFieldWords.linkGroup,
      option: "Back the pause",
    });
    expect(conditions.find((one) => one.id === "event:evt-1")?.covers).toBe(2);
  });

  it("puts in an event's part only those going to it, whom Luma still lists as its guests", async () => {
    const jane = await addFollower("usr-1", "jane@example.com", "Jane Smith");
    const sam = await addFollower("usr-2", "sam@example.com", "Sam Jones");
    const ann = await addFollower("usr-3", "ann@example.com", "Ann Lee");
    await query("UPDATE luma_guests SET removed_at = now() WHERE user_id = 'usr-2'");
    await query("UPDATE luma_guests SET approval_status = 'waitlist' WHERE user_id = 'usr-3'");
    const { recipients, conditions } = await supporterAudience(FILTER, EMAIL);
    expect(recipients.find((one) => one.id === jane)!.meets).toContain(registeredFor("evt-1"));
    expect(recipients.find((one) => one.id === sam)!.meets).not.toContain(registeredFor("evt-1"));
    expect(recipients.find((one) => one.id === ann)!.meets).not.toContain(registeredFor("evt-1"));
    expect(conditions.find((one) => one.id === registeredFor("evt-1"))?.covers).toBe(1);
  });

  it("fills in the MP of the postcode that places them, and puts them in the part for those with an MP", async () => {
    await addRow("postcode_places", {
      postcode: "M11AE",
      latitude: 53.4794,
      longitude: -2.2353,
      place: "Manchester",
      region: "england",
      constituency: "Manchester Central",
      constituency_checked: true,
    });
    await addTestPolitician({ name: "Lucy Powell", constituency: "Manchester Central" });
    // A test MP is never anyone's.
    await addTestPolitician({
      name: "Signy McTestface",
      constituency: "Manchester Central",
      testPostcode: "ZZ99ZZ",
      airtableId: "recTest",
    });
    const jane = await addFollower("usr-1", "jane@example.com", "Jane Smith", { postcode: "m1 1ae" });
    const sam = await addFollower("usr-2", "sam@example.com", "Sam");
    const { recipients, fields, conditions } = await supporterAudience(FILTER, EMAIL);
    const theirs = recipients.find((one) => one.id === jane)!;
    expect(theirs.values.mpName).toBe("Lucy Powell");
    expect(theirs.values.mpConstituency).toBe("Manchester Central");
    expect(theirs.meets).toContain(HAS_MP);
    // The links are made as each copy goes, with its token.
    expect(theirs.values).not.toHaveProperty("mpLink:support-sobel-bill");
    const samValues = recipients.find((one) => one.id === sam)!;
    expect(samValues.values).not.toHaveProperty("mpName");
    expect(samValues.meets).not.toContain(HAS_MP);
    expect(fields.find((one) => one.id === "mpName")).toMatchObject({
      label: politiciansCopy.mpNameField,
      lacking: 1,
      onlyInPart: true,
    });
    expect(conditions.find((one) => one.id === HAS_MP)).toMatchObject({ label: copy.conditions.hasMp, covers: 1 });
  });

  it("puts those whose MP stands somewhere on an ask in its parts, of which those with no MP meet none", async () => {
    await addRow("postcode_places", {
      postcode: "M11AE",
      latitude: 53.4794,
      longitude: -2.2353,
      place: "Manchester",
      region: "england",
      constituency: "Manchester Central",
      constituency_checked: true,
    });
    const lucy = await addTestPolitician({ name: "Lucy Powell", constituency: "Manchester Central" });
    await setStatus(lucy, FRONTIER_AI_LETTER_ASK, { status: "signed", date: null, note: "" }, "jo@pauseai.uk");
    const jane = await addFollower("usr-1", "jane@example.com", "Jane Smith", { postcode: "M1 1AE" });
    const sam = await addFollower("usr-2", "sam@example.com", "Sam");
    const { recipients, conditions } = await supporterAudience(FILTER, EMAIL);
    const signed = answerCondition(FRONTIER_AI_LETTER_ASK, "signed");
    const theirs = recipients.find((one) => one.id === jane)!.meets;
    expect(theirs).toEqual(expect.arrayContaining([signed, answerCondition(FRONTIER_AI_LETTER_ASK, ASKED)]));
    expect(theirs).toContain(answerCondition(EDM_ASK, NEVER_ASKED));
    expect(recipients.find((one) => one.id === sam)!.meets.filter(isMpStanding)).toEqual([]);
    // As the politicians list offers it, worded for their MP; Except takes in only those with an MP who don't meet it.
    const ask = (await listAsks()).find((one) => one.slug === FRONTIER_AI_LETTER_ASK)!;
    const choice = askChoices([ask]).find((one) => one.id === signed)!;
    expect(conditions.find((one) => one.id === signed)).toEqual({
      id: signed,
      label: copy.conditions.mpStands(ask.title, choice.option),
      notLabel: copy.conditions.mpDoesNotStand(ask.title, choice.option),
      group: ask.title,
      parent: copy.conditions.mpAskGroup,
      option: choice.option,
      under: choice.under,
      covers: 1,
      among: 1,
    });
    expect(conditions.find((one) => one.id === answerCondition(EDM_ASK, NEVER_ASKED))).toMatchObject({
      covers: 1,
      among: 1,
    });
  });

  it("lists every campaign with a page on the site, those with no letters first, then the latest letter's", async () => {
    await addRow("campaigns", {
      slug: "stop-the-race",
      title: "Stop the race",
      created_by: JO,
      created_at: sql("now() - interval '1 day'"),
    });
    await addRow("campaigns", {
      slug: "back-the-pause",
      title: "Back the pause",
      created_by: JO,
      created_at: sql("now()"),
    });
    await addTestLetter({
      politicianId: await addTestPolitician(),
      campaign: "regulate-letter-pm",
      createdAt: "2026-11-03T10:00:00Z",
    });
    // Those staff made, the newest first, then the code's, which were made by no one, then the one with a letter.
    expect(await siteCampaigns()).toEqual([
      { slug: "back-the-pause", title: "Back the pause", lastLetterAt: null, onSite: true },
      { slug: "stop-the-race", title: "Stop the race", lastLetterAt: null, onSite: true },
      { slug: "pause-superintelligence", title: exampleCampaigns[2].title, lastLetterAt: null, onSite: true },
      { slug: "support-sobel-bill", title: exampleCampaigns[1].title, lastLetterAt: null, onSite: true },
      {
        slug: "regulate-letter-pm",
        title: exampleCampaigns[0].title,
        lastLetterAt: new Date("2026-11-03T10:00:00Z"),
        onSite: true,
      },
    ]);
  });

  it("puts those who wrote to their MP in a campaign, and who registered for an event, in its part", async () => {
    const jane = await addFollower("usr-1", "jane@example.com", "Jane");
    const sam = await addFollower("usr-2", "sam@example.com", "Sam");
    await addTestLetter({
      politicianId: await addTestPolitician(),
      senderName: "Jane",
      senderEmail: "jane@example.com",
      createdAt: "2026-11-03T10:00:00Z",
    });
    // Sam declined the event, so isn't counted as registered for it.
    await query("UPDATE luma_guests SET approval_status = 'declined' WHERE user_id = 'usr-2'");
    await linkSupporters();
    await refreshSupportersList();
    const { recipients, conditions } = await supporterAudience(FILTER, EMAIL);
    expect(recipients.find((one) => one.id === jane)!.meets).toEqual([
      "has:firstName",
      "has:name",
      wroteIn("regulate-letter-pm"),
      registeredFor("evt-1"),
    ]);
    expect(recipients.find((one) => one.id === sam)!.meets).toEqual(["has:firstName", "has:name"]);
    expect(conditions.find((one) => one.id === wroteIn("regulate-letter-pm"))).toEqual({
      id: "wrote:regulate-letter-pm",
      label: copy.conditions.wrote("Regulate AI developers now"),
      group: copy.conditions.wroteGroup,
      option: "Regulate AI developers now",
      // Its latest letter's day, said quietly after it.
      optionDetail: "3 Nov 2026",
      covers: 1,
    });
    expect(conditions.find((one) => one.id === registeredFor("evt-1"))).toEqual({
      id: "event:evt-1",
      label: copy.conditions.registered("evt-1"),
      group: copy.conditions.registeredGroup,
      option: "evt-1",
      optionDetail: "1 Oct 2026",
      searchable: true,
      covers: 1,
    });
    // Every campaign has its part, written in or not, as the Campaign filter offers it, by title.
    const campaigns = SUPPORTER_FILTERS({
      ...(await supporterChoices()),
      near: "",
      organisation: PAUSEAI_UK_ORGANISATION,
    }).find((filter) => filter.name === "campaign")!.options;
    expect(conditions.filter((one) => one.group === copy.conditions.wroteGroup).map((one) => one.option)).toEqual(
      campaigns.map((one) => one.label),
    );
    // Those with no letters come first, then the one Jane wrote in.
    expect(conditions.filter((one) => one.group === copy.conditions.wroteGroup).map((one) => one.covers)).toEqual([
      0, 0, 0, 0, 0, 1,
    ]);
  });

  it("goes once to someone with two addresses that said yes, at the one we saw most recently", async () => {
    const jane = await addFollower("usr-1", "zed@example.com", "Jane Smith");
    await addFollower("usr-2", "abe@example.com", "Jane Smith");
    // The first address alphabetically, from before the other.
    await query("UPDATE luma_people SET contact_since = '2026-08-01T00:00:00Z' WHERE user_id = 'usr-2'");
    await query("UPDATE supporter_links SET supporter_id = $1 WHERE luma_user_id = 'usr-2'", [jane]);
    await refreshSupportersList();
    const { recipients } = await supporterAudience(FILTER, EMAIL);
    expect(recipients.map((one) => [one.id, one.address])).toEqual([[jane, "zed@example.com"]]);
  });

  it("uses a number that said yes, for a text", async () => {
    await addFollower("usr-1", "jane@example.com", "Jane", { phone: "07700 900001" });
    const { recipients } = await supporterAudience(FILTER, { channel: "text", topics: ["events"] });
    expect(recipients.map((one) => one.address)).toEqual(["+447700900001"]);
  });

  it("goes to none with no yes, a stop or a blocked address", async () => {
    await addFollower("usr-1", "pat@example.com", "Pat", { follows: false });
    await addFollower("usr-2", "sam@example.com", "Sam");
    await addFollower("usr-3", "bob@example.com", "Bob");
    const problem = await addRow("email_problems", { address: "bob@example.com", at: "2026-10-13T00:00:00Z" });
    await addRow("email_blocks", { address: "bob@example.com", problem_id: problem.id });
    const nobody = await addFollower("usr-4", "nobody@example.com", "");
    // Sam unsubscribed on Luma, and no import has run since.
    await addRow("opt_outs", {
      address: "sam@example.com",
      list: "events",
      source: "luma-webhook",
      source_ref: "msg-1",
      unsubscribed_at: "2026-10-01T00:00:00Z",
    });
    const { recipients } = await supporterAudience(FILTER, { channel: "text", topics: ["newsletter"] });
    expect(recipients).toEqual([]);
    // Pat never said yes, Sam asked us to stop and Bob's address is blocked: only the one with no name goes.
    const email = await supporterAudience(FILTER, EMAIL);
    expect(email.recipients.map((one) => [one.id, one.name])).toEqual([[nobody, null]]);
  });

  const GOING = { channel: "email" as const, topics: [] };
  const TO_EVENT = { list: "supporters" as const, params: { event: "evt-1" } };

  /** Blocks an address, as one that bounced is. */
  const block = async (address: string) => {
    const problem = await addRow("email_problems", { address, at: "2026-10-13T00:00:00Z" });
    await addRow("email_blocks", { address, problem_id: problem.id });
  };

  it("sends an event message to everyone going to its events, whatever they've said, but for a blocked address", async () => {
    const jane = await addFollower("usr-1", "jane@example.com", "Jane Smith");
    // Never followed the calendar, so on none of our lists.
    const pat = await addFollower("usr-2", "pat@example.com", "Pat Brown", { follows: false });
    // Opted out of everything.
    const sam = await addFollower("usr-3", "sam@example.com", "Sam Jones");
    await addRow("opt_outs", {
      address: "sam@example.com",
      source: "link",
      source_ref: "msg-1",
      unsubscribed_at: "2026-10-01T00:00:00Z",
    });
    await addFollower("usr-4", "bob@example.com", "Bob");
    await block("bob@example.com");
    await addFollower("usr-5", "ann@example.com", "Ann");
    await query("UPDATE luma_guests SET approval_status = 'declined' WHERE user_id = 'usr-5'");
    await refreshSupportersList();

    const { recipients, offLists } = await supporterAudience(TO_EVENT, GOING);
    expect(recipients.map((one) => [one.id, one.address, one.topics]).sort()).toEqual(
      [
        [jane, "jane@example.com", []],
        [pat, "pat@example.com", []],
        [sam, "sam@example.com", []],
      ].sort(),
    );
    expect(recipients.find((one) => one.id === jane)!.meets).toContain(registeredFor("evt-1"));
    // Pat and Sam, whom no broadcast under a list reaches.
    expect(offLists).toBe(2);
    // Under a list, nobody is off it.
    expect((await supporterAudience(TO_EVENT, EMAIL)).offLists).toBe(0);
  });

  it("sends an event message to no one until it has an event, and narrows it by the list's other filters", async () => {
    await addFollower("usr-1", "jane@example.com", "Jane Smith");
    await addFollower("usr-2", "sam@example.com", "Sam Jones");
    expect((await supporterAudience(FILTER, GOING)).recipients).toEqual([]);
    // An event it leaves out is none to go to.
    expect((await supporterAudience({ list: "supporters", params: { event: "!evt-1" } }, GOING)).recipients).toEqual(
      [],
    );
    const narrowed = await supporterAudience({ list: "supporters", params: { event: "evt-1", q: "jane" } }, GOING);
    expect(narrowed.recipients.map((one) => one.name)).toEqual(["Jane Smith"]);
  });

  it("sends an event message once to someone going to two events, to their newest registration's address that isn't blocked", async () => {
    const jane = await addFollower("usr-1", "old@example.com", "Jane Smith");
    await addFollower("usr-2", "new@example.com", "Jane Smith");
    await addRow("luma_events", { id: "evt-2", name: "evt-2", url: "evt-2", start_at: "2026-10-02T18:00:00Z" });
    await query(
      "UPDATE luma_guests SET event_id = 'evt-2', registered_at = '2026-09-25T10:00:00Z' WHERE user_id = 'usr-2'",
    );
    await query("UPDATE supporter_links SET supporter_id = $1 WHERE luma_user_id = 'usr-2'", [jane]);
    await refreshSupportersList();
    const both = { list: "supporters" as const, params: { event: ["evt-1", "evt-2"] } };
    expect((await supporterAudience(both, GOING)).recipients.map((one) => [one.id, one.address])).toEqual([
      [jane, "new@example.com"],
    ]);
    await block("new@example.com");
    expect((await supporterAudience(both, GOING)).recipients.map((one) => one.address)).toEqual(["old@example.com"]);
  });

  it("texts an event message to the number each gave as they registered, and to none who gave none", async () => {
    await addFollower("usr-1", "jane@example.com", "Jane", { phone: "07700 900001" });
    await addFollower("usr-2", "sam@example.com", "Sam");
    const { recipients } = await supporterAudience(TO_EVENT, { channel: "text", topics: [] });
    expect(recipients.map((one) => one.address)).toEqual(["+447700900001"]);
  });

  it("counts several broadcasts' recipients at once, as each one's own count does", async () => {
    await addFollower("usr-1", "jane@example.com", "Jane Smith", { phone: "07700 900001" });
    await addFollower("usr-2", "sam@example.com", "Sam Jones");
    await addFollower("usr-3", "pat@example.com", "Pat Brown", { follows: false });
    const broadcasts = [
      { filter: FILTER, terms: EMAIL },
      { filter: FILTER, terms: { channel: "text" as const, topics: ["events" as const] } },
      { filter: { list: "supporters" as const, params: { q: "jane" } }, terms: EMAIL },
      { filter: { list: "supporters" as const, params: { q: "nobody" } }, terms: EMAIL },
      // An event message, which reaches Pat too; and one with no event yet.
      { filter: TO_EVENT, terms: GOING },
      { filter: FILTER, terms: GOING },
      { filter: { list: "supporters" as const, params: { q: "sam" } }, terms: EMAIL },
    ];
    const one = await Promise.all(
      broadcasts.map(async ({ filter, terms }) => (await supporterAudience(filter, terms)).recipients.length),
    );
    expect(one).toEqual([2, 1, 1, 0, 3, 0, 1]);
    expect(await audienceSizes(broadcasts)).toEqual(one);
    expect(await audienceSizes([])).toEqual([]);
  });
});
