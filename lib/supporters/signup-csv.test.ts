import { describe, expect, it } from "vitest";
import {
  isOutcode,
  readSignupFile,
  signupEventColumns,
  signupFileText,
  signupHeading,
  signupPileCounts,
  signupRows,
  signupWrongCells,
  whatsappRows,
  type SignupFileRead,
  type SignupPlan,
  type SignupPlanRow,
} from "./signup-csv";

type Read = Extract<SignupFileRead, { ok: true }>;

function read(text: string): Read {
  const file = readSignupFile(text, "paper", "GB");
  if (!file.ok) throw new Error(`Refused: ${file.reason}`);
  return file;
}

/** The people in a file, with `event` as the column linked to an event. */
const rows = (text: string, event: string | null = null) => signupRows(read(text), event, "GB");

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

describe("signupHeading", () => {
  it("ignores case, accents, spaces and punctuation", () => {
    expect(signupHeading(" E-mail Addréss? ")).toBe("emailaddress");
  });
});

describe("isOutcode", () => {
  it("knows a postcode's first half from a whole one", () => {
    for (const code of ["SE15", "se15", "M1", "EC1A"]) expect(isOutcode(code)).toBe(true);
    for (const code of ["SE15 1AA", "SE151AA", "London", ""]) expect(isOutcode(code)).toBe(false);
  });
});

describe("signupFileText", () => {
  it("reads UTF-8, UTF-16 by its first bytes, and Windows-1252 for what's neither", () => {
    expect(signupFileText(new TextEncoder().encode("Zoë").buffer as ArrayBuffer)).toBe("Zoë");
    expect(signupFileText(bytes(0xff, 0xfe, 0x5a, 0x00))).toBe("Z");
    expect(signupFileText(bytes(0x5a, 0x6f, 0xeb))).toBe("Zoë");
  });
});

describe("readSignupFile", () => {
  it("refuses a file with nothing in it", () => {
    expect(readSignupFile("", "paper", "GB")).toEqual({ ok: false, reason: "empty" });
    expect(readSignupFile(" \n,,,\n﻿", "paper", "GB")).toEqual({ ok: false, reason: "empty" });
  });

  it("says that it can't find an email, and what it did find", () => {
    expect(readSignupFile("Signed at,Comment\n1,2", "paper", "GB")).toEqual({
      ok: false,
      reason: "missing",
      missing: "email",
      headings: ["Signed at", "Comment"],
    });
    expect(readSignupFile("Name,Comment\na,b", "paper", "GB")).toMatchObject({ reason: "missing", missing: "email" });
  });

  it("needs no column of names", () => {
    expect(read("Email,Comment\na,b").columns.map((c) => c.field)).toEqual(["email", null]);
  });

  it("won't choose between two columns that could each be the one thing", () => {
    expect(readSignupFile("Name,Email,E-mail address\na,b,c", "paper", "GB")).toEqual({
      ok: false,
      reason: "clash",
      field: "email",
      headings: ["Email", "E-mail address"],
    });
  });

  it("finds the headings under titles, with commas, semicolons or tabs, and counts what's filled", () => {
    const file = read("﻿My list; for you;\n\nName;E-MAIL;Colour;\na;b@example.com;\n;c@example.com;red\n");
    expect(file.columns).toEqual([
      { heading: "Name", index: 0, field: "name", filled: 1 },
      { heading: "E-MAIL", index: 1, field: "email", filled: 2 },
      { heading: "Colour", index: 2, field: null, filled: 1 },
    ]);
    expect(read("Name\tEmail\na\tb").columns.map((c) => c.field)).toEqual(["name", "email"]);
    expect(read('"Notes, mostly",Name,Email\nx,y,z').columns.map((c) => c.field)).toEqual([null, "name", "email"]);
  });

  it("numbers rows by the line they start on, however lines end, and reads quotes", () => {
    const file = read('Name,Email\r\n"A ""B"" C",x@example.com\r"line\none",y@example.com\n\nlast,z@example.com');
    expect(file.rows).toEqual([
      { line: 2, cells: ['A "B" C', "x@example.com"] },
      { line: 3, cells: ["line one", "y@example.com"] },
      { line: 6, cells: ["last", "z@example.com"] },
    ]);
  });

  it("keeps a quote in the middle of a cell, and takes off what spreadsheets add", () => {
    expect(read('Name,Email\nJo "Joey" Bloggs,="a@example.com"').rows[0].cells).toEqual([
      'Jo "Joey" Bloggs',
      "a@example.com",
    ]);
  });

  it("ignores first and last names, as a supporter has one name", () => {
    const file = read("Name,First name,Surname,,Email\na,b,c,d,e");
    expect(file.columns.map((c) => c.field)).toEqual(["name", null, null, "email"]);
    expect(read("First name,Surname,Email\na,b,c").columns.map((c) => c.field)).toEqual([null, null, "email"]);
  });
});

