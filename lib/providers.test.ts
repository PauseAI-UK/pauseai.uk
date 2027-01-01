import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION } from "./organisations";
import { describe, expect, it } from "vitest";
import {
  bounceProvider,
  byChannel,
  channelOf,
  firstProvider,
  isChat,
  isProviderOn,
  onChannel,
  PROVIDER_NAMES,
  PROVIDERS,
  providersOn,
  providersWhere,
  sqlList,
  stopLineOf,
  TEXT_PROVIDERS,
  writerOffers,
} from "./providers";

describe("the providers", () => {
  it("send email by Postmark or Gmail, and texts by WhatsApp, a new one by Postmark or the organisation's text provider", () => {
    expect(PROVIDER_NAMES).toEqual(["postmark", "gmail", "whatsapp"]);
    expect(providersOn("email")).toEqual(["postmark", "gmail"]);
    expect(providersOn("text")).toEqual(["whatsapp"]);
    expect(PROVIDER_NAMES.map(channelOf)).toEqual(["email", "email", "text"]);
    expect(firstProvider(PAUSEAI_UK_ORGANISATION, "email")).toBe("postmark");
    expect(firstProvider(PAUSEAI_UK_ORGANISATION, "text")).toBe("whatsapp");
    expect(firstProvider(ALLIANCE_ORGANISATION, "text")).toBeNull();
  });

  it("open a chat with a number by WhatsApp", () => {
    expect(TEXT_PROVIDERS.whatsapp.chatLink("+447700900123")).toBe("https://wa.me/447700900123");
  });

  it("give a text's writer and its stop line by its text provider, and an email's provider neither", () => {
    expect(writerOffers("whatsapp")).toBe(TEXT_PROVIDERS.whatsapp.writer);
    expect(() => writerOffers("postmark")).toThrow("postmark sends no texts");
    expect(stopLineOf("whatsapp")).toBe(TEXT_PROVIDERS.whatsapp.stopLine);
    expect(stopLineOf("gmail")).toBeNull();
  });

  it("let a broadcast's writer choose only one of its own channel's", () => {
    expect(isProviderOn("email", "gmail")).toBe(true);
    expect(isProviderOn("email", "whatsapp")).toBe(false);
    expect(isProviderOn("text", "whatsapp")).toBe(true);
    expect(isProviderOn("email", "pigeon")).toBe(false);
    expect(isProviderOn("email", null)).toBe(false);
  });

  it("are found by what they are, for a query", () => {
    expect(providersWhere((provider) => provider.softBounceResolves)).toEqual(["postmark"]);
    expect(providersWhere((provider) => provider.receipts.read)).toEqual(["whatsapp"]);
    expect(sqlList(["postmark", "gmail"])).toBe("'postmark', 'gmail'");
    expect(onChannel("m", "text")).toBe("m.channel = 'text'");
  });

  it("say whose a bounce is by how it came: read from a mailbox, Gmail's; by a webhook, Postmark's", () => {
    expect(bounceProvider(true)).toBe("gmail");
    expect(bounceProvider(false)).toBe("postmark");
    expect([PROVIDERS.gmail.bouncesBy, PROVIDERS.postmark.bouncesBy]).toEqual(["mailbox", "webhook"]);
  });

  it("read a text as a chat and an email as mail, and pick what differs by channel", () => {
    expect([isChat("email"), isChat("text")]).toEqual([false, true]);
    expect(byChannel("text", { email: "emailed", text: "texted" })).toBe("texted");
  });

  it("each have their words: a name, why one stopped, why one can't go now, and how a test goes", () => {
    for (const provider of PROVIDER_NAMES) {
      const { words } = PROVIDERS[provider];
      expect(words.name).toBeTruthy();
      expect(words.stopped).toBeTruthy();
      expect(words.unready("hello@pauseai.uk")).toBeTruthy();
      expect(words.testVia("hello@pauseai.uk")).toContain("hello@pauseai.uk");
    }
    // Only one with a daily limit is ever at it.
    expect(PROVIDER_NAMES.filter((provider) => PROVIDERS[provider].words.atDailyLimit)).toEqual(["gmail", "whatsapp"]);
  });
});
