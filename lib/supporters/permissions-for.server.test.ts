import { afterEach, expect, it, vi } from "vitest";
import type { Topic, Way } from "./contact-permissions";
import {
  addRow,
  addTestLetter,
  addTestMp,
  describeWithDatabase,
  importFromLuma,
  useTestDatabase,
} from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { query } from "@/lib/server/db.server";
import { permissionsFor } from "./permissions-for.server";
import { isInternational } from "@/lib/phone";
import { PHONE_NUMBERS } from "@/tests/phone-numbers";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";

/**
 * Luma accounts, imported from the calendar: each by its email, a contact
 * of the calendar since `since`, or with none, only a guest of an event; and
 * with a `phone`, a guest of it giving that number.
 */
async function luma(people: { email: string; since: string | null; phone?: string }[]) {
  const user = (email: string) => `usr-${email}`;
  const guests = people.flatMap(({ email, since, phone }) =>
    since && !phone
      ? []
      : [
          {
            ...lumaGuest("evt-1", { name: email, email, user: user(email) }, "2026-09-30T00:00:00Z"),
            ...(phone && { phone_number: phone }),
          },
        ],
  );
  vi.stubEnv("LUMA_API_KEY", "key");
  await importFromLuma({
    events: [lumaEvent("evt-1", "E", "2026-10-01T18:00:00Z", null, { guests })],
    contacts: people.flatMap(({ email, since }) =>
      since ? [{ id: user(email), user_id: user(email), email, name: email, created_at: since }] : [],
    ),
  });
}

type Civicrm = {
  phone?: string | null;
  intent?: string | null;
  joined?: string | null;
  newsletter?: string;
  volunteer?: string;
  flags?: Partial<Record<"on_hold" | "no_bulk_email" | "do_not_email" | "do_not_phone" | "do_not_sms", boolean>>;
  gone?: string | null;
};

let contactIds = 0;

/** A CiviCRM contact with `email`, every value as of `since`: on neither list, no flags and no details, unless told otherwise. */
async function civicrm(email: string, since: string, contact: Civicrm = {}) {
  const flags = { on_hold: false, no_bulk_email: false, do_not_email: false, do_not_phone: false, do_not_sms: false };
  Object.assign(flags, contact.flags);
  await addRow("civicrm_contacts", {
    contact_id: ++contactIds,
    airtable_id: null,
    email,
    on_hold: flags.on_hold,
    on_hold_since: since,
    no_bulk_email: flags.no_bulk_email,
    no_bulk_email_since: since,
    do_not_email: flags.do_not_email,
    do_not_email_since: since,
    do_not_phone: flags.do_not_phone,
    do_not_phone_since: since,
    do_not_sms: flags.do_not_sms,
    do_not_sms_since: since,
    newsletter: contact.newsletter ?? "not_on_list",
    newsletter_since: since,
    volunteer_updates: contact.volunteer ?? "not_on_list",
    volunteer_updates_since: since,
    first_seen_at: since,
    gone_at: contact.gone ?? null,
    phone: contact.phone ?? null,
    intent: contact.intent ?? null,
    joined_date: contact.joined ?? null,
  });
}

/** An entry on `form` from `email`, giving `phone`, with the consent box ticked or not. */
async function formEntry(email: string, form: string, phone: string | null, consent: boolean, at: string) {
  await addRow("form_entries", { form, created_at: at, name: "X", email, phone, contact_consent: consent });
}

/** A letter from `email`, with the consent box ticked or not. */
async function letter(mp: number, email: string, consent: boolean, at: string) {
  await addTestLetter({
    politicianId: mp,
    senderEmail: email,
    contactConsent: consent,
    postmarkMailbox: `${email}-${at}`,
    createdAt: at,
  });
}

/** An opt-out of `list` by `way` from `source`, lifted at `resubscribedAt` if given. */
async function optOut(
  address: string,
  at: string,
  { list = "events", way = "email", source = "luma-webhook", resubscribedAt = null as string | null } = {},
) {
  await addRow("opt_outs", {
    address,
    list,
    way,
    source,
    source_ref: `w-${address}-${list}-${at}`,
    unsubscribed_at: at,
    resubscribed_at: resubscribedAt,
  });
}

/** A block on an address, from a problem of `kind`. */
async function block(address: string, kind: string, at: string) {
  const problem = await addRow("email_problems", { at, address, kind, reason: "", can_reset: kind !== "complaint" });
  await addRow("email_blocks", { address, problem_id: problem.id });
}