describe("signupEventColumns", () => {
  it("offers ignored columns mostly of yes and no, with a yes in them", () => {
    const file = read(`Name,Email,March,Reason,Never,Blank
a,a@example.com,Y,ticked,no,
b,b@example.com,,scribble,no,
c,c@example.com,x,scribble,,`);
    expect(signupEventColumns(file)).toEqual(["March"]);
  });
});

describe("signupRows", () => {
  it("reads a person, with no event column", () => {
    expect(rows("Name,Email\n Jane   Smith , jane@example.com")).toEqual([
      {
        line: 2,
        name: "Jane Smith",
        email: "jane@example.com",
        phone: null,
        postcode: null,
        warnings: [],
        given: { name: "Jane   Smith", email: "jane@example.com" },
        city: null,
        going: false,
        problem: null,
      },
    ]);
  });

  it("reads every field, cleaning what it can", () => {
    const [person] = rows(
      "Name,Email,Phone,Postcode,Town,Newsletter,March\nJo Bloggs,JO Bloggs <JO@Example.com>,7700900123,se15   1aa,Leeds,Yes.,✓",
      "March",
    );
    expect(person).toEqual({
      line: 2,
      name: "Jo Bloggs",
      email: "jo@example.com",
      phone: "+447700900123",
      postcode: "SE15 1AA",
      warnings: [],
      // Each cell as the file had it, for showing one that's wrong.
      given: {
        name: "Jo Bloggs",
        email: "JO Bloggs <JO@Example.com>",
        phone: "7700900123",
        postcode: "se15   1aa",
        town: "Leeds",
      },
      city: "Leeds",
      going: true,
      problem: null,
    });
  });

  it("keeps a town with its state as one place, whichever the row has, where a country finds a town with one", () => {
    const file =
      "Email,Place,State\na@example.com,Lexington,Kentucky\nb@example.com,,Texas\nc@example.com,Leeds\nd@example.com";
    const inCountry = (country: "GB" | "US") => {
      const read = readSignupFile(file, "paper", country) as Read;
      return { fields: read.columns.map((c) => c.field), cities: signupRows(read, null, country).map((p) => p.city) };
    };
    expect(inCountry("US")).toEqual({
      fields: ["email", "town", "state"],
      cities: ["Lexington, Kentucky", "Texas", "Leeds", null],
    });
    // A UK town is looked up by its name alone, so a file's State column is ignored there.
    expect(inCountry("GB")).toEqual({ fields: ["email", "town", null], cities: ["Lexington", null, "Leeds", null] });
    const [long] = rows(`Email,Town\na@example.com,${"y".repeat(101)}`);
    expect(long).toMatchObject({ city: null, problem: null });
  });

  it("keeps a postal code as the organisation's country does, a dropped zero put back, and leaves out one that can't be its", () => {
    const codes = (country: "GB" | "US") =>
      signupRows(
        read("Email,Zip\na@example.com,02139-4307\nb@example.com,2139\nc@example.com,se15"),
        null,
        country,
      ).map((p) => p.postcode);
    expect(codes("US")).toEqual(["02139", "02139", null]);
    expect(codes("GB")).toEqual([null, null, "SE15"]);
  });

  it("takes a row with no name", () => {
    expect(rows("Name,Email\n,noname@example.com")[0]).toMatchObject({ name: "", problem: null });
  });

  it("copes with the ways an address and a phone number are written, and missing cells, keeping numbers international", () => {
    const people = rows(
      "Name,Email,Phone,Town\na,mailto:a @example.com.,+44 7700 900123\nb,b@example.com\nc,c@example.com,,\nd,d@example.com,7700 900 456\ne,e@example.com,\u202a+44 7700 900789\u202c",
    );
    expect(people.map((p) => [p.email, p.phone])).toEqual([
      ["a@example.com", "+447700900123"],
      ["b@example.com", null],
      ["c@example.com", null],
      ["d@example.com", "+447700900456"],
      // WhatsApp's export puts invisible characters round a number, in whatever file it ends up.
      ["e@example.com", "+447700900789"],
    ]);
  });

  it("takes a row cut short as blank in its missing cells, yes or no included", () => {
    const [person] = rows("Name,Email,March\na,a@example.com", "March");
    expect(person).toMatchObject({ going: false, problem: null });
  });

  it("drops an optional cell too long to be what it says", () => {
    const [person] = rows(`Name,Email,Postcode\na,a@example.com,${"y".repeat(101)}`);
    expect(person).toMatchObject({ postcode: null, problem: null });
  });

  it("holds back each kind of row it can't use", () => {
    const long = "x".repeat(101);
    const problems = rows(
      `Name,Email,Phone,March
${long},long@example.com,,
Nomail,,,
Bad,notanemail,,
Bad,two@example.com;three@example.com,,
Long,${"m".repeat(250)}@example.com,,
Phone,phone@example.com,call me,
Short,short@example.com,123,
Unread,unread@example.com,0770?900123,
Abroad,abroad@example.com,15555550100,
Twin,twin@example.com,,
Twin,TWIN@example.com,,
March,march@example.com,,?
Fine,fine@example.com,07700900123,no`,
      "March",
    ).map((p) => p.problem);
    expect(problems).toEqual([
      { kind: "long-name" },
      { kind: "no-email" },
      { kind: "bad-email" },
      { kind: "bad-email" },
      { kind: "bad-email" },
      { kind: "bad-phone" },
      { kind: "bad-phone" },
      { kind: "bad-phone" },
      { kind: "bad-phone" },
      { kind: "same-email" },
      { kind: "same-email" },
      { kind: "unread-yes-no", value: "?", column: "March" },
      null,
    ]);
  });

  it("ignores a column of yeses unless it's the one linked to the event", () => {
    const text = "Name,Email,March\na,a@example.com,maybe";
    expect(rows(text)[0]).toMatchObject({ going: false, problem: null });
    expect(rows(text, "Nothing like it")[0]).toMatchObject({ going: false, problem: null });
  });
});

