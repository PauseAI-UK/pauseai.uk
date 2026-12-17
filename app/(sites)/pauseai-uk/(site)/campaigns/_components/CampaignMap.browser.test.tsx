import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { HEXED_CONSTITUENCIES } from "@/lib/campaigns/hex-map";
import CampaignMap from "./CampaignMap";
import { exampleMap } from "./CampaignMap.examples";

const words = copy.map;
/** The hexagon of the constituency with this name. */
const hexOf = (constituency: string) =>
  page.elementLocator(document.querySelectorAll("polygon")[HEXED_CONSTITUENCIES.indexOf(constituency)]);
/** Whether the page says `text`, whichever element it's in. */
const says = (text: string) => expect.poll(() => document.body.textContent).toContain(text);
/** The card over the map, if one is open. */
const card = () => document.querySelector<HTMLElement>("[role=status]");

describe("CampaignMap", () => {
  it("draws every constituency under the letters in all and everyone coming to the lobby, with the legend", async () => {
    await render(<CampaignMap map={exampleMap} />);
    await expect.poll(() => document.querySelectorAll("polygon").length).toBe(650);
    expect(document.querySelector("svg")!.getAttribute("aria-label")).toBe(words.label);
    await says(`${exampleMap.letters.toLocaleString("en-GB")} ${words.letters}`);
    await says(`37 ${words.lobbying}`);
    await says(words.legend.many);
  });

  it("shows a constituency's MP, letters and lobbyists on hover, and on a tap until a second tap", async () => {
    await render(<CampaignMap map={exampleMap} />);
    const leeds = exampleMap.seats.find((s) => s.constituency === "Leeds Central and Headingley")!;
    await userEvent.hover(hexOf(leeds.constituency));
    await expect.poll(() => card()?.textContent).toContain(leeds.constituency);
    expect(card()!.textContent).toContain(words.seatLobbying(4));
    // Its hexagon is outlined, and no other.
    expect(document.querySelectorAll("polygon[class*=shown]")).toHaveLength(1);
    expect(card()!.textContent).toContain(words.seatLetters(leeds.letters));
    // Leaving the map closes it.
    await userEvent.hover(page.getByRole("list"));
    await expect.poll(card).toBeNull();
    // A tap opens one in the south above its hexagon, and one in the north below; a second tap closes it.
    await hexOf("Ipswich").click();
    await expect.poll(() => card()?.textContent).toContain(words.noMp);
    expect(card()!.textContent).toContain(words.seatLobbying(0));
    expect(card()!.style.bottom).not.toBe("");
    // It stays open when the pointer leaves, as a finger does on a phone.
    await userEvent.hover(page.getByRole("list"));
    expect(card()?.textContent).toContain("Ipswich");
    await hexOf("Ipswich").click();
    await expect.poll(card).toBeNull();
    await hexOf("Aberdeen North").click();
    await expect.poll(() => card()?.textContent).toContain("Aberdeen North");
    expect(card()!.style.top).not.toBe("");
  });

  it("draws a constituency it has no counts for as having none", async () => {
    await render(<CampaignMap map={{ ...exampleMap, seats: [] }} />);
    await expect.poll(() => document.querySelectorAll("polygon").length).toBe(650);
    expect(document.querySelectorAll("polygon[class*=none]")).toHaveLength(650);
  });

  it("words each count as it is", () => {
    expect(words.seatLetters(0)).toMatch(/No letters/);
    expect(words.seatLetters(1)).toMatch(/1 letter sent/);
    expect(words.seatLetters(1200)).toMatch(/1,200 letters/);
    expect(words.mp("Polly Placeholder", null)).not.toMatch(/,/);
    expect(words.mp("Polly Placeholder", "Labour")).toMatch(/Polly Placeholder, Labour/);
  });
});
