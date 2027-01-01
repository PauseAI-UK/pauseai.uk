import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { TEXT_PROVIDERS, type Provider } from "@/lib/providers";
import type { StopReason } from "./statuses";
import { describe, expect, it, vi } from "vitest";
import { daysInWords, SENDING_DAYS } from "./days";
import { EMPTY_MAILING_DOC, letterFor, type MailingDoc, type MailingInline } from "@/lib/mailings/doc";
import { NOT_ASK_SLUGS } from "@/lib/asks/asks";
import { toText } from "@/lib/letters/format";
import {
  bodyFor,
  isMpStanding,
  registeredFor,
  wroteIn,
  fakeRecipient,
  fieldWords,
  fieldsAsWords,
  HAS_MP,
  isMpField,
  MPS_OWN,
  mpLinksAmong,
  mpFieldSeenWithoutMp,
  mpLink,
  mpLinkCampaign,
  problemPlaces,
  withLinksAsWords,
  firstNameOf,
  approvalProblems,
  firstWords,
  hasWords,
  broadcastStart,
  hasField,
  textCost,
  broadcastScheduleProblems,
  misplacedFields,
  sameTemplate,
  sameWords,
  templateWords,
  writtenFields,
  rejectionWords,
  broadcastTerms,
  choiceTerms,
  consentChoice,
  eventsOf,
  onlyWithMp,
  goingChoice,
  termsValues,
  toGoing,
  sendingDays,
  sendingPause,
  sendingStopsAt,
  finishAt,
  approvalEndsAt,
  FINISH_CHOICES,
  finishFits,
  finishKept,
  textSender,
  waitEndsAt,
  type SchedulingBroadcast,
} from "./broadcasts";
import { broadcastsCopy } from "./copy";
import { politiciansCopy } from "@/lib/politicians/copy";

describe("firstNameOf", () => {
  it.each([
    ["Jane Smith", "Jane"],
    ["Jane", "Jane"],
    ["  Jane   Smith  ", "Jane"],
    ["Jane\tSmith", "Jane"],
    ["Mary Ann Smith", "Mary"],
    ["Jane-Marie Smith", "Jane-Marie"],
    ["Zoë Brown", "Zoë"],
    ["Siân Jones", "Siân"],
    ["José García", "José"],
    ["O'Neill", "O'Neill"],
    ["Jo", "Jo"],
  ])("takes the first word of %j: %j", (name, first) => {
    expect(firstNameOf(name)).toBe(first);
  });

  it.each([
    ["jane smith", "Jane"],
    ["JANE SMITH", "Jane"],
    ["jane", "Jane"],
    ["JANE", "Jane"],
    ["jean-luc picard", "Jean-Luc"],
    ["JEAN-LUC PICARD", "Jean-Luc"],
    ["d'arcy", "D'Arcy"],
    ["d’arcy", "D’Arcy"],
    ["zoë", "Zoë"],
    ["ÉLODIE MARTIN", "Élodie"],
    ["jo SMITH", "Jo"],
  ])("writes a first name typed all in one case as names are written: %j is %j", (name, first) => {
    expect(firstNameOf(name)).toBe(first);
  });

  it.each([
    ["McKenzie Smith", "McKenzie"],
    ["DeShawn Jones", "DeShawn"],
    ["JoAnne Smith", "JoAnne"],
    ["jANE Smith", "jANE"],
  ])("keeps one typed in mixed case as it is: %j is %j", (name, first) => {
    expect(firstNameOf(name)).toBe(first);
  });

  it.each([
    "Mr Smith",
    "Mrs Jane Smith",
    "Ms Smith",
    "Miss Jane Smith",
    "Mx Sam Smith",
    "Dr Jane Smith",
    "Dr. Jane Smith",
    "DR JANE SMITH",
    "dr jane smith",
    "Prof Jane Smith",
    "Prof. Smith",
    "Professor Jane Smith",
    "Sir Keir Example",
    "Rev Jane Smith",
    "Revd Jane Smith",
    "Reverend Jane Smith",
    "Lord Example",
    "Lady Jane Example",
    "Dame Jane Example",
    "Cllr Jane Smith",
    "Councillor Jane Smith",
  ])("has none when the name starts with a title: %j", (name) => {
    expect(firstNameOf(name)).toBeUndefined();
  });

  it.each(["J Smith", "J. Smith", "j smith", "J.R. Smith", "J.R Smith", "j.r. smith", "J", "É. Martin"])(
    "has none when the name starts with initials: %j",
    (name) => {
      expect(firstNameOf(name)).toBeUndefined();
    },
  );

  it.each(["jane.smith@example.com", "Jane Smith jane@example.com", "jane_smith", "Jane Smith 2", "jsmith1984"])(
    "has none when the name looks like an address or a username: %j",
    (name) => {
      expect(firstNameOf(name)).toBeUndefined();
    },
  );

  it.each([null, undefined, "", "   ", "\t"])("has none with no name: %j", (name) => {
    expect(firstNameOf(name)).toBeUndefined();
  });

  it.each(["AB Smith", "AB", "XY", "CD", "QR Smith", "PP Smith"])(
    "has none when the first word is two capitals, initials without full stops: %j",
    (name) => {
      expect(firstNameOf(name)).toBeUndefined();
    },
  );

  it.each(["bd", "xz Smith", "pq", "Gh Smith", "Kv"])(
    "has none when the first word is two letters with no vowel, initials too: %j",
    (name) => {
      expect(firstNameOf(name)).toBeUndefined();
    },
  );

  it.each([
    ["Al Smith", "Al"],
    ["Ed", "Ed"],
    ["Em", "Em"],
    ["mo", "Mo"],
    ["Jo Smith", "Jo"],
    ["Ty Smith", "Ty"],
  ])("keeps a two-letter first name with a vowel, typed as a name: %j is %j", (name, first) => {
    expect(firstNameOf(name)).toBe(first);
  });

  it.each(["-", "--- Smith", "!!!", ". Smith", "’"])("has none when the first word has no letter: %j", (name) => {
    expect(firstNameOf(name)).toBeUndefined();
  });

  it.each(["Jane(Sam)", "Jane! Smith", "Jane/Sam Smith", "★Jane", "Jane, Smith", "Jane&Sam"])(
    "has none when the first word has anything but letters, hyphens, apostrophes and full stops: %j",
    (name) => {
      expect(firstNameOf(name)).toBeUndefined();
    },
  );

  it.each(["JaneTheGreat", "PauseAIExampleTown", "JaneSmith", "McKenzie", "jANE"])(
    "has none for one word with a capital after a small letter inside it, as a username has: %j",
    (name) => {
      expect(firstNameOf(name)).toBeUndefined();
    },
  );

  it.each([
    ["O'Neill", "O'Neill"],
    ["Jean-Luc", "Jean-Luc"],
    ["D’Arcy", "D’Arcy"],
    ["Janesmith", "Janesmith"],
  ])("keeps one word whose capitals come after a hyphen or an apostrophe: %j is %j", (name, first) => {
    expect(firstNameOf(name)).toBe(first);
  });

  it.each([
    "The Smiths",
    "the smiths",
    "London Example Events",
    "Example Club",
    "PauseAI London",
    "Example Ltd",
    "Example Limited",
    "Example Inc",
    "Leeds Group",
    "Outreach Team",
    "Example Society",
    "Example Network",
    "Example Association",
    "Example Committee",
    "Example Foundation",
    "Example Institute",
    "Example University",
  ])("has none for an organisation's or a household's name: %j", (name) => {
    expect(firstNameOf(name)).toBeUndefined();
  });

  it.each([
    ["Theo Smith", "Theo"],
    ["Theresa Clubb", "Theresa"],
    ["Jane Teams", "Jane"],
    ["Jane Grouper", "Jane"],
  ])("doesn't take a name for an organisation's for having one in part: %j is %j", (name, first) => {
    expect(firstNameOf(name)).toBe(first);
  });

  it.each([
    ["梁宇震", "梁宇震"],
    ["Νίκος Παππάς", "Νίκος"],
    ["ΝΊΚΟΣ ΠΑΠΠΆΣ", "Νίκος"],
    ["Åsa Lindqvist", "Åsa"],
  ])("takes names in other scripts as they come, or with their case written as names: %j is %j", (name, first) => {
    expect(firstNameOf(name)).toBe(first);
  });

  it("doesn't take a name that only starts like a title or an initial for one", () => {
    expect(firstNameOf("Drew Smith")).toBe("Drew");
    expect(firstNameOf("Missy Smith")).toBe("Missy");
    expect(firstNameOf("Sirius Black")).toBe("Sirius");
    expect(firstNameOf("Lorde")).toBe("Lorde");
    expect(firstNameOf("Jo. Smith")).toBe("Jo.");
  });
});