const plan = (eventColumn: string | null, ...planRows: Partial<SignupPlanRow>[]): SignupPlan => ({
  input: {
    kind: "paper",
    csv: "",
    filename: "f.csv",
    eventId: null,
    eventColumn,
    signedOn: "2026-10-31",
    note: "",
  },
  eventName: null,
  signature: "",
  rows: planRows.map(
    (row, i) =>
      ({
        line: i + 2,
        name: "Jo",
        email: "jo@example.com",
        phone: null,
        postcode: null,
        city: null,
        going: false,
        problem: null,
        pile: "held",
        known: null,
        newEntry: false,
        ...row,
      }) as SignupPlanRow,
  ),
});

describe("signupPileCounts", () => {
  it("counts each pile", () => {
    expect(signupPileCounts(plan(null, { pile: "held" }, { pile: "none" }, { pile: "none" }))).toEqual({
      held: 1,
      register: 0,
      going: 0,
      none: 2,
      done: 0,
    });
  });
});

describe("a bulk upload's file", () => {
  it("is read as paper forms are, an email needed, but with its phone column ignored", () => {
    expect(readSignupFile("Name,Phone\nJo,07700900123", "bulk", "US")).toMatchObject({
      reason: "missing",
      missing: "email",
    });
    const file = readSignupFile(
      "Our list\nemail,name,phone,postal_code,place,state\na@example.com,A,(415) 555-0123,02139,Boston,MA",
      "bulk",
      "US",
    );
    if (!file.ok) throw new Error(file.reason);
    expect(file.columns.map((c) => c.field)).toEqual(["email", "name", null, "postcode", "town", "state"]);
    expect(signupRows(file, null, "US").map((row) => [row.phone, row.postcode, row.city])).toEqual([
      [null, "02139", "Boston, MA"],
    ]);
  });

  it("puts back a ZIP code's leading zero a spreadsheet dropped, and warns of one it couldn't read, which it ignores", () => {
    const file = readSignupFile("email,zip\na@example.com,2139\nb@example.com,12\nc@example.com,", "bulk", "US");
    if (!file.ok) throw new Error(file.reason);
    const read = signupRows(file, null, "US");
    expect(read.map((row) => [row.postcode, row.warnings, row.problem])).toEqual([
      ["02139", [], null],
      [null, [{ kind: "bad-postcode" }], null],
      [null, [], null],
    ]);
    expect(signupWrongCells(read[1])).toEqual({ error: null, warnings: ["postcode"] });
    expect(read[1].given).toEqual({ email: "b@example.com", postcode: "12" });
  });

  it("names the cell a problem holds its row back for", () => {
    const file = readSignupFile("email,phone\njo@example,\nkim@example.com,0770 bad", "paper", "GB");
    if (!file.ok) throw new Error(file.reason);
    expect(signupRows(file, null, "GB").map(signupWrongCells)).toEqual([
      { error: "email", warnings: [] },
      { error: "phone", warnings: [] },
    ]);
  });
});

