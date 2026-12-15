import { describe, expect, it } from "vitest";
import {
  ADDRESS_FORMS,
  BODIES,
  byBody,
  houseDefinition,
  houseIsSql,
  HOUSES,
  housesOf,
  housesWhere,
  isHouse,
  SHARED_INBOXES,
} from "./politician-houses";

describe("the houses", () => {
  it("know a house's name from any other text", () => {
    expect(isHouse("senedd")).toBe(true);
    expect(isHouse("parliament")).toBe(false);
    expect(isHouse("")).toBe(false);
  });

  it("each belong to one body or to none, and every body has a house", () => {
    expect(housesOf("parliament")).toEqual(["commons", "lords"]);
    expect(byBody(housesOf)).toEqual({
      parliament: ["commons", "lords"],
      "scottish-parliament": ["scottish-parliament"],
      senedd: ["senedd"],
      "ni-assembly": ["ni-assembly"],
    });
    expect(HOUSES.filter((house) => houseDefinition(house).body === null)).toEqual(["other"]);
    for (const body of BODIES) expect(housesOf(body), body).not.toEqual([]);
  });

  it("are found by what their definition says", () => {
    expect(housesWhere((house) => house.byPostcode)).toEqual(["commons"]);
    expect(housesWhere((house) => house.peers)).toEqual(["lords"]);
    expect(housesWhere((house) => house.seat === null)).toEqual(["lords"]);
    expect(housesWhere(() => false)).toEqual([]);
  });

  it("find a member by postcode only where a seat has one member, as a postcode is in one seat", () => {
    for (const house of housesWhere((definition) => definition.byPostcode)) {
      expect(houseDefinition(house).seat, house).toBe("one-member");
    }
  });

  it("write a mark as letters alone, which is how an address is read, and a house's own differs from every other's", () => {
    const marks = ADDRESS_FORMS.map((form) => form.mark);
    expect(marks).toEqual(["mp", "msp", "ms", "mla"]);
    for (const mark of marks) expect(mark).toMatch(/^[a-z]+$/);
    expect(new Set(marks).size).toBe(marks.length);
  });

  it("have their members' addresses on one of the parliament's own domains, or under one", () => {
    for (const { domains, membersAt } of ADDRESS_FORMS) {
      expect(
        domains.some((domain) => membersAt === domain || membersAt.endsWith(`.${domain}`)),
        membersAt,
      ).toBe(true);
    }
  });

  it("list each shared inbox, lowercased as an address is kept", () => {
    expect(SHARED_INBOXES).toEqual(["contactholmember@parliament.uk"]);
    for (const inbox of SHARED_INBOXES) expect(inbox).toBe(inbox.toLowerCase());
  });

  it("write a member's letters in capitals, as they follow a name", () => {
    for (const house of HOUSES) {
      for (const letters of houseDefinition(house).letters) expect(letters, house).toMatch(/^[A-Z]+$/);
    }
  });

  it("write houses into SQL as text, each name being letters and hyphens alone", () => {
    expect(houseIsSql("p.house", ["commons"])).toBe("p.house IN ('commons')");
    expect(houseIsSql("house", ["commons", "ni-assembly"])).toBe("house IN ('commons', 'ni-assembly')");
    for (const house of HOUSES) expect(house).toMatch(/^[a-z-]+$/);
  });
});
