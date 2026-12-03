import { describe, expect, it } from "vitest";
import { eventVenue, heldOnline, type EventWhere } from "./venue";

const event = (more: Partial<EventWhere>): EventWhere => ({
  name: "An event",
  venue: null,
  city: null,
  tags: [],
  locationType: "offline",
  ...more,
});

describe("eventVenue", () => {
  it("says the venue and its city, as Luma's event page does", () => {
    expect(eventVenue(event({ venue: "The Oxford Blue", city: "Oxford" }))).toBe("The Oxford Blue, Oxford");
    expect(eventVenue(event({ venue: "Quakers", city: "Guildford", tags: ["Surrey"] }))).toBe("Quakers, Guildford");
  });

  it("says the city once where the venue's name ends in it, whatever the case", () => {
    expect(eventVenue(event({ venue: "Parliament Square, London", city: "London" }))).toBe("Parliament Square, London");
    expect(eventVenue(event({ venue: "Bristol", city: "bristol" }))).toBe("Bristol");
    expect(eventVenue(event({ venue: "Oxford Town Hall", city: "Oxford" }))).toBe("Oxford Town Hall, Oxford");
    expect(eventVenue(event({ venue: "New London", city: "London" }))).toBe("New London, London");
  });

  it("says either alone, when Luma has only one", () => {
    expect(eventVenue(event({ venue: "Venue TBD", tags: ["Scotland"] }))).toBe("Venue TBD");
    expect(eventVenue(event({ city: "Leicester" }))).toBe("Leicester");
  });

  it("says Online for one held online, and nothing for one with nothing to go on", () => {
    expect(eventVenue(event({ tags: ["Online", "Scotland"], locationType: "unknown" }))).toBe("Online");
    expect(eventVenue(event({ locationType: "zoom" }))).toBe("Online");
    expect(eventVenue(event({ tags: ["Oxford"] }))).toBeNull();
    expect(eventVenue(event({ locationType: null }))).toBeNull();
  });
});

describe("heldOnline", () => {
  it("is online when tagged so, or with no city when Luma or its name says so", () => {
    expect(heldOnline(event({ city: "Leeds", tags: ["Online"] }))).toBe(true);
    expect(heldOnline(event({ locationType: "meet" }))).toBe(true);
    expect(heldOnline(event({ name: "Online meetup", locationType: "unknown" }))).toBe(true);
    expect(heldOnline(event({ locationType: null }))).toBe(false);
    expect(heldOnline(event({ city: "Leeds", locationType: "zoom" }))).toBe(false);
  });
});