const WORDS: MailingDoc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }] };

describe("broadcastTerms", () => {
  it("takes the channel and topics from topics answered yes by one way, a number's being by text", () => {
    expect(broadcastTerms("email:newsletter:yes")).toEqual({ channel: "email", topics: ["newsletter"] });
    expect(broadcastTerms(["text:events:yes"])).toEqual({ channel: "text", topics: ["events"] });
    // Any of them, by one channel, in TOPICS' order whatever the filter's.
    expect(broadcastTerms(["email:volunteering:yes", "email:newsletter:yes", "email:events:yes"])).toEqual({
      channel: "email",
      topics: ["newsletter", "events", "volunteering"],
    });
  });

  it("ignores what the filter leaves out", () => {
    expect(broadcastTerms(["email:newsletter:yes", "!email:events:yes"])).toEqual({
      channel: "email",
      topics: ["newsletter"],
    });
  });

  it("gives none without topics answered yes by one way, as not sure isn't enough, nor calls", () => {
    expect(broadcastTerms(undefined)).toBeUndefined();
    expect(broadcastTerms("nonsense")).toBeUndefined();
    expect(broadcastTerms("email:newsletter:unsure")).toBeUndefined();
    expect(broadcastTerms("email:newsletter")).toBeUndefined();
    expect(broadcastTerms(["email:newsletter:yes", "text:events:yes"])).toBeUndefined();
    expect(broadcastTerms(["email:newsletter:yes", "email:events:unsubscribed"])).toBeUndefined();
    expect(broadcastTerms("call:volunteering:yes")).toBeUndefined();
  });
});

describe("an event message's terms", () => {
  it("is under no topics, which tells it from a broadcast under a list", () => {
    expect(toGoing({ topics: [] })).toBe(true);
    expect(toGoing({ topics: ["newsletter"] })).toBe(false);
  });

  it("has no Consent filter's values, and a choice in the writer of its own, by its channel, read back", () => {
    expect(termsValues({ channel: "email", topics: [] })).toEqual([]);
    expect(consentChoice({ channel: "email", topics: [] })).toBe("email:going");
    expect(consentChoice({ channel: "text", topics: [] })).toBe(goingChoice("text"));
    expect(choiceTerms("email:going")).toEqual({ channel: "email", topics: [] });
    expect(choiceTerms("text:going")).toEqual({ channel: "text", topics: [] });
    // A list's choice is its Consent filter's values, read back as before.
    const list = { channel: "email" as const, topics: ["newsletter" as const, "events" as const] };
    expect(choiceTerms(consentChoice(list))).toEqual(list);
    expect(choiceTerms("call:going")).toBeUndefined();
  });

  it("goes to those going to its Event filter's events, not those the filter leaves out", () => {
    expect(eventsOf({ event: ["evt-1", "!evt-2", "evt-3"] })).toEqual(["evt-1", "evt-3"]);
    expect(eventsOf({ event: "evt-1" })).toEqual(["evt-1"]);
    expect(eventsOf({ event: "!evt-2" })).toEqual([]);
    expect(eventsOf({})).toEqual([]);
  });

  it("finds only those with an MP by the MP filter's Any MP or particular MPs, not by one leaving them out", () => {
    expect(onlyWithMp({ mp: "any" })).toBe(true);
    expect(onlyWithMp({ mp: ["12", "34"] })).toBe(true);
    expect(onlyWithMp({ mp: "!any" })).toBe(false);
    expect(onlyWithMp({ mp: "!12" })).toBe(false);
    expect(onlyWithMp({ event: "evt-1" })).toBe(false);
  });
});

it("says what texts cost, and at what rate", () => {
  const cost = broadcastsCopy.broadcastPages.cost;
  expect(textCost(100, PAUSEAI_UK_ORGANISATION)).toEqual({
    about: "About £4.58",
    rate: "4.58p each, rate as at 1 Oct 2026",
  });
  expect(
    textCost(100, { ...ALLIANCE_ORGANISATION, texts: { provider: "whatsapp", each: 2.5, since: "2026-07-01" } }),
  ).toEqual({
    about: cost.text("$", "2.50"),
    rate: cost.textRate(2.5, "¢", "Jul 1, 2026"),
  });
  expect(textCost(100, ALLIANCE_ORGANISATION)).toBeNull();
});

describe("a text's sender", () => {
  it("is the name, then the number, a dot between", () => {
    expect(textSender("PauseAI UK", "+447700900000", "GB")).toBe("PauseAI UK · 07700 900000");
  });
});

it("names the condition for having a field", () => {
  expect(hasField("mp")).toBe("has:mp");
});

