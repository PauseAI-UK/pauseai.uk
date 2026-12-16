import { describe, expect, it } from "vitest";
import { campaignBySlug, campaigns } from "@/lib/content/pauseai-uk/email-your-mp";
import {
  exampleCampaignRows,
  exampleCampaigns,
  exampleMadeCampaign,
} from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/campaigns.examples";
import { exampleLetters } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/draft.examples";
import {
  addressLines,
  codeCampaign,
  campaignOf,
  campaignToMoveTo,
  chooseCampaign,
  draftLetter,
  isDone,
  letterValues,
  signatureAddress,
  unpublishable,
  type LetterDetails,
} from "./email-your-mp";
import { EMPTY_MAILING_DOC } from "@/lib/mailings/doc";
import { toHtml, toText } from "@/lib/letters/format";

const [letterToPm, bill] = exampleCampaigns;
const ADDRESS = ["1 High St", "SW1A 1AA"];
const details: LetterDetails = {
  mp: { salutation: "Ms Dummy", name: "Diane Dummy MP", constituency: "Hackney North" },
  senderName: "Jane Smith",
  meets: [],
};

describe("campaigns", () => {
  it("finds what the code says of a campaign by its slug", () => {
    expect(campaignBySlug(bill.slug)).toBe(campaigns[1]);
    expect(campaignBySlug("nope")).toBeUndefined();
    expect(codeCampaign(bill.slug)).toBe(campaigns[1]);
    expect(() => codeCampaign("nope")).toThrow();
  });

  it("makes a campaign from its row: the code's words and attachments, and the agreeing answer to its ask", () => {
    expect(letterToPm).toMatchObject({
      slug: "regulate-letter-pm",
      title: "Regulate AI developers now",
      ask: "frontier-ai-letter",
      done: "signed",
      alreadyDone: campaigns[0].alreadyDone,
      movedOn: campaigns[0].movedOn,
      attachments: campaigns[0].attachments,
      order: [
        { slug: letterToPm.slug, ask: "frontier-ai-letter", done: "signed" },
        { slug: bill.slug },
        { slug: "pause-superintelligence" },
      ],
    });
    // The bill asks nothing, so nobody has done it.
    expect(bill).toEqual({ slug: bill.slug, title: "Support the Artificial Superintelligence Bill", attachments: [] });
    // One staff made has its title and ask, and nothing of the code's: it moves on from nobody.
    expect(exampleMadeCampaign).toEqual({
      slug: "stop-the-race",
      title: "Stop the race",
      ask: "controlai-letter",
      attachments: [],
    });
  });

  it("counts a campaign of the code's with an ask but no words for moving on as one nobody has done", () => {
    const row = { ...exampleCampaignRows[1], ask: "controlai-letter", askKind: "letter" as const };
    expect(campaignOf(row, [exampleCampaignRows[0], row])).toEqual({
      slug: bill.slug,
      title: bill.title,
      ask: "controlai-letter",
      attachments: [],
    });
    expect(campaignOf(exampleCampaignRows[0], [exampleCampaignRows[0], row]).order).toEqual([
      { slug: letterToPm.slug, ask: "frontier-ai-letter", done: "signed" },
      { slug: bill.slug },
    ]);
  });

  it("gives a campaign's second send as an ISO time, and none when it has none", () => {
    const at = new Date("2027-01-05T08:00:00Z");
    const row = { ...exampleCampaignRows[2], secondSendAt: at };
    expect(campaignOf(row, exampleCampaignRows).secondSendAt).toBe("2027-01-05T08:00:00.000Z");
    expect(campaignOf(exampleCampaignRows[2], exampleCampaignRows).secondSendAt).toBeUndefined();
  });

  it("counts a campaign done only with the status it asks for", () => {
    expect(isDone(letterToPm, { [letterToPm.ask!]: "signed" })).toBe(true);
    expect(isDone(letterToPm, { [letterToPm.ask!]: "declined" })).toBe(false);
    expect(isDone(letterToPm, { "controlai-letter": "signed" })).toBe(false);
    expect(isDone(letterToPm, {})).toBe(false);
  });

  it("never counts a campaign without a done status as done", () => {
    expect(bill.done).toBeUndefined();
    expect(isDone(bill, {})).toBe(false);
    expect(isDone(bill, { "controlai-letter": "signed" })).toBe(false);
    expect(isDone(exampleMadeCampaign, { "controlai-letter": "signed" })).toBe(false);
  });

  it("picks the first campaign in the order the MP hasn't done", () => {
    expect(chooseCampaign({}, letterToPm.order!)).toEqual({
      slug: letterToPm.slug,
      ask: letterToPm.ask,
      done: "signed",
    });
    expect(chooseCampaign({ [letterToPm.ask!]: "signed" }, letterToPm.order!)).toEqual({ slug: bill.slug });
  });

  it("moves on from a campaign the MP has done to the first they haven't", () => {
    expect(campaignToMoveTo(letterToPm, {})).toBeUndefined();
    expect(campaignToMoveTo(letterToPm, { [letterToPm.ask!]: "signed" })).toEqual({ slug: bill.slug });
    expect(campaignToMoveTo(bill, { [letterToPm.ask!]: "signed", "controlai-letter": "signed" })).toBeUndefined();
    expect(campaignToMoveTo(exampleMadeCampaign, { "controlai-letter": "signed" })).toBeUndefined();
  });
});

