import { afterEach, expect, it, vi } from "vitest";
import {
  addRow,
  addTestLetter,
  addTestMp,
  addTestPolitician,
  describeWithDatabase,
  importFromLuma,
  useTestDatabase,
} from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { allLettersSearch } from "./list-search";
import { emailPeople, listAllLetters } from "./all-letters.server";
import { query } from "@/lib/server/db.server";

const NOW = "2026-10-21T12:00:00.000Z";

describeWithDatabase("listAllLetters", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  /** Each supporter's letter's sender's email, by the letter's ID: the list names none, so the tests know them by it. */
  const senders = new Map<number, string>();

  /** Two supporters' letters, one replied to lately; one of PauseAI's replied to lately; one to a test MP. */
  async function fill() {
    vi.stubEnv("FIXTURE_NOW", NOW);
    const mp = await addTestPolitician();
    const test = await addTestMp();
    const letter = async (politicianId: number, senderEmail: string, sentAt: string, repliedAt: string | null) => {
      const id = await addTestLetter({
        campaign: "regulate-letter-pm",
        politicianId,
        senderEmail,
        status: "sent",
        sentAt,
        repliedAt,
      });
      senders.set(id, senderEmail);
    };
    await letter(mp, "new@example.com", "2026-10-20T10:00:00Z", "2026-10-20T15:00:00Z");
    await letter(mp, "old@example.com", "2026-08-01T10:00:00Z", null);
    await letter(test, "test@example.com", "2026-10-19T10:00:00Z", null);
    const [{ id: mailing }] = await query<{ id: number }>(
      `INSERT INTO mailings (title, airtable_field, audience, channel, provider, state) VALUES ('The March mailing', 'March', 'politicians', 'email', 'gmail', 'sent')
       ON CONFLICT (org_id, airtable_field) DO UPDATE SET title = EXCLUDED.title RETURNING id::int`,
    );
    const { id } = await addRow("letters", {
      notable_person_id: mp,
      sent_at: "2026-10-18T10:00:00Z",
      replied_at: "2026-10-01T10:00:00Z",
      kind: "pauseai",
    });
    await addRow("letters_from_pauseai", { id, mailing_id: mailing });
  }

  const found = async (params: Record<string, string | string[]>) =>
    (await listAllLetters(allLettersSearch(params).filter)).letters.map((letter) =>
      letter.kind === "pauseai"
        ? letter.mailingTitle
        : letter.kind === "one-off"
          ? letter.subject
          : senders.get(letter.id),
    );

  /** A thread, its messages in order: who each is from and when. */
  async function thread(
    subject: string,
    messages: [string, string][],
    someoneElse = false,
    people: number[] = [],
    copied: string[] = [],
    to = "",
  ) {
    const { id } = await addRow("one_off_threads", {
      subject,
      someone_else: someoneElse,
      latest_at: messages.at(-1)![1],
    });
    for (const [i, [from, at]] of messages.entries()) {
      await addRow("one_off_messages", {
        thread_id: id,
        account: "jo@pauseai.uk",
        gmail_message_id: `${subject}-${i}`,
        gmail_thread_id: subject,
        from_address: from,
        addresses: copied,
        at,
        from_us: from.endsWith("@pauseai.uk"),
        blob_key: `${subject}-${i}`,
        size: 1,
        to_line: to,
      });
    }
    for (const person of people) {
      await addRow("one_off_thread_people", { thread_id: id, notable_person_id: person });
    }
  }

  it("has one-off threads, sent at their first message, replied to at a politician's next", async () => {
    await fill();
    const polly = await addTestPolitician({ airtableId: "recPolly2", name: "Polly Two", email: "polly2@example.org" });
    await thread(
      "Ours, no answer",
      [
        ["jo@pauseai.uk", "2026-10-17T10:00:00Z"],
        ["jo@pauseai.uk", "2026-10-17T11:00:00Z"],
      ],
      false,
      [polly],
    );
    await thread("Answered by address", [
      ["jo@pauseai.uk", "2026-10-16T10:00:00Z"],
      ["polly2@example.org", "2026-10-20T10:00:00Z"],
    ]);
    await thread("Answered by domain", [
      ["jo@pauseai.uk", "2026-09-15T10:00:00Z"],
      ["x@lords.parliament.uk", "2026-10-01T11:00:00Z"],
    ]);
    await thread("Their own", [["polly2@example.org", "2026-08-10T10:00:00Z"]]);
    expect(await found({ type: "one-off" })).toEqual([
      "Ours, no answer",
      "Answered by address",
      "Answered by domain",
      "Their own",
    ]);
    expect(await found({ type: "one-off", replied: "yes" })).toEqual(["Answered by address", "Answered by domain"]);
    expect(await found({ type: "one-off", replied: "7" })).toEqual(["Answered by address"]);
    expect(await found({ type: "one-off", sent: "7" })).toEqual(["Ours, no answer", "Answered by address"]);
    expect(await found({ q: "polly two" })).toEqual(["Ours, no answer"]);
    const [row] = (await listAllLetters(allLettersSearch({ q: "ours" }).filter)).letters;
    expect(row).toMatchObject({
      kind: "one-off",
      people: [{ id: polly, name: "Polly Two" }],
      senderEmail: "jo@pauseai.uk",
      fromUs: true,
    });
  });

  it("filters by who it's to, or all but them, and offers only those with an email", async () => {
    await fill();
    const polly = await addTestPolitician({ airtableId: "recPolly2", name: "Polly Two", email: "polly2@example.org" });
    await addTestPolitician({ airtableId: "recNone", name: "No Emails", email: "none@example.org" });
    await thread("With Polly Two", [["jo@pauseai.uk", "2026-10-17T10:00:00Z"]], false, [polly]);
    expect(await found({ to: String(polly) })).toEqual(["With Polly Two"]);
    expect(await found({ to: `!${polly}` })).not.toContain("With Polly Two");
    expect((await emailPeople()).map((person) => person.name)).toEqual(["Polly Placeholder", "Polly Two"]);
  });

  it("offers everyone with a letter or a thread, one with someone else in it too", async () => {
    vi.stubEnv("FIXTURE_NOW", NOW);
    const polly = await addTestPolitician();
    const two = await addTestPolitician({ airtableId: "recPolly2", name: "Polly Two", email: "polly2@example.org" });
    const three = await addTestPolitician({
      airtableId: "recPolly3",
      name: "Polly Three",
      email: "polly3@example.org",
    });
    await addTestLetter({
      campaign: "regulate-letter-pm",
      politicianId: polly,
      senderEmail: "a@example.com",
      status: "sent",
      sentAt: NOW,
      repliedAt: null,
    });
    await thread("With someone else", [["vera@example.com", "2026-10-16T10:00:00Z"]], true, [two]);
    await thread("Ours", [["jo@pauseai.uk", "2026-10-16T10:00:00Z"]], false, [three]);
    expect((await emailPeople()).map((person) => person.name).sort()).toEqual([
      "Polly Placeholder",
      "Polly Three",
      "Polly Two",
    ]);
  });

  it("finds who sent it, a thread by its first message, and letters or threads alone", async () => {
    await fill();
    await addTestPolitician({ airtableId: "recPolly2", name: "Polly Two", email: "polly2@example.org" });
    await thread("From us", [["jo@pauseai.uk", "2026-10-17T10:00:00Z"]]);
    await thread("From a politician", [["polly2@example.org", "2026-10-16T10:00:00Z"]]);
    await thread("From a stranger", [["stranger@example.org", "2026-10-13T10:00:00Z"]]);
    const vera = lumaGuest("evt-1", { name: "Vera", email: "vera@example.com" }, "2026-10-01T10:00:00Z");
    await importFromLuma({ events: [lumaEvent("evt-1", "A march", "2026-10-10T12:00:00Z", null, { guests: [vera] })] });
    await thread("From a supporter", [["vera@example.com", "2026-10-12T10:00:00Z"]]);
    expect(await found({ from: "pauseai" })).toEqual(["The March mailing", "From us"]);
    expect(await found({ from: "politician" })).toEqual(["From a politician"]);
    expect(await found({ from: "other" })).toEqual(["From a stranger"]);
    expect(await found({ from: "supporter", type: "one-off" })).toEqual(["From a supporter"]);
    expect(await found({ from: "supporter", type: "campaign" })).toEqual(["new@example.com", "old@example.com"]);
    expect(await found({ type: "mailing" })).toEqual(["The March mailing"]);
    expect(await found({ type: ["campaign", "mailing"], replied: "yes" })).toEqual([
      "new@example.com",
      "The March mailing",
    ]);
    expect(await found({ type: "!one-off", from: "pauseai" })).toEqual(["The March mailing"]);
  });

  it("says who a thread's first message was to: PauseAI once, a politician by their ID, anyone else by name", async () => {
    vi.stubEnv("FIXTURE_NOW", NOW);
    const polly = await addTestPolitician();
    await thread(
      "To several",
      [["jo@pauseai.uk", "2026-10-17T10:00:00Z"]],
      false,
      [],
      [],
      "Jo <jo@pauseai.uk>, sam@pauseai.uk, Polly <polly.placeholder.mp@parliament.uk>, Vera <vera@example.com>, kim@example.com",
    );
    const [row] = (await listAllLetters(allLettersSearch({}).filter)).letters;
    expect(row).toMatchObject({
      recipients: [
        { name: "", politicianId: null, pauseai: true },
        { name: "Polly", politicianId: polly, pauseai: false },
        { name: "Vera", politicianId: null, pauseai: false },
        { name: "kim@example.com", politicianId: null, pauseai: false },
      ],
    });
  });

  it("names a politician on a thread by their own name, whatever the To line calls them", async () => {
    vi.stubEnv("FIXTURE_NOW", NOW);
    const polly = await addTestPolitician();
    await thread(
      "Bare",
      [["jo@pauseai.uk", "2026-10-17T10:00:00Z"]],
      false,
      [polly],
      [],
      "polly.placeholder.mp@parliament.uk",
    );
    const [row] = (await listAllLetters(allLettersSearch({}).filter)).letters;
    expect(row).toMatchObject({ recipients: [{ name: "Polly Placeholder", politicianId: polly, pauseai: false }] });
  });

  it("filters by several senders, or all but some", async () => {
    await fill();
    await thread("A thread", [["jo@pauseai.uk", "2026-10-17T10:00:00Z"]]);
    expect(await found({ type: ["campaign", "mailing"], from: ["supporter", "pauseai"] })).toEqual([
      "new@example.com",
      "The March mailing",
      "old@example.com",
    ]);
    expect(await found({ from: "!pauseai" })).toEqual(["new@example.com", "old@example.com"]);
  });

  it("leaves out a thread or letter with a test MP, unless test politicians are asked for", async () => {
    await fill();
    const test = (await query<{ id: number }>("SELECT id::int AS id FROM politicians WHERE is_test"))[0].id;
    await thread("With a test MP", [["jo@pauseai.uk", "2026-10-17T10:00:00Z"]], false, [test]);
    expect(await found({})).toEqual(["new@example.com", "The March mailing", "old@example.com"]);
    expect(await found({ flag: "test" })).toEqual(["test@example.com", "With a test MP"]);
    expect(await found({ flag: "!test" })).toEqual(["new@example.com", "The March mailing", "old@example.com"]);
  });

  it("sorts by a column either way, those with nothing to sort by last", async () => {
    await fill();
    expect(await found({ sort: "replied", dir: "asc" })).toEqual([
      "The March mailing",
      "new@example.com",
      "old@example.com",
    ]);
    // A letter has no sender to sort by, so letters come newest sent first.
    expect(await found({ sort: "from", dir: "asc" })).toEqual([
      "new@example.com",
      "The March mailing",
      "old@example.com",
    ]);
    expect(await found({ sort: "topic", dir: "desc" })).toEqual([
      "The March mailing",
      "new@example.com",
      "old@example.com",
    ]);
    expect(await found({ sort: "to", dir: "asc" })).toHaveLength(3);
    expect(await found({ sort: "status", dir: "asc" })).toHaveLength(3);
    // A thread by who started it, before the letters.
    await thread("Started by Amy", [["amy@example.org", "2026-07-01T10:00:00Z"]]);
    expect(await found({ sort: "from", dir: "asc" })).toEqual([
      "Started by Amy",
      "new@example.com",
      "The March mailing",
      "old@example.com",
    ]);
  });

  it("counts a letter's replies from the office, at least one once it's marked replied", async () => {
    await fill();
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM letters WHERE kind = 'pauseai'");
    for (const [i, fromUs] of [false, false, true].entries()) {
      await addRow("letter_replies", {
        letter_id: id,
        account: "jo@pauseai.uk",
        from_address: "polly@example.org",
        at: "2026-10-02T10:00:00Z",
        from_us: fromUs,
        blob_key: `reply-${i}`,
        size: 1,
      });
    }
    const { letters } = await listAllLetters(allLettersSearch({}).filter);
    expect(letters.map((letter) => letter.replies)).toEqual([1, 2, 0]);
  });

  it("lists supporters' letters and threads with someone else in them, naming no supporter", async () => {
    await fill();
    await thread("Just us", [["jo@pauseai.uk", "2026-10-17T10:00:00Z"]]);
    await thread("With a volunteer", [["vera@example.com", "2026-10-16T10:00:00Z"]], true);
    await thread("Copied to a supporter", [["jo@pauseai.uk", "2026-10-15T10:00:00Z"]], false, [], ["vera@example.com"]);
    expect(await found({})).toEqual([
      "new@example.com",
      "The March mailing",
      "Just us",
      "With a volunteer",
      "Copied to a supporter",
      "old@example.com",
    ]);
    const { letters } = await listAllLetters(allLettersSearch({ type: "campaign" }).filter);
    expect(letters[0]).toEqual({
      id: expect.any(Number),
      kind: "supporter",
      status: "sent",
      sentAt: new Date("2026-10-20T10:00:00Z"),
      repliedAt: new Date("2026-10-20T15:00:00Z"),
      replies: 1,
      people: [{ id: expect.any(Number), name: "Polly Placeholder" }],
      campaign: "regulate-letter-pm",
      campaignTitle: expect.any(String),
      mailingTitle: expect.any(String),
      subject: expect.any(String),
      senderName: null,
      senderEmail: null,
      mailingId: null,
      fromUs: false,
    });
  });

  it("doesn't find a supporter's letter by their name or email, as finding it would say they wrote it", async () => {
    vi.stubEnv("FIXTURE_NOW", NOW);
    const polly = await addTestPolitician();
    await addTestLetter({
      campaign: "regulate-letter-pm",
      politicianId: polly,
      senderName: "Phil Smith",
      senderEmail: "phil.smith@example.com",
      status: "sent",
      sentAt: NOW,
    });
    await thread("From Phil", [["phil.smith@example.com", "2026-10-16T10:00:00Z"]], true);
    expect((await listAllLetters(allLettersSearch({ q: "Phil Smith" }).filter)).total).toBe(0);
    // By their address, only the thread they started, which says who it's from.
    const { letters } = await listAllLetters(allLettersSearch({ q: "phil.smith@example" }).filter);
    expect(letters.map((letter) => letter.kind)).toEqual(["one-off"]);
    // By its politician, it's there, with nothing of who wrote it.
    const letter = await listAllLetters(allLettersSearch({ q: "Polly", type: "campaign" }).filter);
    expect(letter.letters).toHaveLength(1);
    expect(JSON.stringify(letter.letters)).not.toMatch(/Phil|phil/);
  });

  it("lists both kinds, newest sent first, leaving out test MPs'", async () => {
    await fill();
    expect(await found({})).toEqual(["new@example.com", "The March mailing", "old@example.com"]);
    const { total, pages } = await listAllLetters(allLettersSearch({}).filter);
    expect({ total, pages }).toEqual({ total: 3, pages: 1 });
  });

  it("filters by who from, by when sent, by search", async () => {
    await fill();
    expect(await found({ from: "pauseai" })).toEqual(["The March mailing"]);
    expect(await found({ from: "supporter", sent: "7" })).toEqual(["new@example.com"]);
    expect(await found({ sent: "30" })).toEqual(["new@example.com", "The March mailing"]);
    expect(await found({ q: "march" })).toEqual(["The March mailing"]);
    expect(await found({ q: "OLD@" })).toEqual([]);
  });

  it("filters by a reply: any, none, or one in the window", async () => {
    await fill();
    expect(await found({ replied: "yes" })).toEqual(["new@example.com", "The March mailing"]);
    expect(await found({ replied: "no" })).toEqual(["old@example.com"]);
    expect(await found({ replied: "7" })).toEqual(["new@example.com"]);
    expect(await found({ replied: "30" })).toEqual(["new@example.com", "The March mailing"]);
  });

  it("gives a page's letters", async () => {
    await fill();
    expect(await found({ page: "2" })).toEqual([]);
    expect((await listAllLetters(allLettersSearch({ page: "2" }).filter)).total).toBe(3);
  });
});
