import { describe, expect, it } from "vitest";
import { AUDIT_LOG_LIST, changesSearch, sentEmailsSearch } from "./list-search";

describe("changesSearch", () => {
  it("reads the audit log's filters, any and none, and its sort, as typed and as applied", () => {
    expect(
      changesSearch({
        q: " polly ",
        actor: ["jo@pauseai.uk", "!sync"],
        action: "!add note",
        when: "30",
        sort: "actor",
        dir: "asc",
        page: "2",
        saved: "4",
      }),
    ).toEqual({
      q: " polly ",
      actor: ["jo@pauseai.uk", "!sync"],
      action: ["!add note"],
      when: "30",
      sort: "actor",
      dir: "asc",
      page: "2",
      saved: "4",
      filter: {
        search: "polly",
        actor: ["jo@pauseai.uk"],
        action: undefined,
        days: 30,
        not: { actor: ["sync"], action: ["add note"] },
        sort: { key: "actor", dir: "asc" },
        page: 2,
      },
    });
  });

  it("is newest first, of everything, with nothing asked for, or what it doesn't know", () => {
    const { filter } = changesSearch({ when: "5", sort: "details", q: "  " });
    expect(filter).toEqual({
      search: undefined,
      actor: undefined,
      action: undefined,
      days: undefined,
      not: undefined,
      sort: { key: "day", dir: "desc" },
      page: 1,
    });
  });
});

describe("sentEmailsSearch", () => {
  it("reads the sent emails' filters and search, those to leave out apart", () => {
    const { filter, ...typed } = sentEmailsSearch({
      q: " jane ",
      purpose: ["letter", "!relay"],
      outcome: "sent",
      provider: "!gmail",
      link: ["campaign", "!mailing", "nonsense"],
      sort: "subject",
      dir: "asc",
      page: "2",
    });
    expect(typed).toEqual({
      sort: "subject",
      dir: "asc",
      q: " jane ",
      purpose: ["letter", "!relay"],
      outcome: ["sent"],
      provider: ["!gmail"],
      link: ["campaign", "!mailing", "nonsense"],
      page: "2",
    });
    expect(filter).toEqual({
      search: "jane",
      sort: { key: "subject", dir: "asc" },
      purpose: ["letter"],
      outcome: ["sent"],
      provider: undefined,
      link: ["campaign"],
      not: { purpose: ["relay"], provider: ["gmail"], link: ["mailing"] },
      page: 2,
    });
    expect(sentEmailsSearch({}).filter).toEqual({
      search: undefined,
      sort: { key: "when", dir: "desc" },
      purpose: undefined,
      outcome: undefined,
      provider: undefined,
      link: undefined,
      not: undefined,
      page: 1,
    });
  });
});

it("keeps the audit log's filters and sort in a saved filter", () => {
  expect(AUDIT_LOG_LIST.saved).toEqual(["q", "actor", "action", "when", "sort", "dir"]);
});
