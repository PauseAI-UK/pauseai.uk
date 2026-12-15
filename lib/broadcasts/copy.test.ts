import { describe, expect, it } from "vitest";
import { mailingsCopy } from "@/lib/mailings/copy";
import { broadcastsCopy } from "./copy";

it("names what holds a broadcast back, and what it said", () => {
  const { detail } = broadcastsCopy.notifications.broadcastHeldBack;
  expect(detail("Rain", "WhatsApp", "10:18", "Rate limit hit")).toContain("WhatsApp keeps saying");
  expect(detail("Rain", "Postmark", "10:18", "Quota")).toContain("Postmark keeps saying");
});

it("ends WhatsApp's reason for refusing a template with one full stop, whether its own has one or not", () => {
  for (const reason of ["Message too long.", "Message too long"]) {
    expect(broadcastsCopy.broadcastPages.submitFailed(reason)).toContain("saying “Message too long.” Change it");
  }
});

it("says who sends the broadcasts, by the organisation's name as its staff pages say it", () => {
  expect(broadcastsCopy.broadcastPages.intro("PauseAI")).toBe("Bulk emails and texts PauseAI sends to supporters");
});

it("says why a broadcast waits", () => {
  const waiting = broadcastsCopy.notifications.broadcastWaiting;
  expect(waiting.extra("civicrm", "Down", "3 Nov").join("\n")).toContain("CiviCRM said: Down");
  expect(waiting.extra("civicrm", null, "3 Nov").join("\n")).toContain("CiviCRM said: nothing");
  expect(waiting.extra("pull", null, "3 Nov").join("\n")).toContain("our import from CiviCRM hasn't worked");
  const pages = broadcastsCopy.broadcastPages;
  expect(pages.waiting("civicrm", "5 Nov", "Down")).toContain("It last said: Down.");
  // What CiviCRM said ends a sentence of ours, so its own full stop isn't doubled.
  expect(pages.waiting("civicrm", "5 Nov", "Down.")).toContain("It last said: Down. This will send");
  expect(pages.waiting("civicrm", "5 Nov", null)).toContain("It last said: nothing.");
  expect(pages.waiting("pull", "5 Nov", null)).toContain("Waiting for an import");
});

describe("the words of messages to supporters", () => {
  const copy = broadcastsCopy.broadcastPages;

  it("count one and many, by channel", () => {
    for (const n of [1, 2]) {
      for (const channel of ["email", "text"] as const) {
        const said = [
          mailingsCopy.mailingPages.sendFacts.count(n, channel),
          copy.schedule(n, channel),
          copy.scheduledLine(n, channel, "PauseAI UK"),
        ];
        for (const words of said) expect(words).toEqual(expect.any(String));
      }
      const others = [
        copy.willGet(n, "text"),
        copy.broadcastButton(n),
        copy.choosingCount(n),
        copy.recipientsCount(n),
        copy.templateFacts.used("1 Oct 2026", n),
      ];
      for (const words of others) expect(words).toContain(String(n));
    }
    expect(copy.schedule(1, "email")).not.toEqual(copy.schedule(2, "email"));
    expect(copy.willGet(1, "email")).toBe("1 supporter will be emailed.");
    expect(copy.willGet(2, "text")).toBe("2 supporters will be texted.");
    // An event message's: how many going, by its channel, and how many only it reaches, if any.
    expect(copy.willGetGoing(212, 9, "email", 2)).toBe(
      "212 people going to the events will be emailed. 9 of them aren't on any of our email lists, so keep this about the events.",
    );
    expect(copy.willGetGoing(4, 1, "text", 1)).toBe(
      "4 people going to the event will be texted. 1 of them isn't on any of our text lists, so keep this about the event.",
    );
    expect(copy.willGetGoing(1, 0, "text", 1)).toBe("1 person going to the event will be texted.");
    // A rolling one's: how many as it starts, and that others get it later.
    expect(copy.willGet(73, "email", true)).toBe("73 supporters will be emailed immediately, and others later.");
    expect(copy.willGetGoing(73, 0, "email", 1, true)).toBe(
      "73 people going to the event will be emailed immediately, and others later.",
    );
    expect(copy.emailGoing(212)).toContain("212");
  });

  it("count a template's variants, one and many, as they go for approval", () => {
    const { textVersions } = copy;
    expect(textVersions.templates(1)).toContain("1 variant");
    expect(textVersions.templates(1)).not.toContain("variants");
    expect(textVersions.templates(2)).toContain("2 variants");
    expect(textVersions.submit(1)).not.toContain("1");
    expect(textVersions.submit(2)).toContain("2 variants");
  });
});

it("says how a rolling one goes, by what it counts from and its days", () => {
  const words = broadcastsCopy.broadcastPages.rolling;
  expect(words.after("event-signup", ["Lobby", "Talks"])).toContain("Lobby or Talks");
  expect(words.after("event-signup", [])).toContain("its events");
  expect(words.after("first-seen", [])).toContain("first see");
  expect(words.thenWho("event-signup", 0)).toContain("as soon as they sign up");
  expect(words.thenWho("first-seen", 1)).toContain("a day after we first see them");
  expect(words.thenWho("first-seen", 10)).toContain("10 days after");
  expect(words.untilDay("Wed 24 Feb 2027")).toContain("Wed 24 Feb 2027");
  expect(words.soFar(3)).toContain("3");
  expect(words.ended(1)).toContain("1 person");
  expect(words.draft(2)).toContain("2 people");
  // With no day it gives up, as for a rolling one with no last day, no "give up on".
  expect(broadcastsCopy.broadcastPages.heldLeft(1, "10:18", null)).not.toContain("give up");
  expect(broadcastsCopy.broadcastPages.heldLeft(2, "10:18", "Fri 11 Dec")).toContain("give up on Fri 11 Dec");
});