describe("letters", () => {
  it("fills a campaign's letter in with the MP's details and the sender's name", () => {
    const draft = toText(draftLetter(exampleLetters[letterToPm.slug].body, details, ADDRESS));
    expect(draft).toContain("Dear Ms Dummy,");
    expect(draft).toContain("I live in Hackney North.");
    expect(letterValues(details).values).toEqual({
      salutation: "Ms Dummy",
      name: "Diane Dummy MP",
      constituency: "Hackney North",
      sender: "Jane Smith",
    });
  });

  it("keeps a part only for MPs who meet its condition, such as an answer they gave", () => {
    const body = exampleLetters[bill.slug].body;
    const signed = { ...details, meets: ["controlai-letter:signed", "controlai-letter:replied"] };
    expect(letterValues(signed).meets).toEqual(signed.meets);
    expect(toText(draftLetter(body, signed, ADDRESS))).toContain("Thank you for signing.");
    expect(toText(draftLetter(body, signed, ADDRESS))).toContain("Please come to the debate.");
    expect(toText(draftLetter(body, details, ADDRESS))).not.toContain("Thank you for signing.");
  });

  it("ends each draft with the sender's name, then their address, a line each", () => {
    for (const campaign of campaigns) {
      const draft = draftLetter(exampleLetters[campaign.slug].body, details, ADDRESS);
      expect(toText(draft).endsWith("\n\nJane Smith\n\n1 High St\nSW1A 1AA")).toBe(true);
      expect(toHtml(draft).endsWith("<p>Jane Smith</p>\n<p>1 High St<br>SW1A 1AA</p>")).toBe(true);
    }
  });

  it("publishes a draft only with a subject and a letter", () => {
    const { body } = exampleLetters[bill.slug];
    expect(unpublishable({ subject: "Come", body })).toBeUndefined();
    expect(unpublishable({ subject: " ", body })).toBe("no-subject");
    expect(unpublishable({ subject: "Come", body: EMPTY_MAILING_DOC })).toBe("no-letter");
  });

  it("ends the address with the postcode, unless it's already there", () => {
    expect(signatureAddress("1 High St\nLondon", "sw1a 1aa ")).toEqual(["1 High St", "London", "SW1A 1AA"]);
    expect(signatureAddress("1 High St\nLondon SW1A1AA", "SW1A 1AA")).toEqual(["1 High St", "London SW1A1AA"]);
  });

  it("turns a typed address into lines", () => {
    expect(addressLines(" 1 High St \n\n London\nSW1A 1AA\n")).toEqual(["1 High St", "London", "SW1A 1AA"]);
  });
});
