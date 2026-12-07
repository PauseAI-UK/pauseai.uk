import { expect, it } from "vitest";
import { addRow, addRows, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { politicianAudience } from "./recipients.server";
import { answerLabels } from "./fields";
import { ASKED } from "./doc";
import { INVITED, NEVER_ASKED, REPLIED } from "@/lib/asks/asks";
import { asksCopy } from "@/lib/asks/copy";
import { listAsks } from "@/lib/asks/records.server";
import { politiciansCopy } from "@/lib/politicians/copy";

describeWithDatabase("politicianAudience", () => {
  useTestDatabase();

  it("goes to those with an address, by name, and leaves out those with none or a blocked one", async () => {
    const polly = await addTestPolitician({ name: "Polly Placeholder", airtableId: "rec1" });
    const dora = await addTestPolitician({
      name: "Dora Dummy",
      airtableId: "rec2",
      salutation: "",
      constituency: null,
      house: "lords",
      email: "dora@example.org",
    });
    const nobody = await addTestPolitician({ name: "Ned Noaddress", airtableId: "rec3", email: "  " });
    const bounced = await addTestPolitician({ name: "Bob Bounced", airtableId: "rec4", email: "Bob@Example.org" });
    await addTestPolitician({ name: "Lou Leftoffice", airtableId: "rec5", status: "left_office" });
    const problem = await addRow("email_problems", { address: "bob@example.org", reason: "x", can_reset: true });
    await addRow("email_blocks", { address: "bob@example.org", problem_id: problem.id });
    await addRows(
      "ask_statuses",
      {
        notable_person_id: polly,
        ask: "frontier-ai-letter",
        ask_kind: "letter",
        status: "signed",
        updated_by: "staff",
      },
      { notable_person_id: dora, ask: "frontier-ai-letter", ask_kind: "letter", status: "signed", updated_by: "staff" },
      {
        notable_person_id: dora,
        ask: "edinburgh-conference-2026",
        ask_kind: "event",
        status: "declined",
        updated_by: "staff",
      },
      {
        notable_person_id: polly,
        ask: "edinburgh-conference-2026",
        ask_kind: "event",
        status: "going",
        updated_by: "staff",
      },
    );

    const audience = await politicianAudience({ list: "politicians", params: {} });
    expect(audience.recipients.map((r) => [r.id, r.values])).toEqual([
      [
        dora,
        { salutation: "", name: "Dora Dummy", constituency: "", party: "Labour (Co-op)", house: "House of Lords" },
      ],
      [
        polly,
        {
          salutation: "Ms Placeholder",
          name: "Polly Placeholder",
          constituency: "Cities of London and Westminster",
          party: "Labour (Co-op)",
          house: "House of Commons",
        },
      ],
    ]);
    // Each meets where they stand on each ask: their answer, and the levels it's set in under; or never asked.
    const asks = await listAsks();
    for (const recipient of audience.recipients) {
      const never = recipient.meets.filter((met) => met.endsWith(`:${NEVER_ASKED}`));
      expect(never).toHaveLength(asks.length - 2);
    }
    const asked = (meets: string[]) => meets.filter((met) => !met.endsWith(`:${NEVER_ASKED}`)).sort();
    expect(audience.recipients.map((r) => asked(r.meets))).toEqual([
      [
        "edinburgh-conference-2026:asked",
        "edinburgh-conference-2026:declined",
        "edinburgh-conference-2026:replied",
        "frontier-ai-letter:asked",
        "frontier-ai-letter:replied",
        "frontier-ai-letter:signed",
      ],
      [
        "edinburgh-conference-2026:asked",
        "edinburgh-conference-2026:going",
        "edinburgh-conference-2026:replied",
        "frontier-ai-letter:asked",
        "frontier-ai-letter:replied",
        "frontier-ai-letter:signed",
      ],
    ]);
    expect(audience.leftOut).toEqual([
      { id: bounced, name: "Bob Bounced", reason: "blocked" },
      { id: nobody, name: "Ned Noaddress", reason: "no-address" },
    ]);
    // Dora has no salutation or constituency.
    expect(audience.fields.map((f) => [f.id, f.lacking])).toEqual([
      ["salutation", 1],
      ["name", 0],
      ["constituency", 1],
      ["party", 0],
      ["house", 0],
    ]);
    // Each level of an ask, as the politicians list's Ask filter offers them and sets them in, with how many stand
    // there, those where no one does too.
    const ask = (slug: string) =>
      audience.conditions
        .filter((c) => c.id.startsWith(`${slug}:`))
        .map((c) => [c.id.slice(slug.length + 1), c.option, c.under, c.covers]);
    const edinburgh = "edinburgh-conference-2026";
    expect(ask(edinburgh)).toEqual([
      [ASKED, asksCopy.everyoneAsked.event, undefined, 2],
      [INVITED, asksCopy.noReplyYet.event, `${edinburgh}:${ASKED}`, 0],
      [REPLIED, politiciansCopy.politicians.anyReply, `${edinburgh}:${ASKED}`, 2],
      ["going", asksCopy.statuses.going, `${edinburgh}:${REPLIED}`, 1],
      ["declined", asksCopy.statuses.declined, `${edinburgh}:${REPLIED}`, 1],
      ["other", asksCopy.statuses.other, `${edinburgh}:${REPLIED}`, 0],
      [NEVER_ASKED, asksCopy.neverAsked.event, undefined, 0],
    ]);
    // Each in its ask's group, by the ask's title, the asks newest first, worded for a part's box.
    const signed = audience.conditions.find((c) => c.id === "frontier-ai-letter:signed")!;
    expect(signed).toMatchObject({
      group: "Frontier AI letter to the Prime Minister",
      label: answerLabels(asks)["frontier-ai-letter:signed"],
      covers: 2,
    });
    expect([...new Set(audience.conditions.map((c) => c.group))]).toEqual(asks.map((one) => one.title));
  });

  it("runs the stored filter, and finds no one with no address at all", async () => {
    await addTestPolitician({ name: "Polly Placeholder", airtableId: "rec1", house: "commons" });
    const lord = await addTestPolitician({ name: "Lord Test", airtableId: "rec2", house: "lords", email: null });
    const audience = await politicianAudience({ list: "politicians", params: { house: "lords" } });
    expect(audience.recipients).toEqual([]);
    expect(audience.leftOut).toEqual([{ id: lord, name: "Lord Test", reason: "no-address" }]);
    expect(audience.conditions.every((c) => c.covers === 0)).toBe(true);
  });
});