describe("firstWords", () => {
  const doc = (text: string): MailingDoc => ({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Hi " },
          { type: "field", attrs: { field: "firstName" } },
          { type: "hardBreak" },
        ],
      },
      {
        type: "paragraph",
        content: [
          { type: "field", attrs: { field: "other" } },
          { type: "text", text },
        ],
      },
    ],
  });

  it("says a field by its label, or its ID with none, each paragraph after the last", () => {
    expect(firstWords(doc(" there"), { firstName: "first name" })).toBe("Hi {first name} {other} there");
  });

  it("stops at a length, saying there's more", () => {
    const words = firstWords(doc(` ${"word ".repeat(40)}`), {});
    expect(words.length).toBeLessThanOrEqual(81);
    expect(words.endsWith("…")).toBe(true);
  });
});

describe("hasWords", () => {
  const none = { subject: "", body: EMPTY_MAILING_DOC, templateId: null };

  it("is a subject, a template, or words that aren't a new email's start", () => {
    expect(hasWords(none)).toBe(false);
    expect(hasWords({ ...none, body: broadcastStart("March to Freeze AI") })).toBe(false);
    expect(hasWords({ ...none, subject: " " })).toBe(false);
    expect(hasWords({ ...none, subject: "Events" })).toBe(true);
    expect(hasWords({ ...none, templateId: 1 })).toBe(true);
    expect(
      hasWords({
        ...none,
        body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }] },
      }),
    ).toBe(true);
  });
});

describe("fakeRecipient", () => {
  it("is someone made up, with each field met theirs and each other the fallback, an address for the channel", () => {
    const one = fakeRecipient(["has:firstName", "wrote:regulate-letter-pm"], "email", ["firstName"]);
    expect(one).toMatchObject({
      name: "Jane Smith",
      address: "jane.smith@example.com",
      meets: ["has:firstName", "wrote:regulate-letter-pm"],
    });
    expect(one.values).toEqual({
      firstName: "Jane",
      name: broadcastsCopy.broadcastPages.fallbacks.name,
    });
    expect(fakeRecipient([], "text", []).address).toBe("+447700900123");
  });

  it("has a made-up MP, and links to write to them that fill nothing in for the words' links, only when they have an MP", () => {
    const fields = ["mpName", "mpLink:support-sobel-bill", "mpLink:made-by-staff"];
    const values = fakeRecipient([HAS_MP], "email", fields).values;
    expect(values).toMatchObject({
      mpName: "Sam Taylor",
      mpConstituency: "Exampleton North",
      "mpLink:support-sobel-bill": "https://pauseai.uk/write/A9A9A9A9A9A9A9A9A9A9A9A9/support-sobel-bill",
      "mpLink:made-by-staff": "https://pauseai.uk/write/A9A9A9A9A9A9A9A9A9A9A9A9/made-by-staff",
    });
    expect(values).not.toHaveProperty("mpLink:regulate-letter-pm");
    expect(fakeRecipient([], "email", fields).values).not.toHaveProperty("mpName");
  });
});

describe("the fields about the reader's MP", () => {
  it("are the MP's name and a link for each campaign, all needing an MP", () => {
    expect(MPS_OWN).toEqual(["mpName", "mpConstituency"]);
    expect([...MPS_OWN, "mpLink:made-by-staff"].map(hasField)).toEqual([HAS_MP, HAS_MP, HAS_MP]);
    expect(mpLinksAmong(["firstName", "mpName", "mpLink:made-by-staff"])).toEqual(["mpLink:made-by-staff"]);
    expect(hasField("firstName")).toBe("has:firstName");
    expect(isMpField("firstName")).toBe(false);
    expect(mpLink("support-sobel-bill")).toBe("mpLink:support-sobel-bill");
    expect(mpLinkCampaign("mpLink:support-sobel-bill")).toBe("support-sobel-bill");
    expect(mpLinkCampaign("mpName")).toBeUndefined();
  });

  it("each have words, as a template's row says them, a link's by its campaign's title", () => {
    const words = fieldWords([{ slug: "made-by-staff", title: "Back the pause" }]);
    expect(words.mpName).toBe(politiciansCopy.mpNameField);
    expect(words.mpConstituency).toBe(politiciansCopy.fields.constituency);
    expect(fieldsAsWords(words).values["mpLink:made-by-staff"]).toBe(
      `{${broadcastsCopy.broadcastPages.mpFieldWords.link("Back the pause")}}`,
    );
    expect(words).not.toHaveProperty("mpLink:support-sobel-bill");
  });
});

describe("mpFieldSeenWithoutMp", () => {
  const field = (name: string): MailingInline => ({ type: "field", attrs: { field: name } });
  const words = (...content: MailingInline[]) => ({ type: "paragraph" as const, content });
  const part = (condition: string, ...content: MailingInline[]) => ({
    type: "onlyFor" as const,
    attrs: { condition },
    content: [words(...content)],
  });
  const doc = (...content: MailingDoc["content"]): MailingDoc => ({ type: "doc", content });

  it("is so of a field about the MP outside a part for those with one, or in a part for another condition", () => {
    expect(mpFieldSeenWithoutMp(doc(words(field("mpName"))))).toBe(true);
    expect(mpFieldSeenWithoutMp(doc(part("wrote:regulate-letter-pm", field("mpLink:support-sobel-bill"))))).toBe(true);
    expect(mpFieldSeenWithoutMp(doc(part(`!${HAS_MP}`, field("mpName"))))).toBe(true);
  });

  it("isn't so of one in a part for those with an MP, or of other fields anywhere", () => {
    expect(mpFieldSeenWithoutMp(doc(words(field("firstName")), part(HAS_MP, field("mpName"))))).toBe(false);
  });

  it("isn't so of a text's second version for those with an MP, but is of one for another condition", () => {
    expect(mpFieldSeenWithoutMp(doc(words(field("mpName"))), HAS_MP)).toBe(false);
    expect(mpFieldSeenWithoutMp(doc(words(field("mpName"))), "has:firstName")).toBe(true);
  });

  it("isn't so in a part, Only or Except, or a text's second version, about where their MP stands on an ask", () => {
    expect(mpFieldSeenWithoutMp(doc(part("edm:signed", field("mpName"))))).toBe(false);
    expect(mpFieldSeenWithoutMp(doc(part("!edm:signed", field("mpName"))))).toBe(false);
    expect(mpFieldSeenWithoutMp(doc(words(field("mpName"))), "edm:never")).toBe(false);
  });
});

describe("a part about where the reader's MP stands on an ask", () => {
  const part = (condition: string, text: string) => ({
    type: "onlyFor" as const,
    attrs: { condition },
    content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
  });
  const body: MailingDoc = {
    type: "doc",
    content: [part("edm:signed", "Signed"), part("!edm:signed", "Not signed"), part("!wrote:x", "Didn't write")],
  };
  const words = (meets: string[]) => toText(letterFor(bodyFor(body, { values: {}, meets }), { values: {}, meets }));

  it("is any condition but the broadcast's own, whose words no ask's slug can be", () => {
    expect(isMpStanding("edm:signed")).toBe(true);
    expect(isMpStanding("!edm:never")).toBe(true);
    for (const own of [HAS_MP, hasField("firstName"), wroteIn("x"), registeredFor("evt-1")]) {
      expect(isMpStanding(own)).toBe(false);
      expect(NOT_ASK_SLUGS).toContain(own.split(":")[0]);
    }
  });

  it("goes to a reader whose MP meets it, or with Except, whose MP doesn't", () => {
    expect(words([HAS_MP, "edm:signed"])).toBe("Signed\n\nDidn't write");
    expect(words([HAS_MP])).toBe("Not signed\n\nDidn't write");
  });

  it("never goes to a reader with no MP, Only or Except, while the broadcast's own parts do", () => {
    expect(words([])).toBe("Didn't write");
  });
});