/** One address's answer for a topic by email, as [send, reason, at, source]; undefined when it has none. */
async function answer(address: string, topic: Topic) {
  const found = (await permissionsFor([address])).find((p) => p.topic === topic);
  return found && [found.send, found.reason, found.at && new Date(found.at).toISOString(), found.source];
}

/** One number's answer for a topic by a way, as [send, reason, at, source]; undefined when it has none. */
async function phoneAnswer(number: string, topic: Topic, way: Way = "text") {
  const found = (await permissionsFor([], [number])).find((p) => p.topic === topic && p.way === way);
  return found && [found.send, found.reason, found.at && new Date(found.at).toISOString(), found.source];
}

describeWithDatabase("permissionsFor", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  it("answers each address in the order asked, then each number, a topic at a time, text before call", async () => {
    await luma([{ email: "b@example.com", since: "2026-09-01T00:00:00Z" }]);
    await civicrm("a@example.com", "2026-11-01T00:00:00Z", { newsletter: "subscribed", volunteer: "subscribed" });
    await civicrm("v@example.com", "2026-09-12T00:00:00Z", {
      phone: "+447700900030",
      intent: "volunteer",
      joined: "2026-09-12",
    });
    expect(
      (await permissionsFor([" A@Example.com", "b@example.com", "nobody@example.com"], ["+447700900030"])).map((p) => [
        p.address,
        p.topic,
        p.way,
        p.channel,
        p.send,
      ]),
    ).toEqual([
      ["a@example.com", "newsletter", "email", "email", "yes"],
      ["a@example.com", "volunteering", "email", "email", "yes"],
      ["b@example.com", "events", "email", "email", "yes"],
      ["+447700900030", "newsletter", "text", "phone", "yes"],
      ["+447700900030", "volunteering", "text", "phone", "yes"],
      ["+447700900030", "volunteering", "call", "phone", "yes"],
    ]);
  });

  it("says yes to the newsletter by email for a box ticked on any of our forms or a paper sign-up, and the latest says", async () => {
    const mp = await addTestMp();
    await letter(mp, "asked@example.com", true, "2026-10-01T00:00:00Z");
    expect(await answer("asked@example.com", "newsletter")).toEqual([
      "yes",
      "asked",
      "2026-10-01T00:00:00.000Z",
      "email-your-mp",
    ]);
    // A later box left unticked doesn't undo it, as it isn't a stop.
    await letter(mp, "asked@example.com", false, "2026-10-20T00:00:00Z");
    expect((await answer("asked@example.com", "newsletter"))?.slice(0, 2)).toEqual(["yes", "asked"]);
    // Only boxes left unticked: why not.
    await letter(mp, "declined@example.com", false, "2026-10-01T00:00:00Z");
    expect(await answer("declined@example.com", "newsletter")).toEqual([
      "no",
      "declined",
      "2026-10-01T00:00:00.000Z",
      "email-your-mp",
    ]);
    await formEntry("paper@example.com", "paper-signup", null, true, "2026-11-01T12:00:00Z");
    expect(await answer("paper@example.com", "newsletter")).toEqual([
      "yes",
      "asked",
      "2026-11-01T12:00:00.000Z",
      "paper-signup",
    ]);
  });

  it("says yes to the newsletter by email for every CiviCRM member, but one unsubscribed from its list or gone", async () => {
    await civicrm("on@example.com", "2026-11-01T00:00:00Z", { newsletter: "subscribed", joined: "2026-10-03" });
    await civicrm("never@example.com", "2026-11-01T00:00:00Z", { newsletter: "not_opted_in" });
    await civicrm("gone@example.com", "2026-11-01T00:00:00Z", {
      newsletter: "subscribed",
      gone: "2026-11-05T00:00:00Z",
    });
    await civicrm("off@example.com", "2026-11-01T00:00:00Z", { newsletter: "unsubscribed" });
    await optOut("off2@example.com", "2026-11-02T00:00:00Z", { list: "newsletter", source: "civicrm" });
    expect(await answer("on@example.com", "newsletter")).toEqual([
      "yes",
      "member",
      "2026-10-03T00:00:00.000Z",
      "civicrm",
    ]);
    // Whether or not they ticked "Keep me informed"; with no day they joined, since a pull first returned them.
    expect(await answer("never@example.com", "newsletter")).toEqual([
      "yes",
      "member",
      "2026-11-01T00:00:00.000Z",
      "civicrm",
    ]);
    expect(await answer("gone@example.com", "newsletter")).toEqual([
      "no",
      "left",
      "2026-11-05T00:00:00.000Z",
      "civicrm",
    ]);
    // CiviCRM's unsubscribe becomes an opt-out of ours (recordCivicrmLists()), so alone it's no answer.
    expect(await answer("off@example.com", "newsletter")).toBeUndefined();
    expect(await answer("off2@example.com", "newsletter")).toEqual([
      "no",
      "unsubscribed",
      "2026-11-02T00:00:00.000Z",
      "civicrm",
    ]);
  });

  it("weighs a stop against a yes by which came later, a stop winning a tie", async () => {
    const mp = await addTestMp();
    // Unsubscribed in CiviCRM after ticking a box, then ticked another.
    await letter(mp, "kit@example.com", true, "2026-10-01T00:00:00Z");
    await optOut("kit@example.com", "2026-10-10T00:00:00Z", { list: "newsletter", source: "civicrm" });
    expect((await answer("kit@example.com", "newsletter"))?.slice(0, 2)).toEqual(["no", "unsubscribed"]);
    await letter(mp, "kit@example.com", true, "2026-10-20T00:00:00Z");
    expect((await answer("kit@example.com", "newsletter"))?.slice(0, 3)).toEqual([
      "yes",
      "asked",
      "2026-10-20T00:00:00.000Z",
    ]);
    await optOut("tie@example.com", "2026-10-01T00:00:00Z", { list: "newsletter", source: "civicrm" });
    await letter(mp, "tie@example.com", true, "2026-10-01T00:00:00Z");
    expect((await answer("tie@example.com", "newsletter"))?.slice(0, 2)).toEqual(["no", "unsubscribed"]);
    // Of two yeses, the latest.
    await civicrm("owen@example.com", "2026-11-01T00:00:00Z", { newsletter: "not_opted_in" });
    await letter(mp, "owen@example.com", true, "2026-10-01T00:00:00Z");
    expect((await answer("owen@example.com", "newsletter"))?.slice(0, 2)).toEqual(["yes", "member"]);
  });

  it("says yes to the newsletter for a letter on pauseai.info's earlier form before it had a consent box", async () => {
    // Writing was the yes on the form as it was then; on the form with a box, an unticked box is a no.
    await formEntry("early@example.com", "web-form-before-box", null, true, "2026-09-22T00:00:00Z");
    await formEntry("late@example.com", "web-form", null, false, "2026-09-23T00:00:00Z");
    expect(await answer("early@example.com", "newsletter")).toEqual([
      "yes",
      "asked",
      "2026-09-22T00:00:00.000Z",
      "web-form-before-box",
    ]);
    expect((await answer("late@example.com", "newsletter"))?.slice(0, 2)).toEqual(["no", "declined"]);
  });

  it("says yes to the newsletter for volunteering chosen on the preferences page, unless they've opted out of it", async () => {
    const choose = (address: string, way: Way, at: string) =>
      addRow("preference_choices", { address, way, topic: "volunteering", wording: "w", chosen_at: at });
    await choose("vol@example.com", "email", "2026-11-01T00:00:00Z");
    await choose("+447700900040", "text", "2026-11-01T00:00:00Z");
    await choose("+447700900040", "call", "2026-11-01T00:00:00Z");
    await choose("out@example.com", "email", "2026-11-03T00:00:00Z");
    await optOut("out@example.com", "2026-11-02T00:00:00Z", { list: "newsletter", source: "link" });
    expect(await answer("vol@example.com", "newsletter")).toEqual([
      "yes",
      "volunteered",
      "2026-11-01T00:00:00.000Z",
      "preferences",
    ]);
    expect((await phoneAnswer("+447700900040", "newsletter"))?.slice(0, 2)).toEqual(["yes", "volunteered"]);
    expect(await phoneAnswer("+447700900040", "newsletter", "call")).toBeUndefined();
    expect((await answer("out@example.com", "newsletter"))?.slice(0, 2)).toEqual(["no", "unsubscribed"]);
  });

  it("stops every topic by email for a block, then CiviCRM's Do not email, then No bulk emails, whatever was said", async () => {
    const mp = await addTestMp();
    const addresses = ["blocked@example.com", "dne@example.com", "nbe@example.com"];
    for (const address of addresses) await letter(mp, address, true, "2026-10-01T00:00:00Z");
    await luma(addresses.map((email) => ({ email, since: "2026-09-01T00:00:00Z" })));
    await block("blocked@example.com", "complaint", "2026-10-05T00:00:00Z");
    await civicrm("blocked@example.com", "2026-11-01T00:00:00Z", { flags: { do_not_email: true } });
    // A flag on a contact that's gone still stops.
    await civicrm("dne@example.com", "2026-11-01T00:00:00Z", {
      flags: { do_not_email: true, no_bulk_email: true },
      gone: "2026-11-02T00:00:00Z",
    });
    await civicrm("nbe@example.com", "2026-11-01T00:00:00Z", {
      flags: { no_bulk_email: true },
      newsletter: "subscribed",
    });
    for (const topic of ["newsletter", "events"] as const) {
      expect(await answer("blocked@example.com", topic)).toEqual([
        "no",
        "blocked",
        "2026-10-05T00:00:00.000Z",
        "complaint",
      ]);
      expect(await answer("dne@example.com", topic)).toEqual([
        "no",
        "do-not-email",
        "2026-11-01T00:00:00.000Z",
        "civicrm",
      ]);
      expect(await answer("nbe@example.com", topic)).toEqual([
        "no",
        "no-bulk-email",
        "2026-11-01T00:00:00.000Z",
        "civicrm",
      ]);
    }
  });

  it("takes nothing from a contact CiviCRM no longer returns", async () => {
    await civicrm("gil@example.com", "2026-11-01T00:00:00Z", {
      newsletter: "subscribed",
      gone: "2026-11-05T00:00:00Z",
    });
    expect(await answer("gil@example.com", "newsletter")).toEqual([
      "no",
      "left",
      "2026-11-05T00:00:00.000Z",
      "civicrm",
    ]);
  });

  it("emails about events the calendar's contacts, however long ago they joined, not those who unsubscribed or never were", async () => {
    // Everyone's on Luma before anyone opts out, as an import after would see who came back (recordContactsPass).
    await luma([
      { email: "follower@example.com", since: "2026-09-01T00:00:00Z" },
      { email: "left@example.com", since: "2026-09-01T00:00:00Z" },
      { email: "back@example.com", since: "2026-09-01T00:00:00Z" },
      { email: "guest@example.com", since: null },
      { email: "updates-off@example.com", since: "2026-09-01T00:00:00Z" },
      { email: "rejoined@example.com", since: "2026-10-05T00:00:00Z" },
    ]);
    await optOut("left@example.com", "2026-10-01T00:00:00Z");
    await optOut("back@example.com", "2026-10-01T00:00:00Z", { resubscribedAt: "2026-10-05T00:00:00Z" });
    expect(await answer("follower@example.com", "events")).toEqual([
      "yes",
      "following",
      "2026-09-01T00:00:00.000Z",
      "luma",
    ]);
    expect(await answer("left@example.com", "events")).toEqual([
      "no",
      "unsubscribed",
      "2026-10-01T00:00:00.000Z",
      "luma-webhook",
    ]);
    expect((await answer("back@example.com", "events"))?.slice(0, 2)).toEqual(["yes", "following"]);
    expect(await answer("guest@example.com", "events")).toEqual(["no", "not-following", null, "luma"]);

    // A no to the newsletter is a no to events, though they're on the calendar; a later yes to events wins.
    await optOut("updates-off@example.com", "2026-10-01T00:00:00Z", { list: "newsletter", source: "link" });
    expect(await answer("updates-off@example.com", "events")).toEqual([
      "no",
      "unsubscribed",
      "2026-10-01T00:00:00.000Z",
      "link",
    ]);
    await optOut("rejoined@example.com", "2026-10-01T00:00:00Z", { list: "newsletter", source: "link" });
    expect((await answer("rejoined@example.com", "events"))?.slice(0, 2)).toEqual(["yes", "following"]);
  });

  it("gives a Luma number its account's answer for events by text, and texts the march's numbers until its day ends", async () => {
    await luma([
      { email: "pat@example.com", since: "2026-09-20T00:00:00Z", phone: "+447700900020" },
      { email: "tom@example.com", since: "2026-09-20T00:00:00Z", phone: "+447700900021" },
      { email: "never@example.com", since: null, phone: "+447700900022" },
    ]);
    await optOut("tom@example.com", "2026-10-23T00:00:00Z");
    expect(await phoneAnswer("+447700900020", "events")).toEqual([
      "yes",
      "following",
      "2026-09-20T00:00:00.000Z",
      "luma",
    ]);
    expect(await phoneAnswer("+447700900021", "events")).toEqual([
      "no",
      "unsubscribed",
      "2026-10-23T00:00:00.000Z",
      "luma",
    ]);
    expect(await phoneAnswer("+447700900022", "events")).toEqual(["no", "not-following", null, "luma"]);
    expect(await phoneAnswer("+447700900020", "events", "call")).toBeUndefined();

    // A number given on a march's sign-up, but not November 2026's, which asked for it for the day alone, nor
    // another form's.
    await formEntry("a@example.com", "march-freeze", "+447700900023", false, "2026-12-01T00:00:00Z");
    await formEntry("m@example.com", "march-2026-11", "+447700900024", false, "2026-11-01T00:00:00Z");
    await formEntry("p@example.com", "paper-signup", "+447700900025", false, "2026-11-01T00:00:00Z");
    expect(await phoneAnswer("+447700900023", "events")).toEqual([
      "yes",
      "gave-number",
      "2026-12-01T00:00:00.000Z",
      "march-freeze",
    ]);
    expect(await phoneAnswer("+447700900024", "events")).toBeUndefined();
    expect(await phoneAnswer("+447700900025", "events")).toBeUndefined();
  });

  it("takes the box on the next march's sign-up as on the last's, and its number for texts about events either way", async () => {
    await formEntry("a@example.com", "march-freeze", "+447700900040", true, "2026-12-01T00:00:00Z");
    await formEntry("b@example.com", "march-freeze", "+447700900041", false, "2026-12-01T00:00:00Z");
    expect(await phoneAnswer("+447700900040", "newsletter")).toEqual([
      "yes",
      "asked",
      "2026-12-01T00:00:00.000Z",
      "march-freeze",
    ]);
    expect((await phoneAnswer("+447700900041", "newsletter"))?.slice(0, 2)).toEqual(["no", "declined"]);
    expect(await phoneAnswer("+447700900041", "events")).toEqual([
      "yes",
      "gave-number",
      "2026-12-01T00:00:00.000Z",
      "march-freeze",
    ]);
  });

  it("emails the newsletter to an address given on a form where giving it is the yes, ticked or not, till they unsubscribe", async () => {
    await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      await formEntry("jane@example.com", "march-freeze", "+12025550101", false, "2026-12-01T00:00:00Z");
      await formEntry("john@example.com", "march-freeze", null, true, "2026-12-02T00:00:00Z");
      expect(await answer("jane@example.com", "newsletter")).toEqual([
        "yes",
        "gave-email",
        "2026-12-01T00:00:00.000Z",
        "march-freeze",
      ]);
      expect((await answer("john@example.com", "newsletter"))?.slice(0, 2)).toEqual(["yes", "gave-email"]);
      await optOut("jane@example.com", "2026-12-03T00:00:00Z", { list: "newsletter", source: "link" });
      expect((await answer("jane@example.com", "newsletter"))?.slice(0, 2)).toEqual(["no", "unsubscribed"]);
    });
    // At PauseAI UK, the London 2027 march's address is a yes only with its box ticked.
    await formEntry("ann@example.com", "march-freeze", null, false, "2026-12-01T00:00:00Z");
    expect((await answer("ann@example.com", "newsletter"))?.slice(0, 2)).toEqual(["no", "declined"]);
  });

  it("texts the newsletter to a number given with a ticked box on a form whose box covers texts", async () => {
    await formEntry("m@example.com", "march-2026-11", "+447700900030", true, "2026-11-01T00:00:00Z");
    await formEntry("d@example.com", "march-2026-11", "+447700900031", false, "2026-11-01T00:00:00Z");
    await formEntry("l@example.com", "email-your-mp", "+447700900032", true, "2026-11-01T00:00:00Z");
    expect(await phoneAnswer("+447700900030", "newsletter")).toEqual([
      "yes",
      "asked",
      "2026-11-01T00:00:00.000Z",
      "march-2026-11",
    ]);
    expect((await phoneAnswer("+447700900031", "newsletter"))?.slice(0, 2)).toEqual(["no", "declined"]);
    expect(await phoneAnswer("+447700900032", "newsletter")).toBeUndefined();
    expect(await phoneAnswer("+447700900030", "newsletter", "call")).toBeUndefined();
  });

  it("emails about volunteering CiviCRM's volunteer list, and calls and texts volunteers' numbers but for CiviCRM's flags", async () => {
    await civicrm("jane@example.com", "2026-11-01T00:00:00Z", { volunteer: "subscribed" });
    await civicrm("kit@example.com", "2026-11-01T00:00:00Z", { volunteer: "unsubscribed" });
    await optOut("kit@example.com", "2026-11-01T00:00:00Z", { list: "volunteering", source: "civicrm" });
    expect((await answer("jane@example.com", "volunteering"))?.slice(0, 2)).toEqual(["yes", "subscribed"]);
    expect((await answer("kit@example.com", "volunteering"))?.slice(0, 2)).toEqual(["no", "unsubscribed"]);

    // Numbers CiviCRM gives, with what each contact said they wanted to do.
    const contact = (email: string, phone: string, more: Civicrm = {}) =>
      civicrm(email, "2026-11-01T00:00:00Z", { phone, intent: "volunteer", joined: "2026-09-12", ...more });
    await contact("cv@example.com", "+447700900050");
    await contact("cl@example.com", "+447700900051", { intent: "lead" });
    await contact("ca@example.com", "+447700900052", { intent: "act_now" });
    await contact("ct@example.com", "+447700900053", { intent: null, joined: "2025-06-06" });
    await contact("cn@example.com", "+447700900054", { intent: null });
    await contact("cg@example.com", "+447700900055", { gone: "2026-11-02T00:00:00Z" });
    await contact("cs@example.com", "+447700900056", { flags: { do_not_sms: true } });
    await contact("cp@example.com", "+447700900057", { flags: { do_not_phone: true } });
    await contact("cx@example.com", "+447700900058", { intent: null, joined: null });
    expect(await phoneAnswer("+447700900050", "volunteering", "call")).toEqual([
      "yes",
      "volunteered",
      "2026-09-12T00:00:00.000Z",
      "civicrm",
    ]);
    expect((await phoneAnswer("+447700900051", "volunteering", "call"))?.slice(0, 2)).toEqual(["yes", "volunteered"]);
    expect(await phoneAnswer("+447700900052", "volunteering", "call")).toEqual([
      "no",
      "not-volunteer",
      "2026-09-12T00:00:00.000Z",
      "civicrm",
    ]);
    // Before the join form asked, no intent was the Tally form's volunteers.
    expect((await phoneAnswer("+447700900053", "volunteering", "call"))?.slice(0, 2)).toEqual(["yes", "volunteered"]);
    expect((await phoneAnswer("+447700900054", "volunteering", "call"))?.slice(0, 2)).toEqual(["no", "not-volunteer"]);
    expect(await phoneAnswer("+447700900055", "volunteering", "call")).toEqual([
      "no",
      "left",
      "2026-11-02T00:00:00.000Z",
      "civicrm",
    ]);
    // Do not SMS doesn't stop calls; Do not phone does.
    expect((await phoneAnswer("+447700900056", "volunteering", "call"))?.slice(0, 1)).toEqual(["yes"]);
    expect(await phoneAnswer("+447700900057", "volunteering", "call")).toEqual([
      "no",
      "do-not-phone",
      "2026-11-01T00:00:00.000Z",
      "civicrm",
    ]);
    // With no day they joined, it's when a pull first returned them.
    expect(await phoneAnswer("+447700900058", "volunteering", "call")).toEqual([
      "no",
      "not-volunteer",
      "2026-11-01T00:00:00.000Z",
      "civicrm",
    ]);

    // Texts about volunteering go to the same numbers, but for "Do not SMS" rather than "Do not phone".
    expect(await phoneAnswer("+447700900050", "volunteering", "text")).toEqual([
      "yes",
      "volunteered",
      "2026-09-12T00:00:00.000Z",
      "civicrm",
    ]);
    expect((await phoneAnswer("+447700900052", "volunteering", "text"))?.slice(0, 2)).toEqual(["no", "not-volunteer"]);
    expect((await phoneAnswer("+447700900055", "volunteering", "text"))?.slice(0, 2)).toEqual(["no", "left"]);
    expect((await phoneAnswer("+447700900056", "volunteering", "text"))?.slice(0, 2)).toEqual(["no", "do-not-sms"]);
    expect((await phoneAnswer("+447700900057", "volunteering", "text"))?.slice(0, 2)).toEqual(["yes", "volunteered"]);

    // A volunteer's number has newsletter texts too; anyone else's none.
    expect(await phoneAnswer("+447700900050", "newsletter")).toEqual([
      "yes",
      "volunteered",
      "2026-09-12T00:00:00.000Z",
      "civicrm",
    ]);
    expect(await phoneAnswer("+447700900052", "newsletter")).toBeUndefined();
    expect((await phoneAnswer("+447700900055", "newsletter"))?.slice(0, 2)).toEqual(["no", "left"]);
    expect((await phoneAnswer("+447700900056", "newsletter"))?.slice(0, 2)).toEqual(["no", "do-not-sms"]);
  });

  it("answers an address or number known only by a stop, and one known of with nothing said only if stopped", async () => {
    const permission = async (topic: Topic, way: Way, address: string) =>
      (await query("SELECT * FROM contact_permission($1, $2, $3)", [topic, way, address]))[0];
    await optOut("all@example.com", "2026-10-01T00:00:00Z", { list: "all", source: "preferences" });
    expect(await permission("newsletter", "email", "all@example.com")).toEqual({
      send: "no",
      reason: "do-not-email",
      at: new Date("2026-10-01T00:00:00Z"),
      source: "preferences",
    });
    expect(await permission("newsletter", "email", "nobody@example.com")).toBeUndefined();
    // A number whose texts all stopped has each topic's stop; a member's who isn't a volunteer, none.
    await optOut("+447700900060", "2026-10-01T00:00:00Z", { list: "all", way: "text", source: "whatsapp" });
    expect((await phoneAnswer("+447700900060", "events"))?.slice(0, 2)).toEqual(["no", "unsubscribed"]);
    await civicrm("m@example.com", "2026-11-01T00:00:00Z", { phone: "+447700900061", intent: "act_now" });
    expect(await phoneAnswer("+447700900061", "newsletter")).toBeUndefined();
    await civicrm("s@example.com", "2026-11-01T00:00:00Z", {
      phone: "+447700900062",
      intent: "act_now",
      flags: { do_not_sms: true },
    });
    expect((await phoneAnswer("+447700900062", "newsletter"))?.slice(0, 2)).toEqual(["no", "do-not-sms"]);
  });

  it("lists each opt-out that's the answer now", async () => {
    await luma([{ email: "gone@example.com", since: "2026-09-20T00:00:00Z", phone: "+447700900031" }]);
    await optOut("gone@example.com", "2026-10-23T00:00:00Z");
    await optOut("blocked@example.com", "2026-10-23T00:00:00Z");
    await block("blocked@example.com", "hard", "2026-10-24T00:00:00Z");
    await optOut("+447700900050", "2026-10-23T00:00:00Z", { list: "newsletter", way: "text", source: "civicrm" });
    expect(await query("SELECT way, topic, address, source FROM contact_unsubscribes ORDER BY address")).toEqual([
      { way: "text", topic: "newsletter", address: "+447700900050", source: "civicrm" },
      { way: "email", topic: "events", address: "gone@example.com", source: "luma-webhook" },
    ]);
  });

  it("keeps as a number just what isInternational() takes, refusing any other", async () => {
    const values = PHONE_NUMBERS.flatMap(([typed, number]) => (number ? [typed, number] : [typed]));
    const kept = async (value: string) =>
      query("SELECT $1::phone AS n", [value]).then(
        () => true,
        (error: unknown) => {
          expect(String(error)).toMatch(/phone_check/);
          return false;
        },
      );
    for (const value of values) expect(await kept(value), value).toBe(isInternational(value));
  });

  it("refuses a number not in international format wherever one is kept", async () => {
    await expect(
      query(
        "INSERT INTO form_entries (form, name, email, phone, contact_consent) VALUES ('march-2026-11', 'J', 'j@example.com', '07700 900123', true)",
      ),
    ).rejects.toThrow(/phone_check/);
    await expect(
      query("INSERT INTO unreachable_numbers (provider, number) VALUES ('whatsapp', '447700900123')"),
    ).rejects.toThrow(/phone_check/);
    await query("INSERT INTO unreachable_numbers (provider, number) VALUES ('whatsapp', '+447700900123')");
  });
});
