import { describe, expect, it } from "vitest";
import {
  hasPart,
  hostsOf,
  ORGANISATIONS,
  organisationById,
  organisationOfHost,
  PAUSEAI_UK_ORGANISATION,
  TREATY_ORGANISATION,
  type Organisation,
} from "./organisations";

describe("the organisations", () => {
  it("each have an id and addresses of their own", () => {
    const ids = ORGANISATIONS.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    const hosts = ORGANISATIONS.flatMap(hostsOf);
    expect(new Set(hosts).size).toBe(hosts.length);
  });

  it("are found by an address of theirs, and by id", () => {
    expect(hostsOf(TREATY_ORGANISATION)).toEqual(["aitreaty.now", "www.aitreaty.now"]);
    expect(organisationOfHost("www.pauseai.uk")).toBe(PAUSEAI_UK_ORGANISATION);
    expect(organisationOfHost("localhost")).toBeUndefined();
    expect(organisationById(TREATY_ORGANISATION.id)).toBe(TREATY_ORGANISATION);
    expect(() => organisationById(99)).toThrow("No organisation has the id 99");
  });

  it("have a part by having it, its section or every part", () => {
    const some: Organisation = { ...TREATY_ORGANISATION, parts: ["supporters/people", "admin"] };
    expect(hasPart(some, "supporters/people")).toBe(true);
    expect(hasPart(some, "admin/errors")).toBe(true);
    expect(hasPart(some, "supporters/broadcasts")).toBe(false);
    expect(hasPart(PAUSEAI_UK_ORGANISATION, "supporters/broadcasts")).toBe(true);
    expect(hasPart(TREATY_ORGANISATION, "supporters/people")).toBe(false);
  });
});
