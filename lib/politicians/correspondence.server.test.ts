import { expect, it } from "vitest";
import { addRow, addTestLetter, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { addTestMessage as message, addTestReply as reply, addTestThread as thread } from "@/tests/correspondence";
import { politicianMessages } from "./correspondence.server";

const POLLY = "polly.placeholder.mp@parliament.uk";

describeWithDatabase("politicianMessages", () => {
  useTestDatabase();

  it("sorts a letter's messages by who, and keeps automatic replies apart", async () => {
    const polly = await addTestPolitician();
    const letter = await addTestLetter({ politicianId: polly });
    await reply(letter, "ours", { from: "policy@pauseai.uk", us: true });
    await reply(letter, "own", { from: "jane@example.com", name: "Jane Smith", supporter: true });
    await reply(letter, "real", { from: POLLY, name: "Polly" });
    await reply(letter, "machine", { from: POLLY });
    await addRow("letter_events", { letter_id: letter, status: "auto_reply", details: { gmailMessageId: "machine" } });
    const held = await politicianMessages(polly);
    expect(held.letters[letter].map(({ who, name, auto }) => [who, name, auto])).toEqual([
      ["us", null, false],
      ["supporter", null, false],
      ["them", "Polly", false],
      ["them", null, true],
    ]);
  });

  it("tells their office from anyone else on a one-off thread", async () => {
    const polly = await addTestPolitician();
    const id = await thread([polly], "Coffee?", true);
    await message(id, "a", "policy@pauseai.uk", { us: true });
    await message(id, "b", POLLY, { name: "Polly" });
    await message(id, "c", "vera@example.com");
    await message(id, "d", POLLY, { subject: "Automatic reply: Coffee?" });
    const held = await politicianMessages(polly);
    expect(held.oneOffs[id].map(({ who, name, auto }) => [who, name, auto])).toEqual([
      ["us", null, false],
      ["them", "Polly", false],
      ["other", "vera@example.com", false],
      ["them", POLLY, true],
    ]);
  });

  it("gives no supporter's name on their letter, naming a reply only off their office's address, but shows every thread", async () => {
    const polly = await addTestPolitician();
    const letter = await addTestLetter({ politicianId: polly });
    await reply(letter, "own", { from: "jane@example.com", name: "Jane Smith", supporter: true });
    await reply(letter, "office", { from: POLLY, name: "Polly" });
    await reply(letter, "elsewhere", { from: "aide@example.org", name: "An Aide" });
    const other = await thread([polly], "Theirs", true);
    await message(other, "h", "vera@example.com", { name: "Vera Volunteer" });
    const held = await politicianMessages(polly);
    expect(held.letters[letter].map(({ who, name }) => [who, name])).toEqual([
      ["supporter", null],
      ["them", "Polly"],
      ["them", null],
    ]);
    expect(JSON.stringify(held.letters)).not.toMatch(/Jane|An Aide/);
    expect(held.oneOffs[other].map(({ who, name }) => [who, name])).toEqual([["other", "Vera Volunteer"]]);
  });

  it("names whoever replies to one of PauseAI's letters", async () => {
    const polly = await addTestPolitician();
    const { id: mailing } = await addRow("mailings", {
      provider: "gmail",
      subject: "Our invitation",
      airtable_field: "April",
      audience: "politicians",
      state: "sent",
    });
    const { id: sent } = await addRow("letters", { notable_person_id: polly, kind: "pauseai" });
    await addRow("letters_from_pauseai", { id: sent, kind: "pauseai", mailing_id: mailing });
    await reply(sent, "elsewhere", { from: "aide@example.org", name: "An Aide" });
    expect((await politicianMessages(polly)).letters[sent].map(({ who, name }) => [who, name])).toEqual([
      ["them", "An Aide"],
    ]);
  });

  it("gives a mailing's subject, but never a supporter's letter's", async () => {
    const polly = await addTestPolitician();
    await addTestLetter({ politicianId: polly, subject: "Please support this" });
    const { id: mailing } = await addRow("mailings", {
      provider: "gmail",
      subject: "Our invitation",
      airtable_field: "March",
      audience: "politicians",
      state: "sent",
    });
    const { id: sent } = await addRow("letters", { notable_person_id: polly, kind: "pauseai" });
    await addRow("letters_from_pauseai", { id: sent, kind: "pauseai", mailing_id: mailing });
    expect((await politicianMessages(polly)).subjects).toEqual({ [sent]: "Our invitation" });
  });

  it("gives a nameless letter reply no name", async () => {
    const polly = await addTestPolitician();
    const letter = await addTestLetter({ politicianId: polly });
    await reply(letter, "office", { from: POLLY });
    expect((await politicianMessages(polly)).letters[letter][0].name).toBeNull();
  });
});
