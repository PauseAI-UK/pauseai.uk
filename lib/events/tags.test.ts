import { describe, expect, it } from "vitest";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { tagsForEvent } from "./tags";

const UK = PAUSEAI_UK_ORGANISATION.events;

const TAGS = ["Big events", "Cambridge", "London", "Online", "Oxford", "Scotland", "West of England"];

const event = (over: Partial<Parameters<typeof tagsForEvent>[0]>) => ({
  name: "A meet-up",
  city: null,
  region: null,
  locationType: "offline",
  ...over,
});

describe("tagsForEvent", () => {
  it("tags an event in person by its city", () => {
    expect(tagsForEvent(event({ city: "Cambridge" }), TAGS, UK)).toEqual(["Cambridge"]);
  });

  it("tags one by a place that belongs to a tag, in its city, name or region", () => {
    expect(tagsForEvent(event({ city: "Bristol" }), TAGS, UK)).toEqual(["West of England"]);
    expect(tagsForEvent(event({ name: "PauseAI Southwest Meetup" }), TAGS, UK)).toEqual(["West of England"]);
    expect(tagsForEvent(event({ city: "Dundee", region: "Scotland" }), TAGS, UK)).toEqual(["Scotland"]);
    expect(tagsForEvent(event({ city: "Royal Tunbridge Wells" }), [...TAGS, "Kent"], UK)).toEqual(["Kent"]);
    expect(tagsForEvent(event({ city: "Tunbridge Wells" }), [...TAGS, "Kent"], UK)).toEqual(["Kent"]);
    // The words a local group's page knows its events by, which tagging shares.
    expect(tagsForEvent(event({ city: "Bath" }), TAGS, UK)).toEqual(["West of England"]);
    expect(tagsForEvent(event({ city: "Salford" }), [...TAGS, "Manchester"], UK)).toEqual(["Manchester"]);
  });

  it("goes by whole words, whatever the case", () => {
    expect(tagsForEvent(event({ name: "PauseAI LONDON social" }), TAGS, UK)).toEqual(["London"]);
    expect(tagsForEvent(event({ name: "Oxfordian talk", city: "Reading" }), TAGS, UK)).toBeNull();
  });

  it("isn't clear for a place with no tag, or none given", () => {
    expect(tagsForEvent(event({ city: "Norwich" }), TAGS, UK)).toBeNull();
    expect(tagsForEvent(event({}), TAGS, UK)).toBeNull();
  });

  it("isn't clear when the name and city say different places", () => {
    expect(tagsForEvent(event({ name: "Oxford bus to the march", city: "London" }), TAGS, UK)).toBeNull();
  });

  it("tags a call Online, with the place tag of a group's", () => {
    expect(tagsForEvent(event({ name: "TuesdayPauseday", locationType: "meet" }), TAGS, UK)).toEqual(["Online"]);
    expect(tagsForEvent(event({ name: "PauseAI Oxfordshire Organising", locationType: "zoom" }), TAGS, UK)).toEqual([
      "Online",
      "Oxford",
    ]);
  });

  it("takes one with no place or way of meeting as online only if its name says", () => {
    expect(tagsForEvent(event({ name: "West of England Online Meetup", locationType: "unknown" }), TAGS, UK)).toEqual([
      "Online",
      "West of England",
    ]);
    expect(
      tagsForEvent(event({ name: "Lessons for the West of England", locationType: "unknown" }), TAGS, UK),
    ).toBeNull();
  });

  it("isn't clear for a call if the calendar has no Online tag", () => {
    expect(tagsForEvent(event({ locationType: "meet" }), ["London"], UK)).toBeNull();
  });

  it("never gives a tag that isn't a place by its words", () => {
    expect(tagsForEvent(event({ name: "Big events and online things", city: "London" }), TAGS, UK)).toEqual(["London"]);
  });

  it("never gives the tag for marches, and tags an event whose name says it by its place", () => {
    const [name, tags] = ["Poster making for the Marches", ["Boston", "Marches"]];
    expect(tagsForEvent(event({ name, city: "Boston" }), tags, ALLIANCE_ORGANISATION.events)).toEqual(["Boston"]);
    expect(tagsForEvent(event({ name, city: "Berlin" }), tags, ALLIANCE_ORGANISATION.events)).toBeNull();
  });

  it("follows what the organisation's tags mean: with no Online tag of its own, a call isn't clear, and its words for places are its own", () => {
    const alliance = ALLIANCE_ORGANISATION.events;
    expect(tagsForEvent(event({ name: "TuesdayPauseday", locationType: "meet" }), TAGS, alliance)).toBeNull();
    expect(tagsForEvent(event({ city: "Bristol" }), TAGS, alliance)).toBeNull();
    // Without a tag for big events, "Big events" is a place, which the event's name names.
    expect(tagsForEvent(event({ name: "Big events", city: "London" }), TAGS, alliance)).toBeNull();
  });

  it("gives only tags the calendar has", () => {
    expect(tagsForEvent(event({ city: "Bristol" }), ["London"], UK)).toBeNull();
  });
});