describe("withLinksAsWords", () => {
  it("shows each link to write to their MP as its words, for someone with an MP", () => {
    const merge = { values: { firstName: "Jane", mpName: "Sam Taylor" }, meets: [HAS_MP] };
    const words = fieldWords([{ slug: "made-by-staff", title: "Back the pause" }]);
    expect(withLinksAsWords(merge, words).values).toEqual({
      firstName: "Jane",
      mpName: "Sam Taylor",
      "mpLink:made-by-staff": `{${words["mpLink:made-by-staff"]}}`,
    });
    const without = { values: { firstName: "Jane" }, meets: [] };
    expect(withLinksAsWords(without, words)).toBe(without);
  });
});

describe("daysInWords", () => {
  it("says a number of days in words, but a large one in figures", () => {
    expect(daysInWords(1)).toBe("one day");
    expect(daysInWords(7)).toBe("seven days");
    expect(daysInWords(12)).toBe("12 days");
  });
});

describe("sendingDays", () => {
  it("is one day while what's left today is enough, then one more for each day's limit after", () => {
    expect(sendingDays(1800, 1800, 1800)).toBe(1);
    expect(sendingDays(1801, 1800, 1800)).toBe(2);
    expect(sendingDays(10, 0, 1800)).toBe(2);
    expect(sendingDays(3600, 0, 1800)).toBe(3);
    expect(sendingDays(3601, 0, 1800)).toBe(4);
    expect(sendingDays(250, 100, 50)).toBe(4);
    expect(sendingDays(1_000_000, null, null)).toBe(1);
    expect(sendingDays(1_000_000, 0, null)).toBe(1);
  });
});

describe("sendingPause", () => {
  const dueAt = new Date("2026-11-07T07:18:00Z");
  const timed = { dueAt, finishMinutes: null, endsAt: null, afterDays: null };
  const going = {
    state: "sending",
    provider: "whatsapp" as Provider,
    sentFrom: "+447700900000" as string | null,
    dueAt,
    finishMinutes: null as number | null,
    endsAt: null,
    afterDays: null as number | null,
    waitingSince: null,
    waitReason: null as StopReason | null,
    waitSaid: null,
    restingUntil: null,
    toGo: 3,
    held: 0,
    heldTill: null,
    atLimit: false,
    ready: true,
  };

  it("is none for one going out, or one not scheduled or sending, whatever else is so", () => {
    expect(sendingPause(going)).toBeNull();
    const since = new Date("2026-11-08T07:18:00Z");
    for (const state of ["draft", "sent", "cancelled"]) {
      expect(sendingPause({ ...going, state, waitingSince: since, restingUntil: since, atLimit: true })).toBeNull();
    }
  });

  it("is waiting for CiviCRM first, for one scheduled or sending, till the wait ends", () => {
    const since = new Date("2026-11-08T07:18:00Z");
    const waiting = { ...going, waitingSince: since, waitSaid: "Down", restingUntil: since, atLimit: true };
    expect(sendingPause({ ...waiting, waitReason: "civicrm" })).toEqual({
      kind: "waiting",
      reason: "civicrm",
      said: "Down",
      endsAt: waitEndsAt(since, timed),
    });
    expect(sendingPause({ ...waiting, state: "scheduled", waitReason: "pull" })).toEqual({
      kind: "waiting",
      reason: "pull",
      said: "Down",
      endsAt: waitEndsAt(since, timed),
    });
  });

  it("is waiting for WhatsApp's approval, past its time, till it stops trying", () => {
    const since = new Date("2026-11-07T07:33:00Z");
    const waiting = {
      ...going,
      state: "scheduled",
      waitingSince: since,
      waitReason: "approval" as const,
      finishMinutes: 600,
    };
    expect(sendingPause(waiting)).toEqual({
      kind: "waiting",
      reason: "approval",
      said: null,
      endsAt: new Date("2026-11-07T17:18:00Z"),
    });
  });

  it("is nothing else for one scheduled", () => {
    const until = new Date("2026-11-08T07:43:00Z");
    expect(sendingPause({ ...going, state: "scheduled", restingUntil: until, toGo: 0, heldTill: until })).toBeNull();
    expect(sendingPause({ ...going, state: "scheduled", atLimit: true })).toBeNull();
    // One sending with no time, which none has, is none either.
    expect(sendingPause({ ...going, dueAt: null, atLimit: true })).toBeNull();
  });

  it("is resting, then held, then at its limit", () => {
    const until = new Date("2026-11-08T07:43:00Z");
    const heldTill = new Date("2026-11-09T10:07:00Z");
    const all = { ...going, restingUntil: until, toGo: 0, held: 2, heldTill, atLimit: true };
    expect(sendingPause(all)).toEqual({ kind: "resting", until });
    expect(sendingPause({ ...all, restingUntil: null })).toEqual({
      kind: "held",
      held: 2,
      until: heldTill,
      stopsAt: sendingStopsAt(timed),
    });
    // With any that can go now, the held ones don't pause it.
    expect(sendingPause({ ...all, restingUntil: null, toGo: 1 })).toEqual({ kind: "limit", provider: "whatsapp" });
    expect(sendingPause({ ...all, restingUntil: null, heldTill: null })).toEqual({
      kind: "limit",
      provider: "whatsapp",
    });
    expect(sendingPause({ ...all, restingUntil: null, toGo: 1, atLimit: false })).toBeNull();
  });

  it("is its provider unready, as a Gmail no longer connected, before its limit, and says where it's from", () => {
    const gmail = { ...going, provider: "gmail" as Provider, sentFrom: "hello@pauseai.uk", ready: false };
    expect(sendingPause({ ...gmail, atLimit: true })).toEqual({
      kind: "unready",
      provider: "gmail",
      from: "hello@pauseai.uk",
    });
    // One with no address, as a text with no number, is from nowhere.
    expect(sendingPause({ ...gmail, sentFrom: null })).toMatchObject({ kind: "unready", from: "" });
    // Resting after its sends failed says so first.
    const until = new Date("2026-11-08T07:43:00Z");
    expect(sendingPause({ ...gmail, restingUntil: until })).toEqual({ kind: "resting", until });
  });

  it("is delayed for one sent with emails delayed, till its days run out, and only that", () => {
    const sent = { ...going, state: "sent", provider: "postmark" as Provider, toGo: 0, held: 45, atLimit: true };
    expect(sendingPause(sent)).toEqual({ kind: "delayed", delayed: 45, stopsAt: sendingStopsAt(timed) });
    // None delayed, it's done.
    expect(sendingPause({ ...sent, held: 0 })).toBeNull();
    // One sent with no time, which none has, is none either.
    expect(sendingPause({ ...sent, dueAt: null })).toBeNull();
    // Stopped, it waits on nothing.
    expect(sendingPause({ ...sent, state: "cancelled" })).toBeNull();
  });
});

