import { describe, expect, it } from "vitest";
import { ORGANISATIONS, PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import {
  addsTo,
  anyListOf,
  CONSENTS,
  channelOf,
  consentKey,
  consentsOf,
  contactState,
  contactStates,
  hasWay,
  isAddingList,
  listAnswers,
  listFor,
  listOf,
  LISTS,
  listsBy,
  listsOn,
  listValue,
  stateValue,
  unsubscribeTopics,
  type ContactPermission,
  type Reason,
  type Topic,
  type Way,
} from "./contact-permissions";

const uk = PAUSEAI_UK_ORGANISATION.consent;
const alliance = ALLIANCE_ORGANISATION.consent;

/** An answer for Jane's address, or her number by a way other than email. */
function answer(topic: Topic, way: Way, send: "yes" | "no", reason: Reason): ContactPermission {
  const email = way === "email";
  return {
    topic,
    way,
    channel: email ? "email" : "phone",
    address: email ? "jane@example.com" : "+447700900001",
    send,
    reason,
    at: null,
    source: null,
  };
}

/** Each answer of a list, as "<way>:<topic>:<send>". */
const shown = (answers: ContactPermission[]) => answers.map((a) => `${a.way}:${a.topic}:${a.send}`);

describe("listAnswers and listsOn", () => {
  it("show a list that adds to another only where it says more, and a list of two topics one answer an address", () => {
    const following = answer("events", "email", "yes", "following");
    const signedUp = answer("newsletter", "email", "yes", "gave-email");
    const stopped = answer("events", "text", "no", "unsubscribed");
    const never = answer("events", "email", "no", "not-following");
    // Followed the calendar alone: on Updates + Luma at PauseAI UK, and on its Updates at Safe AI Alliance US.
    expect(shown(listAnswers("updates-luma", [following], uk))).toEqual(["email:events:yes"]);
    expect(listsOn([following], uk)).toEqual([{ list: "updates-luma", ways: ["email"] }]);
    expect(listsOn([following], alliance)).toEqual([{ list: "updates-events", ways: ["email"] }]);
    // On Updates too: Updates + Luma says no more, but the one list of two topics has the yes once.
    expect(listAnswers("updates-luma", [signedUp, following], uk)).toEqual([]);
    expect(listAnswers("updates-events", [signedUp, following], alliance)).toEqual([signedUp]);
    // A no that stopped events where Updates has no answer shows, but not that they never followed.
    expect(shown(listAnswers("updates-luma", [stopped, never], uk))).toEqual(["text:events:no"]);
    expect(listAnswers("updates-events", [never], alliance)).toEqual([]);
    // Safe AI Alliance US texts the newsletter to those who ticked its box, but events by text aren't its, as a number
    // given to Luma is no yes to texts in the US.
    const ticked = answer("newsletter", "text", "yes", "asked");
    expect(listAnswers("updates-events", [stopped, ticked], alliance)).toEqual([ticked]);
    expect(listAnswers("updates-events", [answer("events", "text", "yes", "following")], alliance)).toEqual([]);
  });
});

describe("consents", () => {
  it("are each topic by its ways, a topic at a time, each with its key: calls only for volunteering", () => {
    expect(CONSENTS.map(consentKey)).toEqual([
      "email:newsletter",
      "text:newsletter",
      "email:events",
      "text:events",
      "email:volunteering",
      "text:volunteering",
      "call:volunteering",
    ]);
  });

  it("reach someone by email at an address, and by text or call at a number", () => {
    expect([channelOf("email"), channelOf("text"), channelOf("call")]).toEqual(["email", "phone", "phone"]);
  });
});

describe("contactState", () => {
  it("reads a consent, with a yes or a reason, and nothing else", () => {
    expect(contactState("email:events")).toEqual({ way: "email", topic: "events" });
    expect(contactState("text:newsletter:yes")).toEqual({ way: "text", topic: "newsletter", send: "yes" });
    expect(contactState("call:volunteering:do-not-phone")).toEqual({
      way: "call",
      topic: "volunteering",
      reason: "do-not-phone",
    });
    expect(contactState("phone:events")).toBeUndefined();
    expect(contactState("email:luma-calendar")).toBeUndefined();
    expect(contactState("email:events:unsure")).toBeUndefined();
    expect(contactState("email:events:no")).toBeUndefined();
    expect(contactState("email:events:yes:no")).toBeUndefined();
    expect(contactState("email")).toBeUndefined();
    expect(contactState("")).toBeUndefined();
  });

  it("writes a state as its form value", () => {
    for (const value of ["text:events", "email:newsletter:yes", "call:volunteering:volunteered"]) {
      expect(stateValue(contactState(value)!)).toBe(value);
    }
  });
});

describe("lists", () => {
  it("go each by the ways the organisation uses for their topics, by call only Volunteering", () => {
    expect(listsBy("email", uk)).toEqual(["updates", "updates-luma", "volunteering"]);
    expect(listsBy("text", uk)).toEqual(["updates", "updates-luma", "volunteering"]);
    expect(listsBy("call", uk)).toEqual(["volunteering"]);
    expect(listsBy("email", alliance)).toEqual(["updates-events"]);
    expect(listsBy("text", alliance)).toEqual(["updates-events"]);
    expect(listsBy("call", alliance)).toEqual([]);
  });

  it("are each organisation's own, each a list it adds to among them, and its ways the topics' own", () => {
    for (const { consent } of ORGANISATIONS) {
      for (const list of consent.lists) {
        expect(LISTS).toContain(list);
        const base = addsTo(list);
        expect(isAddingList(list)).toBe(base !== null);
        if (base) expect(consent.lists).toContain(base);
      }
      for (const { topic, way } of consentsOf(consent)) expect(hasWay(topic, way)).toBe(true);
    }
    expect(consentsOf(alliance).map(consentKey)).toEqual(["email:newsletter", "text:newsletter", "email:events"]);
  });

  it("are each one form value, a yes to each of its topics, which reads back as their states", () => {
    expect(listValue("updates-luma", "email")).toBe("email:newsletter:yes email:events:yes");
    expect(listValue("volunteering", "call")).toBe("call:volunteering:yes");
    expect(contactStates([listValue("updates-luma", "text"), "!", "call:volunteering:yes"])).toEqual([
      { way: "text", topic: "newsletter", send: "yes" },
      { way: "text", topic: "events", send: "yes" },
      { way: "call", topic: "volunteering", send: "yes" },
    ]);
  });

  it("are found from their topics in any order, and a mix from before the lists as the one covering most", () => {
    expect(listOf(["events", "newsletter"], uk)).toBe("updates-luma");
    expect(listOf(["events", "newsletter"], alliance)).toBe("updates-events");
    expect(anyListOf(["events", "newsletter"])).toBe("updates-luma");
    expect(listOf(["newsletter", "volunteering"], uk)).toBeUndefined();
    expect(anyListOf(["newsletter", "volunteering"])).toBeUndefined();
    expect(listFor(["newsletter", "events", "volunteering"], uk)).toBe("updates-luma");
    expect(listFor(["newsletter", "volunteering"], uk)).toBe("updates");
    expect(listFor(["volunteering"], uk)).toBe("volunteering");
    expect(listFor(["newsletter"], uk)).toBe("updates");
    expect(listFor(["newsletter"], alliance)).toBe("updates-events");
    expect(listFor([], uk)).toBe("updates");
  });

  it("say what an email's unsubscribe link stops: Updates for either Updates list or an event message, else its own", () => {
    expect(unsubscribeTopics(["newsletter", "events"])).toEqual(["newsletter"]);
    expect(unsubscribeTopics(["events"])).toEqual(["newsletter"]);
    expect(unsubscribeTopics(["volunteering"])).toEqual(["volunteering"]);
    // An event message goes under no topic.
    expect(unsubscribeTopics([])).toEqual(["newsletter"]);
  });
});
