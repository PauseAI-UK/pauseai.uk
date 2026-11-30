import { describe, expect, it } from "vitest";
import { allLettersSearch, lettersSearch } from "./list-search";

describe("lettersSearch", () => {
  const none = {
    status: undefined,
    search: undefined,
    answered: undefined,
    tab: undefined,
    campaign: undefined,
    flags: undefined,
    backend: undefined,
    consent: undefined,
    not: undefined,
    sort: { key: "created", dir: "desc" },
    page: 1,
  };
  const blank = {
    tab: "",
    status: "",
    q: "",
    answered: "",
    campaign: [],
    flag: [],
    backend: [],
    sort: "",
    dir: "",
    page: "",
  };

  it("filters by a status, a search, whether answered, campaigns, the MP's markers, and where from, and sorts", () => {
    expect(
      lettersSearch({
        status: "sent",
        q: " jane ",
        answered: "yes",
        campaign: ["regulate-letter-pm", "!pauseai-info-deepmind"],
        flag: ["test", "!important"],
        backend: ["airtable", "!gmail"],
        sort: "from",
        dir: "asc",
        page: "2",
      }),
    ).toEqual({
      tab: "",
      status: "sent",
      q: " jane ",
      answered: "yes",
      campaign: ["regulate-letter-pm", "!pauseai-info-deepmind"],
      flag: ["test", "!important"],
      backend: ["airtable", "!gmail"],
      sort: "from",
      dir: "asc",
      page: "2",
      filter: {
        status: "sent",
        search: "jane",
        answered: "yes",
        campaign: ["regulate-letter-pm"],
        flags: ["test"],
        backend: ["airtable"],
        not: { campaign: ["pauseai-info-deepmind"], flags: ["important"], backend: ["gmail"] },
        sort: { key: "from", dir: "asc" },
        page: 2,
      },
    });
    expect(lettersSearch({ answered: "no", backend: "postmark", campaign: "support-sobel-bill" }).filter).toEqual({
      ...none,
      answered: "no",
      backend: ["postmark"],
      campaign: ["support-sobel-bill"],
    });
  });

  it("filters by nothing when each is blank or unknown, newest written first", () => {
    expect(lettersSearch({})).toEqual({ ...blank, filter: none });
    expect(
      lettersSearch({
        status: "nope",
        q: "  ",
        answered: "maybe",
        campaign: ["Not A Slug", "!"],
        flag: "nope",
        backend: "nope",
        sort: "nope",
      }).filter,
    ).toEqual(none);
    // A name every object inherits isn't a status; nor is a kind of event, which a letter's status never is.
    for (const status of ["toString", "replied", "auto_reply"]) expect(lettersSearch({ status }).filter).toEqual(none);
    expect(lettersSearch({ answered: "auto" }).filter).toEqual({ ...none, answered: "auto" });
  });
});

describe("allLettersSearch", () => {
  it("reads who an email is to, leaving out what's no ID", () => {
    expect(allLettersSearch({ to: ["5", "!6", "x"] }).filter).toMatchObject({ to: [5], notTo: [6] });
  });
});