describe("a broadcast's finish", () => {
  const dueAt = new Date("2026-11-07T07:18:00Z");
  const at = (iso: string) => new Date(iso);

  it("is seven days after its time, or the minutes after it it keeps", () => {
    expect(finishAt({ dueAt, finishMinutes: null })).toEqual(at("2026-11-14T07:18:00Z"));
    expect(finishAt({ dueAt, finishMinutes: 90 })).toEqual(at("2026-11-07T08:48:00Z"));
  });

  it("is a rolling one's end, whatever its time and finish, or never, with none", () => {
    const endsAt = at("2027-02-25T00:00:00Z");
    expect(sendingStopsAt({ dueAt, finishMinutes: 90, endsAt, afterDays: 1 })).toEqual(endsAt);
    expect(sendingStopsAt({ dueAt, finishMinutes: null, endsAt: null, afterDays: 1 })).toBeNull();
    expect(sendingStopsAt({ dueAt, finishMinutes: 90, endsAt: null, afterDays: null })).toEqual(
      at("2026-11-07T08:48:00Z"),
    );
  });

  it("waits for WhatsApp's approval till its finish, or for one with no end, as long as for CiviCRM", () => {
    const since = at("2026-11-07T08:18:00Z");
    expect(approvalEndsAt(since, { dueAt, finishMinutes: 90, endsAt: null, afterDays: null })).toEqual(
      at("2026-11-07T08:48:00Z"),
    );
    expect(approvalEndsAt(since, { dueAt, finishMinutes: null, endsAt: null, afterDays: 1 })).toEqual(
      at("2026-11-10T08:18:00Z"),
    );
    // A wait for CiviCRM ends WAIT_DAYS on, for one with no end.
    expect(waitEndsAt(since, { dueAt, finishMinutes: null, endsAt: null, afterDays: 1 })).toEqual(
      at("2026-11-10T08:18:00Z"),
    );
  });

  it("is chosen as half a day, or one to seven days, the most kept as none", () => {
    expect(FINISH_CHOICES).toEqual([720, 1440, 2880, 4320, 5760, 7200, 8640, 10080]);
    expect(finishFits(null)).toBe(true);
    expect(finishFits(720)).toBe(true);
    expect(finishFits(90)).toBe(false);
    expect(finishKept(10080)).toBeNull();
    expect(finishKept(720)).toBe(720);
  });

  it("ends a wait for CiviCRM at the finish, if that's sooner", () => {
    const since = at("2026-11-07T08:18:00Z");
    expect(waitEndsAt(since, { dueAt, finishMinutes: null, endsAt: null, afterDays: null })).toEqual(
      at("2026-11-10T08:18:00Z"),
    );
    expect(waitEndsAt(since, { dueAt, finishMinutes: 24 * 60, endsAt: null, afterDays: null })).toEqual(
      at("2026-11-08T07:18:00Z"),
    );
  });
});

