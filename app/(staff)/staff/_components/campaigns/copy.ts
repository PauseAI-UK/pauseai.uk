// Every word of the campaigns' staff pages: the list of campaigns, a
// campaign's page, writing its letter, and the form of one staff make. A
// mailing's words, which these pages share, are the mailings' own
// (../mailings/copy.ts).
import { count } from "@/lib/content/plural";
import { mailingsCopy as wordsTheServerUses } from "@/lib/mailings/copy";

/** What can't be done to a campaign staff made once supporters have written letters for it: the form's hints and refusals. */
const campaignLimits = {
  notDeletable: "Campaigns can't be deleted once supporters have written letters for them.",
  askFixed: "The ask can't be changed now, as supporters have written letters for this campaign.",
};

export const campaignsCopy = {
  // The campaigns page (/staff/supporters/campaigns): letters supporters write to politicians, and each campaign's own page.
  // Writing a campaign's letter (/staff/supporters/campaigns/<slug>/letter): its draft, a preview for an MP, and publishing it.
  campaignLetter: {
    title: (campaign: string) => `Editing the letter for “${campaign}”`,
    write: "Write",
    preview: "Preview of what a constituent is given",
    noMps: "There are no MPs to preview the letter for.",
    // The preview signs the letter with a made-up sender, as each supporter's own name and address go there.
    exampleSender: "Jane Smith",
    exampleAddress: ["1 High Street", "AB1 2CD"],
    publishTitle: "Publish",
    publish: "Publish the letter",
    // Why it can't be published, under the button.
    refusals: {
      // As the mailings' Schedule button says them.
      "no-subject": wordsTheServerUses.mailingPages.problems["no-subject"],
      "no-letter": wordsTheServerUses.mailingPages.problems["no-letter"],
      "not-draft": "This draft has already been published. Reload the page to see it.",
      gone: "This draft has been deleted, so it can't be published.",
    },
  },
  // A campaign staff make, its title over the site's form: its form, adding one or editing one. The new one's
  // title is the campaigns page's button to it, too.
  campaignForm: {
    newTitle: "New campaign",
    editTitle: (title: string) => `Edit the campaign “${title}”`,
    // The campaign's title, which heads its page on the site, and names it here; and an example in its box.
    title: "Heading on its page",
    titleExample: "Demand a giant pause button in every data centre",
    // What's under the box of a new one's slug, its Public URL, which the title suggests until staff type their own.
    slugHint: "This is used in the campaign's web address. It can't be changed later.",
    // What the campaign's letter asks MPs to do, whose answers its page counts.
    ask: "Ask of MPs",
    save: "Save campaign",
    delete: "Delete campaign",
    // In place of Delete, and under the ask, once supporters have written letters for it.
    notDeletable: campaignLimits.notDeletable,
    askFixed: campaignLimits.askFixed,
    refusals: {
      "no-title": "Give the campaign a title.",
      "bad-slug": "Use only lower-case letters, numbers and hyphens in the identifier.",
      "slug-taken": "Another campaign has this identifier already.",
      "ask-fixed": campaignLimits.askFixed,
      "in-use": campaignLimits.notDeletable,
      gone: "This campaign has been deleted.",
    },
  },
  // A campaign's second send (lib/campaigns/second-send.ts): its card on the campaign's page, and its form.
  secondSend: {
    title: "⁂ Second send",
    none: "⁂ None. Letters for this campaign go once.",
    set: "⁂ Set up",
    change: "⁂ Change",
    when: "⁂ When",
    opening: "⁂ Opening line",
    // How many writers chose each, and how many have gone.
    counts: {
      wanted: "⁂ Will go again",
      sent: "⁂ Sent",
      cancelled: "⁂ Cancelled",
      declined: "⁂ Chose just once",
      sending: "⁂ Sending",
      uncertain: "⁂ Uncertain",
    },
    formTitle: (title: string) => `⁂ Second send of “${title}”`,
    // Above the form.
    intro:
      "⁂ Each letter written before the day it goes, whose writer keeps it, goes again then, as a reply in its thread: this opening line, then the letter quoted.",
    openingHint: "⁂ The MP reads this first. A blank line starts a new paragraph.",
    save: "⁂ Save",
    remove: "⁂ Remove the second send",
    refusals: {
      "no-opening": "⁂ Write the opening line.",
      "too-soon": "⁂ That time has passed. Choose a later one.",
      gone: "⁂ This campaign can't have a second send.",
    },
  },
  campaigns: {
    title: "Campaigns",
    intro: "Letters supporters write to politicians, through a form on the site",
    none: "No campaigns yet.",
    fromSupporters: "From supporters",
    noLetters: "No letters",
    // In the list of campaigns, after a dot, as a mailing's row says where it stands: how many of its letters went.
    sent: (n: number) => `${count(n, "letter", "letters")} sent`,
    started: "Started",
    last: "Last letter",
    from: "From",
    to: "To",
    supporters: (n: number) => count(n, "supporter", "supporters"),
    lettersTo: (letters: number, politicians: number) =>
      `${count(letters, "letter", "letters")} to ${count(politicians, "politician", "politicians")}`,
    theLetter: "The letter",
    publicPage: "Public page",
    seePublicPage: "See it",
    version: "Version of the letter",
    // Beside the latest version's line, opening the list of every version.
    earlierVersions: (n: number) => `Earlier versions (${n})`,
    // Under the version's line, while a draft has changes that aren't published.
    unpublished: (at: string, by: string | null) => `Unpublished changes, last saved ${at}${by ? ` by ${by}` : ""}`,
    // Under a version of a campaign's letter: when it was published, by whom if staff did, and its letters.
    versionLine: (from: string | null, by: string | null, n: number) =>
      `${[from && `Published ${from}`, by && `by ${by}`].filter(Boolean).join(" ")}${from ? " · " : ""}${count(n, "letter", "letters")}`,
    // The letters from before staff could edit a campaign's letter, as a version in the list.
    beforeVersions: (n: number) => `Before versions: ${count(n, "letter", "letters")}`,
    ownDrafts: "We didn't keep the template for these letters. Each letter shows what was sent.",
    // Over the letter, for a campaign in the code: opening its draft, or going back to the one open.
    editLetter: "Edit the letter",
    carryOn: "Carry on with the draft",
    // Over a campaign's letter, as a mailing's says who it's to.
    fromEach: "Each supporter",
    lettersTitle: "Letters",
    // Over the letters one of the counts has chosen, and the way back to them all.
    // Over the letters whose text was changed; those a state's count chooses are headed as a mailing's are (copyStates.tabs).
    tabs: {
      changed: "Letters with the text changed",
    },
    showAll: "Show all the letters",
    // Under how much of their letters was their own, leading to those letters.
    changedLink: (n: number) => `${n} changed the wording`,
    columns: { politician: "Politician", from: "From", ownWords: "Own words", status: "Status" },
    // A campaign letter's fields that aren't the MP's (lib/politicians/letter-fields.ts): the sender's.
    fields: {
      sender: "Sender's name",
      postcode: "Postcode",
    },
    noText: "We've lost the text.",
    // In place of the letter, for a campaign staff made whose letter they haven't published yet.
    notPublished: "No letter has been published yet.",
  },
};
