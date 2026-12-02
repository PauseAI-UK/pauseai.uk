import { describe, expect, it } from "vitest";
import { eventPlace, heldOnline, type EventWhere } from "./place";

const event = (more: Partial<EventWhere>): EventWhere => ({
  name: "An event",
  city: null,
  tags: [],
  locationType: "offline",
  ...more,
});

describe("eventPlace", () => {
  it("says a city once when its local group's tag names it, whatever the case or the words around it", () => {
    expect(eventPlace(event({ city: "London", tags: ["Big events", "London"] }))).toBe("London");
    expect(eventPlace(event({ city: "City of London", tags: ["london"] }))).toBe("City of London");
  });

  it("puts a local group the city doesn't name after it", () => {
    expect(eventPlace(event({ city: "Bristol", tags: ["West of England"] }))).toBe("Bristol (West of England)");
    expect(eventPlace(event({ city: "Royal Tunbridge Wells", tags: ["Kent"] }))).toBe("Royal Tunbridge Wells (Kent)");
    expect(eventPlace(event({ city: "Londonderry", tags: ["London"] }))).toBe("Londonderry (London)");
  });

  it("says Online for one online, with its local group's, if it's a group's call", () => {
    expect(eventPlace(event({ tags: ["Online"], locationType: "meet" }))).toBe("Online");
    expect(eventPlace(event({ tags: ["Online", "Scotland"], locationType: "unknown" }))).toBe("Online (Scotland)");
    expect(eventPlace(event({ locationType: "zoom" }))).toBe("Online");
  });

  it("names one in person with no city by its local group, or says nothing", () => {
    expect(eventPlace(event({ tags: ["Oxford"] }))).toBe("Oxford");
    expect(eventPlace(event({ tags: ["Oxford"], locationType: null }))).toBe("Oxford");
    expect(eventPlace(event({ tags: ["Big events"] }))).toBeNull();
    expect(eventPlace(event({}))).toBeNull();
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