describe("broadcastScheduleProblems", () => {
  const good: SchedulingBroadcast = {
    channel: "email",
    provider: "postmark",
    subject: "Hello",
    title: "Hello",
    body: WORDS,
    dueAt: new Date("2099-01-01T09:18:00Z"),
    finishMinutes: null,
    rolling: null,
    afterOffered: true,
    recipients: 3,
    noEvents: false,
    onlyWithMp: false,
    writing: false,
    unknown: [],
    ready: true,
    remaining: null,
    daily: null,
    approved: true,
    sameWords: false,
    numbered: true,
    sends: true,
    header: null,
    place: null,
    pictureId: null,
    buttons: [],
    textVersion: null,
  };

  it("finds nothing wrong with one ready to go, even with no Gmail connected", () => {
    expect(broadcastScheduleProblems(good)).toEqual([]);
  });

  it("says everything that stops an email", () => {
    expect(
      broadcastScheduleProblems({
        ...good,
        subject: " ",
        body: EMPTY_MAILING_DOC,
        dueAt: null,
        recipients: 0,
        unknown: ["event=gone"],
        sends: false,
      }),
    ).toEqual(["unknown-filter", "no-recipients", "no-subject", "no-letter", "no-time", "cannot-send"]);
  });

  it("says an event message has no event yet, rather than that there's nobody to send to", () => {
    expect(broadcastScheduleProblems({ ...good, recipients: 0, noEvents: true })).toEqual(["no-events"]);
    // Said under Send test, as there's no copy to test till its foot has an event to name.
    expect(problemPlaces(["no-events", "no-time"], false)).toEqual({
      approval: [],
      preview: ["no-events"],
      send: ["fix-preview", "no-time"],
    });
  });

  it("wants a text to have a template and no subject", () => {
    expect(broadcastScheduleProblems({ ...good, channel: "text", provider: "whatsapp", subject: "" })).toEqual([]);
    expect(
      broadcastScheduleProblems({
        ...good,
        channel: "text",
        provider: "whatsapp",
        subject: "",
        body: EMPTY_MAILING_DOC,
      }),
    ).toEqual(["no-template"]);
  });

  it("lets words go for approval with nothing stopping them but the time", () => {
    expect(approvalProblems(["no-time", "time-passed"])).toEqual([]);
    expect(approvalProblems(["no-recipients", "no-time", "no-number"])).toEqual(["no-recipients", "no-number"]);
  });

  it("wants new words for a text named, as they're a template's", () => {
    expect(
      broadcastScheduleProblems({ ...good, channel: "text", provider: "whatsapp", approved: false, title: " " }),
    ).toEqual(["no-name"]);
    expect(broadcastScheduleProblems({ ...good, channel: "text", provider: "whatsapp", title: "" })).toEqual([]);
  });

  it("puts WhatsApp's code for a rejection in plain words, or gives one it doesn't know as it is", () => {
    const words = broadcastsCopy.notifications.templateRejectedWhy;
    expect(rejectionWords("INVALID_FORMAT")).toBe(words.reasons.INVALID_FORMAT);
    expect(rejectionWords("SOMETHING_NEW")).toBe(words.other("SOMETHING_NEW"));
    expect(rejectionWords(null)).toBe(words.other("NONE"));
  });

  it("won't send new words for approval with a field at the start or end, two together, or one twice, as WhatsApp rejects them", () => {
    const field = (name: string): MailingInline => ({ type: "field", attrs: { field: name } });
    const text = (words: string): MailingInline => ({ type: "text", text: words });
    const words = (...content: MailingInline[]): MailingDoc => ({
      type: "doc",
      content: [{ type: "paragraph", content }],
    });
    const problems = (body: MailingDoc, approved = false) =>
      broadcastScheduleProblems({ ...good, channel: "text", provider: "whatsapp", approved, body });
    expect(problems(words(text("Hi "), field("firstName"), text(", see you there.")))).toEqual([]);
    expect(problems(words(field("firstName"), text(", see you there.")))).toEqual(["field-edge"]);
    expect(problems(words(text("See you there, "), field("firstName")))).toEqual(["field-edge"]);
    expect(problems(words(text("Hi "), field("firstName"), text(" "), field("lastName"), text("!")))).toEqual([
      "fields-together",
    ]);
    expect(problems(words(field("firstName"), field("lastName")))).toEqual(["field-edge", "fields-together"]);
    expect(
      problems(words(text("Hi "), field("firstName"), text(", your name is "), field("firstName"), text("."))),
    ).toEqual(["field-twice"]);
    // Two fields, each once, aren't twice.
    expect(problems(words(text("Hi "), field("firstName"), text(", or "), field("name"), text(" in full.")))).toEqual(
      [],
    );
    // An approved template is WhatsApp's to judge, and an email takes fields anywhere.
    expect(problems(words(field("firstName"), text(" hi")), true)).toEqual([]);
    expect(broadcastScheduleProblems({ ...good, body: words(field("firstName")) })).toEqual([]);
    expect(misplacedFields(words(text("No fields here")))).toEqual({ atEdge: false, together: false, twice: false });
  });

  it("schedules a text whose words WhatsApp hasn't approved, as scheduling sends them for approval", () => {
    expect(broadcastScheduleProblems({ ...good, channel: "text", provider: "whatsapp", approved: false })).toEqual([]);
    expect(
      broadcastScheduleProblems({
        ...good,
        channel: "text",
        provider: "whatsapp",
        approved: false,
        numbered: false,
        recipients: 0,
        dueAt: null,
      }),
    ).toEqual(["no-recipients", "no-number", "no-time"]);
  });

  it("wants a rolling one's end, if it has one, still to come, and what it counts from, and nothing of a time", () => {
    const rolling = { afterDays: 1, afterWhat: "event-signup", endsAt: new Date("2099-02-25T00:00:00Z") };
    const keeps = { ...good, rolling, dueAt: null, recipients: 0, remaining: 0, daily: 1 };
    // No one yet is fine, as it adds people as they come; nor is it too slow, as it has till its end.
    expect(broadcastScheduleProblems(keeps)).toEqual([]);
    expect(broadcastScheduleProblems({ ...keeps, dueAt: new Date("2000-01-01T00:00:00Z") })).toEqual([]);
    expect(broadcastScheduleProblems({ ...keeps, rolling: { ...rolling, endsAt: null } })).toEqual([]);
    expect(
      broadcastScheduleProblems({ ...keeps, rolling: { ...rolling, endsAt: new Date("2000-01-01T00:00:00Z") } }),
    ).toEqual(["end-passed"]);
    expect(broadcastScheduleProblems({ ...keeps, afterOffered: false })).toEqual(["after-gone"]);
    // Its end doesn't stop new words going for approval, as its time doesn't.
    expect(approvalProblems(["end-passed"])).toEqual([]);
  });

  it("wants it to have time to all go before it stops trying, each part day a whole one", () => {
    // 3,600 at Gmail's limit, none left today: three days, today's the first.
    const big = { ...good, recipients: 3600, remaining: 0, daily: 1800 };
    expect(broadcastScheduleProblems(big)).toEqual([]);
    expect(broadcastScheduleProblems({ ...big, finishMinutes: 2 * 24 * 60 + 1 })).toEqual([]);
    expect(broadcastScheduleProblems({ ...big, finishMinutes: 2 * 24 * 60 })).toEqual(["too-slow"]);
  });

  it("won't send for approval new words an approved template has already, but a chosen template is fine", () => {
    expect(
      broadcastScheduleProblems({ ...good, channel: "text", provider: "whatsapp", approved: false, sameWords: true }),
    ).toEqual(["same-words"]);
    expect(broadcastScheduleProblems({ ...good, channel: "text", provider: "whatsapp", sameWords: true })).toEqual([]);
  });

  it("finds new words a template has already (sameWords): the very words, fields and all, ignoring space at the ends", () => {
    const field = (name: string): MailingInline => ({ type: "field", attrs: { field: name } });
    const text = (words: string): MailingInline => ({ type: "text", text: words });
    const words = (...content: MailingInline[]): MailingDoc => ({
      type: "doc",
      content: [{ type: "paragraph", content }],
    });
    const hi = words(text("Hi "), field("firstName"), text(", see you there."));
    expect(
      sameWords(hi, [words(text("Something else")), words(text("Hi "), field("firstName"), text(", see you there. "))]),
    ).toBe(true);
    expect(sameWords(hi, [words(text("Hi "), field("name"), text(", see you there."))])).toBe(false);
    expect(sameWords(hi, [])).toBe(false);
    // Links to write to their MP in two campaigns staff made are two fields, though no campaign in the code.
    const write = (slug: string) => words(text("Write "), field(`mpLink:${slug}`), text(" today."));
    expect(sameWords(write("made-by-staff"), [write("made-by-staff")])).toBe(true);
    expect(sameWords(write("made-by-staff"), [write("another-made")])).toBe(false);
  });

  it("says a text's fields as their words for staff (templateWords), a link to write to their MP by its campaign's title", () => {
    const body: MailingDoc = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "field", attrs: { field: "mpLink:made-by-staff" } }] }],
    };
    const words = fieldWords([{ slug: "made-by-staff", title: "Back the pause" }]);
    expect(templateWords(body, words)).toBe(`{${words["mpLink:made-by-staff"]}}`);
  });

  it("finds the fields of a broadcast's words, its own and a text's second version's (writtenFields)", () => {
    const body = (field: string): MailingDoc => ({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "field", attrs: { field } }] }],
    });
    expect(writtenFields({ body: body("firstName") })).toEqual(["firstName"]);
    expect(writtenFields({ body: body("firstName"), textVersion: null })).toEqual(["firstName"]);
    expect(writtenFields({ body: body("firstName"), textVersion: { body: body("mpLink:made-by-staff") } })).toEqual([
      "firstName",
      "mpLink:made-by-staff",
    ]);
  });

  it("finds two texts one template (sameTemplate) when their words, top, and buttons' words and addresses are the same", () => {
    const one = { body: WORDS, header: "location" as const, buttons: [{ text: "Coming" }, { text: "Not coming" }] };
    expect(sameTemplate(one, { ...one, buttons: [{ text: " Coming " }, { text: "Not coming" }] })).toBe(true);
    expect(sameTemplate(one, { ...one, body: EMPTY_MAILING_DOC })).toBe(false);
    expect(sameTemplate(one, { ...one, header: null })).toBe(false);
    expect(sameTemplate(one, { ...one, buttons: [{ text: "Coming" }] })).toBe(false);
    expect(sameTemplate(one, { ...one, buttons: [{ text: "Not coming" }, { text: "Coming" }] })).toBe(false);
  });

  it("finds two texts one template whose link buttons open the same addresses, as WhatsApp orders them", () => {
    const link = { text: "Read", url: "https://pauseai.uk/news" };
    const one = { body: WORDS, header: null, buttons: [link, { text: "Coming" }] };
    expect(
      sameTemplate(one, { ...one, buttons: [{ text: "Coming" }, { ...link, url: " https://pauseai.uk/news " }] }),
    ).toBe(true);
    expect(sameTemplate(one, { ...one, buttons: [{ ...link, url: "https://pauseai.uk" }, { text: "Coming" }] })).toBe(
      false,
    );
    expect(sameTemplate(one, { ...one, buttons: [{ text: "Read" }, { text: "Coming" }] })).toBe(false);
  });

  it("wants a text whose top is a map to have a place, but not one without a top, nor an email", () => {
    const text = { ...good, channel: "text" as const, provider: "whatsapp" as const };
    const place = { name: "Padella", address: "6 Southwark St", latitude: 51.5, longitude: -0.09 };
    expect(broadcastScheduleProblems({ ...text, header: "location" })).toEqual(["no-place"]);
    expect(broadcastScheduleProblems({ ...text, header: "location", place })).toEqual([]);
    expect(broadcastScheduleProblems({ ...good, header: "location" })).toEqual([]);
  });

  it("wants a text's place to have a name and an address, and its version's", () => {
    const text = { ...good, channel: "text" as const, provider: "whatsapp" as const };
    const place = { name: "Padella", address: "6 Southwark St", latitude: 51.5, longitude: -0.09 };
    expect(broadcastScheduleProblems({ ...text, header: "location", place: { ...place, name: " " } })).toEqual([
      "place-words",
    ]);
    expect(broadcastScheduleProblems({ ...text, header: "location", place: { ...place, address: "" } })).toEqual([
      "place-words",
    ]);
    const version = {
      condition: "has:firstName",
      body: WORDS,
      approved: true,
      sameWords: false,
      header: "location" as const,
      pictureId: null,
      buttons: [],
    };
    expect(
      broadcastScheduleProblems({ ...text, textVersion: { ...version, place: { ...place, address: "" } } }),
    ).toEqual(["place-words"]);
  });

  it("holds a text's new words to the most characters its provider takes, but not approved ones", () => {
    const most = TEXT_PROVIDERS.whatsapp.writer.mostCharacters;
    const text = { ...good, channel: "text" as const, provider: "whatsapp" as const, approved: false };
    const long = (n: number): MailingDoc => ({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "a".repeat(n) }] }],
    });
    expect(broadcastScheduleProblems({ ...text, body: long(most + 1) })).toEqual(["too-long"]);
    expect(broadcastScheduleProblems({ ...text, body: long(most) })).toEqual([]);
    expect(broadcastScheduleProblems({ ...text, approved: true, body: long(most + 1) })).toEqual([]);
  });

  it("wants a text whose top is a picture to have one, but not an email", () => {
    const text = { ...good, channel: "text" as const, provider: "whatsapp" as const };
    expect(broadcastScheduleProblems({ ...text, header: "image" })).toEqual(["no-picture"]);
    expect(
      broadcastScheduleProblems({ ...text, header: "image", pictureId: "00000000-0000-4000-8000-000000000001" }),
    ).toEqual([]);
    expect(broadcastScheduleProblems({ ...good, header: "image" })).toEqual([]);
  });

  it("wants each of a text's buttons to have words, 25 characters at most, but an email's are no matter", () => {
    const text = { ...good, channel: "text" as const, provider: "whatsapp" as const };
    expect(broadcastScheduleProblems({ ...text, buttons: [{ text: "Coming" }] })).toEqual([]);
    expect(broadcastScheduleProblems({ ...text, buttons: [{ text: "Coming" }, { text: " " }] })).toEqual([
      "button-no-words",
    ]);
    expect(broadcastScheduleProblems({ ...text, buttons: [{ text: "x".repeat(26) }] })).toEqual(["button-too-long"]);
    expect(broadcastScheduleProblems({ ...good, buttons: [{ text: "" }] })).toEqual([]);
  });

  it("wants each of a text's link buttons to open a web page, two at most, and no reply buttons with them", () => {
    const text = { ...good, channel: "text" as const, provider: "whatsapp" as const };
    const link = { text: "Read", url: "https://pauseai.uk/news" };
    expect(broadcastScheduleProblems({ ...text, buttons: [link, link] })).toEqual([]);
    expect(broadcastScheduleProblems({ ...text, buttons: [{ text: "Coming" }, link, link] })).toEqual([
      "buttons-mixed",
    ]);
    expect(broadcastScheduleProblems({ ...text, buttons: [{ ...link, url: "" }] })).toEqual(["link-no-address"]);
    expect(broadcastScheduleProblems({ ...text, buttons: [{ ...link, url: "pauseai.uk" }] })).toEqual([
      "link-not-address",
    ]);
    expect(broadcastScheduleProblems({ ...text, buttons: [link, link, link] })).toEqual(["too-many-links"]);
  });

  it("asks for a template while none is chosen, and for words once one is, or New template is open", () => {
    const text = { ...good, channel: "text" as const, provider: "whatsapp" as const, body: EMPTY_MAILING_DOC };
    expect(broadcastScheduleProblems(text)).toEqual(["no-template"]);
    expect(broadcastScheduleProblems({ ...text, writing: true })).toEqual(["no-words"]);
  });

  it("stops while someone with no MP would see a field about their MP, in an email or either version of a text", () => {
    const mpName: MailingDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Write to " },
            { type: "field", attrs: { field: "mpName" } },
            { type: "text", text: " today." },
          ],
        },
      ],
    };
    expect(broadcastScheduleProblems({ ...good, body: mpName })).toEqual(["mp-field-without-mp"]);
    // Its filter finds only those with an MP, as the MP filter's Any MP does.
    expect(broadcastScheduleProblems({ ...good, body: mpName, onlyWithMp: true })).toEqual([]);
    const text = { ...good, channel: "text" as const, provider: "whatsapp" as const };
    const version = {
      body: mpName,
      approved: true,
      sameWords: false,
      header: null,
      place: null,
      pictureId: null,
      buttons: [],
    };
    expect(broadcastScheduleProblems({ ...text, textVersion: { ...version, condition: HAS_MP } })).toEqual([]);
    expect(broadcastScheduleProblems({ ...text, textVersion: { ...version, condition: "has:firstName" } })).toEqual([
      "mp-field-without-mp",
    ]);
  });

  it("checks a text's second version as it does its first", () => {
    const field = (name: string): MailingInline => ({ type: "field", attrs: { field: name } });
    const text = { ...good, channel: "text" as const, provider: "whatsapp" as const };
    type Version = NonNullable<SchedulingBroadcast["textVersion"]>;
    const version: Version = {
      condition: "has:firstName",
      body: WORDS,
      approved: true,
      sameWords: false,
      header: null,
      place: null,
      pictureId: null,
      buttons: [],
    };
    const problems = (textVersion: Partial<Version>, broadcast: Partial<SchedulingBroadcast> = {}) =>
      broadcastScheduleProblems({ ...text, ...broadcast, textVersion: { ...version, ...textVersion } });
    expect(problems({})).toEqual([]);
    expect(problems({ body: EMPTY_MAILING_DOC })).toEqual(["no-template"]);
    // New words in either version are a template to name.
    expect(problems({ approved: false }, { title: " " })).toEqual(["no-name"]);
    expect(problems({}, { title: " " })).toEqual([]);
    const misplaced: MailingDoc = { type: "doc", content: [{ type: "paragraph", content: [field("firstName")] }] };
    expect(problems({ approved: false, body: misplaced })).toEqual(["field-edge"]);
    // An approved second version is WhatsApp's to judge.
    expect(problems({ body: misplaced, sameWords: true })).toEqual([]);
    expect(problems({ approved: false, sameWords: true })).toEqual(["same-words"]);
    expect(problems({ header: "location" })).toEqual(["no-place"]);
    expect(problems({ header: "image" })).toEqual(["no-picture"]);
    expect(problems({ buttons: [{ text: "" }] })).toEqual(["button-no-words"]);
    // An email has no versions to check.
    expect(broadcastScheduleProblems({ ...good, textVersion: { ...version, body: EMPTY_MAILING_DOC } })).toEqual([]);
  });

  it("stops two versions with the same new words but another top or buttons, which WhatsApp would reject as a duplicate", () => {
    const text = { ...good, channel: "text" as const, provider: "whatsapp" as const, approved: false };
    type Version = NonNullable<SchedulingBroadcast["textVersion"]>;
    const version: Version = {
      condition: "has:firstName",
      body: WORDS,
      approved: false,
      sameWords: false,
      header: null,
      place: null,
      pictureId: null,
      buttons: [{ text: "Coming" }],
    };
    const problems = (textVersion: Partial<Version>, broadcast: Partial<SchedulingBroadcast> = {}) =>
      broadcastScheduleProblems({ ...text, ...broadcast, textVersion: { ...version, ...textVersion } });
    expect(problems({})).toEqual(["versions-same-words"]);
    const place = { name: "Parliament Square", address: "London SW1P 3BD", latitude: 51.5, longitude: -0.127 };
    expect(problems({ buttons: [], header: "location", place })).toEqual(["versions-same-words"]);
    // The same top and buttons too are one template for both, whatever each one's place.
    expect(problems({ buttons: [] })).toEqual([]);
    expect(
      problems({ header: "location", place }, { header: "location", place, buttons: [{ text: "Coming" }] }),
    ).toEqual([]);
    // Other words are another template.
    const other: MailingDoc = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }],
    };
    expect(problems({ body: other })).toEqual([]);
    // Either WhatsApp has approved already is its to judge.
    expect(problems({ approved: true })).toEqual([]);
    expect(problems({}, { approved: true })).toEqual([]);
  });

  it("wants a WhatsApp number for a text to come from, but not for an email", () => {
    expect(broadcastScheduleProblems({ ...good, channel: "text", provider: "whatsapp", numbered: false })).toEqual([
      "no-number",
    ]);
    expect(broadcastScheduleProblems({ ...good, numbered: false })).toEqual([]);
  });

  it("holds one by Gmail to its Gmail being connected, and to all going within SENDING_DAYS at its daily limit", () => {
    const gmail = { ...good, remaining: 1000, daily: 1800 };
    expect(broadcastScheduleProblems({ ...gmail, ready: false })).toEqual(["not-connected"]);
    // A text whose WhatsApp isn't set up says so by its number (no-number).
    expect(broadcastScheduleProblems({ ...good, channel: "text", provider: "whatsapp", ready: false })).not.toContain(
      "not-connected",
    );
    expect(broadcastScheduleProblems(gmail)).toEqual([]);
    // What's left today, then a day's limit each day after.
    const most = 1000 + (SENDING_DAYS - 1) * 1800;
    expect(broadcastScheduleProblems({ ...gmail, recipients: most })).toEqual([]);
    expect(broadcastScheduleProblems({ ...gmail, recipients: most + 1 })).toEqual(["too-slow"]);
    // With no limit, however many.
    expect(broadcastScheduleProblems({ ...good, recipients: 50_000 })).toEqual([]);
  });

  it("holds a text to all going within SENDING_DAYS at our WhatsApp number's daily limit", () => {
    const text = { ...good, channel: "text" as const, remaining: 100, daily: 250 };
    const most = 100 + (SENDING_DAYS - 1) * 250;
    expect(broadcastScheduleProblems({ ...text, recipients: most })).toEqual([]);
    expect(broadcastScheduleProblems({ ...text, recipients: most + 1 })).toEqual(["too-slow"]);
    // At the top tier, however many.
    expect(broadcastScheduleProblems({ ...text, remaining: null, daily: null, recipients: 50_000 })).toEqual([]);
  });

  it("won't send into the past", () => {
    vi.setSystemTime(new Date("2026-11-05T12:00:00Z"));
    expect(broadcastScheduleProblems({ ...good, dueAt: new Date("2026-11-05T11:00:00Z") })).toEqual(["time-passed"]);
    vi.useRealTimers();
  });
});

describe("problemPlaces", () => {
  it("says each problem once: under Send test what the preview says, by Schedule the rest after a line to fix it", () => {
    expect(problemPlaces(["no-subject", "mp-field-without-mp", "no-time"], false)).toEqual({
      approval: [],
      preview: ["no-subject", "mp-field-without-mp"],
      send: ["fix-preview", "no-time"],
    });
    // With nothing said above, Schedule says it all, and no line to fix what's above; so too with no preview shown.
    expect(problemPlaces(["no-time"], false)).toEqual({ approval: [], preview: [], send: ["no-time"] });
    expect(problemPlaces(["no-template"], false, false)).toEqual({ approval: [], preview: [], send: ["no-template"] });
  });

  it("says all but the time under Send for approval while there's something to send, and nothing under Send test", () => {
    expect(problemPlaces(["no-words", "no-name", "no-time"], true)).toEqual({
      approval: ["no-words", "no-name"],
      preview: [],
      send: ["fix-preview", "no-time"],
    });
  });
});
