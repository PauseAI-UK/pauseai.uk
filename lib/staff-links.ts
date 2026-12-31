import { partOf, type StaffPartId } from "./staff-sections";

// The address of every staff page, each built from its part's in the tree
// (lib/staff-sections.ts). Links, redirects, lists' paths, SQL and tests
// take a page's address from here, so moving a page is moving its folder
// and changing its line. What follows an address, such as ?q=, is its
// caller's. tests/checks/staff-addresses.test.ts fails on one written out
// elsewhere. One place can't read this: the database's
// supporter_activity_form view writes the addresses of a politician and of an
// upload of sign-ups, so moving either takes a migration too.

/** What names a thing in an address: a row's ID or a slug. It's made safe for a path here. */
type Id = string | number;

/** The address of a page of `part`: the part's own, then `steps`. */
const at = (part: StaffPartId, ...steps: Id[]) => [partOf(part).href, ...steps.map(encodeURIComponent)].join("/");

export const staffHref = {
  /** Your account, which is outside the tree. */
  me: "/staff/me",

  supporters: at("supporters/people"),
  supportersDownload: at("supporters/people", "download"),
  supporter: (id: Id) => at("supporters/people", id),
  supporterLetters: (id: Id) => at("supporters/people", id, "letters"),
  eraseSupporter: (id: Id) => at("supporters/people", id, "erase"),

  campaigns: at("supporters/campaigns"),
  newCampaign: at("supporters/campaigns", "new"),
  campaign: (slug: Id) => at("supporters/campaigns", slug),
  editCampaign: (slug: Id) => at("supporters/campaigns", slug, "edit"),
  /** The letter a campaign asks people to send, and its versions. */
  campaignLetter: (slug: Id) => at("supporters/campaigns", slug, "letter"),
  /** A letter a supporter sent, whichever campaign it's from. */
  supporterLetter: (id: Id) => at("supporters/campaigns", "letters", id),

  broadcasts: at("supporters/broadcasts"),
  newBroadcast: at("supporters/broadcasts", "new"),
  broadcast: (id: Id) => at("supporters/broadcasts", id),
  /** One person's copy of a broadcast, with their replies. */
  broadcastCopy: (id: Id, copy: Id) => at("supporters/broadcasts", id, copy),
  /** Where a broadcast's files are, each at its ID below. */
  broadcastFiles: (id: Id) => at("supporters/broadcasts", id, "files"),
  mapTile: (zoom: Id, x: Id, y: Id) => at("supporters/broadcasts", "map-tiles", zoom, x, y),

  blockedAddresses: at("supporters/blocked-addresses"),
  blockedAddressesDownload: at("supporters/blocked-addresses", "download"),
  importSignups: at("supporters/import-sign-ups"),
  signupUploads: at("supporters/import-sign-ups", "previous"),
  signupUpload: (id: Id) => at("supporters/import-sign-ups", "previous", id),
  waitingRoom: at("supporters/waiting-room"),

  politicians: at("politicians/people"),
  politiciansDownload: at("politicians/people", "download"),
  politician: (id: Id) => at("politicians/people", id),

  asks: at("politicians/asks"),
  newAsk: at("politicians/asks", "new"),
  ask: (slug: Id) => at("politicians/asks", slug),
  editAsk: (slug: Id) => at("politicians/asks", slug, "edit"),

  mailings: at("politicians/mailings"),
  mailing: (id: Id) => at("politicians/mailings", id),
  /** One politician's letter from a mailing. */
  mailingLetter: (id: Id, letter: Id) => at("politicians/mailings", id, "letters", letter),
  /** Where a mailing's files are, each at its ID below. */
  mailingFiles: (id: Id) => at("politicians/mailings", id, "files"),

  correspondence: at("politicians/correspondence"),
  correspondenceDownload: at("politicians/correspondence", "download"),
  oneOff: (id: Id) => at("politicians/correspondence", "one-off", id),
  addressesToFix: at("politicians/addresses-to-fix"),
  addressesToFixDownload: at("politicians/addresses-to-fix", "download"),

  events: at("outreach/events"),
  event: (id: Id) => at("outreach/events", id),
  conferences: at("outreach/conferences"),
  newConference: at("outreach/conferences", "new"),
  conference: (id: Id) => at("outreach/conferences", id),
  editConference: (id: Id) => at("outreach/conferences", id, "edit"),
  reviewConference: (id: Id) => at("outreach/conferences", id, "review"),
  conferenceDownload: (id: Id) => at("outreach/conferences", id, "download"),
  press: at("outreach/press"),

  scheduledJobs: at("admin/scheduled-jobs"),
  scheduledJob: (slug: Id) => at("admin/scheduled-jobs", slug),
  sentEmails: at("admin/sent-emails"),
  auditLog: at("admin/audit-log"),
  auditLogDownload: at("admin/audit-log", "download"),
  errors: at("admin/errors"),
  error: (id: Id) => at("admin/errors", id),
  keys: at("admin/keys"),
  accounts: at("admin/accounts"),
  account: (email: Id) => at("admin/accounts", email),
};
