import { describe, expect, it } from "vitest";
import { jobProblems } from "@/lib/jobs/copy";
import { problemLinks } from "./problem-links";

describe("problemLinks", () => {
  it("links each contact whose number a CiviCRM import couldn't read to its page in CiviCRM", () => {
    expect(problemLinks(jobProblems.civicrmNumbersUnread({ count: 2, contacts: [1201, 1874] }))).toEqual([
      { words: "1201", href: "https://crm.pauseai.info/civicrm/contact/view?reset=1&cid=1201" },
      { words: "1874", href: "https://crm.pauseai.info/civicrm/contact/view?reset=1&cid=1874" },
    ]);
  });

  it("gives none for a CiviCRM import's problem kept with its count alone", () => {
    const { contacts: _, ...counted } = jobProblems.civicrmNumbersUnread({ count: 3, contacts: [1] }).values;
    expect(problemLinks({ code: "jobs.civicrmNumbersUnread", values: counted, what: "3" })).toEqual([]);
    expect(problemLinks({ code: "jobs.civicrmNumbersUnread", what: "3" })).toEqual([]);
  });

  it("leaves out anything in the list that isn't an ID", () => {
    expect(problemLinks({ code: "jobs.civicrmNumbersUnread", values: { contacts: [1201, "x"] }, what: "" })).toEqual([
      { words: "1201", href: "https://crm.pauseai.info/civicrm/contact/view?reset=1&cid=1201" },
    ]);
  });

  it("gives none for a problem that gives no links, or one kept before problems had codes", () => {
    expect(problemLinks(jobProblems.notUnderstood({ count: 2 }))).toEqual([]);
    expect(problemLinks({ what: "An example problem" })).toEqual([]);
  });
});