describe("a WhatsApp group's file", () => {
  const group = (text: string) => {
    const file = readSignupFile(text, "whatsapp", "GB");
    if (!file.ok) throw new Error(`Refused: ${file.reason}`);
    return file;
  };

  it("needs only a phone column, and finds its headings under titles by it", () => {
    expect(readSignupFile("Name,Email\nJo,jo@example.com", "whatsapp", "GB")).toEqual({
      ok: false,
      reason: "missing",
      missing: "phone",
      headings: ["Name", "Email"],
    });
    const file = group("Oxford group\nName,Phone,Email,Postcode,Town\nJo,07700900123,jo@example.com,SE15,Oxford");
    expect(file.columns.map((c) => [c.heading, c.field])).toEqual([
      ["Name", "name"],
      ["Phone", "phone"],
      ["Email", null],
      ["Postcode", null],
      ["Town", "town"],
    ]);
    expect(whatsappRows(file, "GB").map((row) => row.city)).toEqual(["Oxford"]);
  });

  it("reads each member's number and profile name, holding back what can't be a number", () => {
    expect(
      whatsappRows(
        group(
          `Name,Phone\nJane  🌻,‪+44 7700 900123‬\n,7700900456\nNone,\nWords,call me\n${"x".repeat(101)},07700900789`,
        ),
        "GB",
      ).map((row) => [row.name.length > 20 ? "long" : row.name, row.phone, row.problem?.kind ?? null]),
    ).toEqual([
      ["Jane 🌻", "+447700900123", null],
      ["", "+447700900456", null],
      ["None", null, "no-phone"],
      ["Words", null, "bad-phone"],
      ["long", "+447700900789", "long-name"],
    ]);
  });

  it("takes a member with no name column by their number", () => {
    expect(
      whatsappRows(group("Phone\n07700900123"), "GB").map((row) => [row.name, row.email, row.postcode, row.city]),
    ).toEqual([["", "", null, null]]);
    // A row cut short has no name.
    expect(whatsappRows(group("Phone,Name\n07700900123"), "GB").map((row) => row.name)).toEqual([""]);
  });
});
