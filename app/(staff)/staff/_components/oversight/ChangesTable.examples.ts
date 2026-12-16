import { exampleCampaignRows } from "@/lib/content/pauseai-uk/campaigns.examples";
import type { LoggedChange } from "@/lib/oversight/audit-log.server";

/** An entry, at a fixed time, the last few the day before the rest, about no one unless it says so. */
function change(
  id: number,
  actor: string,
  action: string,
  details: Record<string, unknown>,
  about: Partial<LoggedChange> = {},
): LoggedChange {
  const at = new Date(`2026-10-${id > 20 ? 11 : 12}T09:${String(60 - id).padStart(2, "0")}:00Z`);
  // The campaign it names by slug, while there is one, by its title.
  const campaignTitles = Object.fromEntries(
    exampleCampaignRows.filter((row) => row.slug === details.campaign).map((row) => [row.slug, row.title]),
  );
  return {
    id,
    at,
    actor,
    action,
    details,
    politician: null,
    supporter: null,
    waiting: null,
    linked: null,
    campaignTitles,
    ...about,
  };
}

const POLLY = { id: 7, name: "Polly Placeholder" };

/** One of each kind of entry the audit log holds, newest first, and some of kinds it doesn't know. */
export const exampleChanges: LoggedChange[] = [
  change(
    1,
    "jo@pauseai.uk",
    "set status",
    { politicianId: 7, campaign: "regulate-letter-pm", status: "signed", date: "2026-10-01", note: "By email" },
    { politician: POLLY },
  ),
  change(2, "controlai", "set status", {
    politicianId: 99,
    ask: "controlai-letter",
    status: null,
    date: null,
    note: "",
  }),
  change(
    3,
    "sync",
    "edit politician",
    {
      id: 7,
      airtableId: "recPolly",
      name: "Polly Placeholder",
      changed: { party: ["Labour", "Independent"], email: [null, "polly@example.org"] },
    },
    { politician: POLLY },
  ),
  change(
    4,
    "sync",
    "add politician",
    {
      id: 7,
      airtableId: "recPolly",
      house: "commons",
      name: "Polly Placeholder",
      salutation: "Ms Placeholder",
      constituency: "Ipswich",
      party: "Labour",
      email: null,
    },
    { politician: POLLY },
  ),
  change(5, "sync", "remove politician", { id: 98, name: "Old MP" }),
  change(6, "postmark", "block address", { address: "polly@example.org", kind: "hard" }),
  change(7, "jo@pauseai.uk", "unblock address", { address: "polly@example.org", note: "Fixed in Airtable" }),
  change(8, "jo@pauseai.uk", "view supporter", { id: 3 }, { supporter: { id: 3, name: "Jane Example" } }),
  change(9, "jo@pauseai.uk", "view supporter", { id: 4 }, { supporter: { id: 4, name: null } }),
  change(10, "jo@pauseai.uk", "erase supporter", {
    id: 5,
    reference: "ICO-12",
    lumaUsers: 1,
    formEntries: 2,
    letters: 2,
    members: 0,
  }),
  change(11, "admin@pauseai.uk", "add staff account", { email: "samuel.whitlock@pauseai.uk", to: [] }),
  change(12, "admin@pauseai.uk", "set staff permissions", {
    email: "samuel.whitlock@pauseai.uk",
    from: [],
    to: ["supporters", "outreach/press"],
  }),
  change(13, "admin@pauseai.uk", "remove staff account", {
    email: "samuel.whitlock@pauseai.uk",
    permissions: ["supporters", "retired"],
  }),
  change(14, "sync", "hold MP sync", { added: 3, removed: 40, changed: 2 }),
  change(15, "jo@pauseai.uk", "discard held MP sync", { id: 12 }),
  change(16, "jo@pauseai.uk", "something new", {
    reason: "a test",
    ids: [1, 2],
    when: null,
    house: "atlantis",
    status: "signed",
  }),
  change(17, "postmark", "block address", { address: "odd@example.org", kind: "weird" }),
  change(
    18,
    "jo@pauseai.uk",
    "set status",
    { politicianId: 7, campaign: "regulate-letter-pm", status: "odd", date: null, note: "" },
    { politician: POLLY },
  ),
  change(19, "sync", "count something", { widgets: 2, status: "maybe", campaign: "regulate-letter-pm" }),
  change(20, "sync", "edit politician", {
    id: 98,
    name: "Old MP",
    changed: { house: ["commons", "lords"], party: ["Labour", null], importantTarget: [false, true] },
  }),
  change(21, "jo@pauseai.uk", "apply held MP sync", { id: 13 }),
  change(22, "jo@pauseai.uk", "apply held politician sync", { id: 14 }),
  change(23, "jo@pauseai.uk", "discard held politician sync", { id: 15 }),
  change(24, "jo@pauseai.uk", "add note", { noteId: 3, politicianId: 7 }, { politician: POLLY }),
  change(
    25,
    "ada@pauseai.uk",
    "delete note",
    { noteId: 4, supporterId: 3 },
    { supporter: { id: 3, name: "Jane Example" } },
  ),
  change(26, "jo@pauseai.uk", "edit note", { noteId: 5, supporterId: 6 }),
  change(27, "jo@pauseai.uk", "save filter", { id: 3, list: "events" }),
  change(28, "jo@pauseai.uk", "update filter", { id: 3, list: "events" }),
  change(29, "jo@pauseai.uk", "rename filter", { id: 3, list: "events" }),
  change(30, "jo@pauseai.uk", "delete filter", { id: 3, list: "events" }),
  change(
    31,
    "jo@pauseai.uk",
    "add politician address",
    { politicianId: 7, address: "polly@example.com" },
    { politician: POLLY },
  ),
  change(32, "jo@pauseai.uk", "remove politician address", { politicianId: 7, address: "polly@example.com" }),
  change(
    33,
    "jo@pauseai.uk",
    "answer in waiting room",
    { personId: 11, messageId: 36 },
    { waiting: { id: 11, name: "Priya", number: "+447700900789", supporter: 9 } },
  ),
  change(
    34,
    "jo@pauseai.uk",
    "let in from waiting room",
    { personId: 12 },
    { waiting: { id: 12, name: null, number: "+447700900456", supporter: null } },
  ),
  change(35, "jo@pauseai.uk", "dismiss from waiting room", { personId: 13 }),
  change(
    36,
    "jo@pauseai.uk",
    "schedule mailing",
    { id: 4, recipients: 12 },
    { linked: { id: 4, name: "Frontier AI letter" } },
  ),
  change(37, "jo@pauseai.uk", "delete mailing", { id: 5 }),
  change(
    38,
    "jo@pauseai.uk",
    "stop broadcast",
    { id: 6, was: "sending" },
    { linked: { id: 6, name: "March reminder" } },
  ),
  change(
    39,
    "jo@pauseai.uk",
    "answer reply",
    { replyId: 99, answerId: 65 },
    { linked: { id: 6, in: 21, name: "Jane Smith", who: { id: 3, name: "Jane Smith" } } },
  ),
  change(
    40,
    "jo@pauseai.uk",
    "answer letter reply",
    { replyId: 7, letterId: 30, answerId: 8 },
    { linked: { id: 4, in: 30, name: "Polly Placeholder", who: { id: 7, name: "Polly Placeholder" } } },
  ),
  change(
    41,
    "jo@pauseai.uk",
    "record opt-out",
    { address: "jane.smith@example.com", list: "email", way: "reply", how: "STOP", replyId: 99 },
    { linked: { id: 6, in: 21, name: "Jane Smith" } },
  ),
  change(
    42,
    "jo@pauseai.uk",
    "edit campaign",
    { slug: "pm-letter", title: "Write to the PM", ask: null },
    {
      // Renamed since: the entry gives its title as it was.
      linked: { id: "pm-letter", name: "Write to the Prime Minister" },
    },
  ),
  change(43, "jo@pauseai.uk", "delete ask", {
    slug: "old-ask",
    title: "An old ask",
    kind: "letter",
    date: "2026-01-01",
    url: null,
  }),
  change(
    44,
    "jo@pauseai.uk",
    "decide conference bed",
    { slug: "pausecon", signup: 3, decision: "approved" },
    {
      linked: { id: 2, name: "PauseCon" },
    },
  ),
  change(
    45,
    "jo@pauseai.uk",
    "set event doc",
    { eventId: "evt-1", url: null, previous: null },
    {
      linked: { id: "evt-1", name: "Leeds meetup" },
    },
  ),
  change(
    46,
    "admin@pauseai.uk",
    "end staff sessions",
    { email: "jo@pauseai.uk", sessions: 2 },
    {
      linked: { id: "jo@pauseai.uk", name: "jo@pauseai.uk" },
    },
  ),
  // From a copy whose supporter is gone: by the copy's address, unlinked.
  change(
    47,
    "jo@pauseai.uk",
    "react to reply",
    { replyId: 98, emoji: "👍" },
    {
      linked: { id: 6, in: 22, name: "+447700900123", who: null },
    },
  ),
  // Gone since, or never from a reply: no link.
  change(48, "jo@pauseai.uk", "deal with reply", { replyId: 97, outcome: "nothing" }),
  change(49, "jo@pauseai.uk", "nothing to do on letter reply", { replyId: 6, letterId: 31 }),
  change(50, "postmark", "record opt-out", { address: "sam@example.org", list: "bulk", way: "complaint", how: "Spam" }),
  change(
    51,
    "jo@pauseai.uk",
    "edit ask",
    { slug: "frontier-ai-letter", title: "Frontier AI letter", kind: "letter", date: "2026-01-01", url: null },
    { linked: { id: "frontier-ai-letter", name: "Frontier AI letter" } },
  ),
  change(
    52,
    "jo@pauseai.uk",
    "add conference",
    { slug: "pausecon", name: "PauseCon", nights: [], events: [] },
    {
      linked: { id: 2, name: "PauseCon" },
    },
  ),
  change(
    53,
    "jo@pauseai.uk",
    "decide conference place",
    { slug: "pausecon", guest: "gst-1", event: "evt-2", decision: "declined" },
    { linked: { id: 2, name: "PauseCon" } },
  ),
  // Who signed up for a bed, while they're a supporter; with the conference gone, its slug and the sign-up's ID.
  change(
    54,
    "jo@pauseai.uk",
    "decide conference bed",
    { slug: "pausecon", signup: 4, decision: "declined" },
    { linked: { id: 2, name: "PauseCon", who: { id: 3, name: "Jane Example" } } },
  ),
  change(55, "jo@pauseai.uk", "decide conference bed", { slug: "old-con", signup: 5, decision: "approved" }),
  change(
    56,
    "jo@pauseai.uk",
    "set second send",
    { slug: "pm-letter", at: "2027-01-05T08:03:00.000Z", opening: "I wrote to you before." },
    { linked: { id: "pm-letter", name: "Write to the Prime Minister" } },
  ),
];
