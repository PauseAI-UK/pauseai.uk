import { staffHref } from "@/lib/staff-links";
import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { expect, it } from "vitest";
import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION, type Organisation } from "@/lib/organisations";
import { senderOf, strayLinks } from "./emailed-links";

/** The build's addresses, as the storyboard's server has them. */
const addressOf = (organisation: Organisation) =>
  organisation === ALLIANCE_ORGANISATION ? "http://127.0.0.2:4278" : "http://localhost:4278";

const email = (From: string, TextBody: string, HtmlBody?: string) => ({ From, TextBody, HtmlBody });

it("knows the organisation an email is from by its From address's domain, or one under it", () => {
  expect(senderOf({ From: `March to Freeze AI <hello@${ALLIANCE_HOST}>` })).toBe(ALLIANCE_ORGANISATION);
  expect(senderOf({ From: '"PauseAI UK" <noreply@pauseai.uk>' })).toBe(PAUSEAI_UK_ORGANISATION);
  expect(senderOf({ From: "jane.smith@Letters.PauseAI.uk" })).toBe(PAUSEAI_UK_ORGANISATION);
  // Nobody's: another domain, one that only ends the same, and no address at all.
  expect(senderOf({ From: "Jane Smith <jane@example.com>" })).toBeUndefined();
  expect(senderOf({ From: "jane@notpauseai.uk" })).toBeUndefined();
  expect(senderOf({ From: "Jane Smith" })).toBeUndefined();
});

it("finds an email's links to another organisation's address on the build, in its words and its HTML", () => {
  const alliance = `March to Freeze AI <hello@${ALLIANCE_HOST}>`;
  // As every email from a Server Action at March to Freeze AI once was: its links at PauseAI UK's address.
  expect(
    strayLinks(
      email(
        alliance,
        "Unsubscribe: http://localhost:4278/contact-preferences",
        `<a href="http://localhost:4278/contact-preferences">Unsubscribe</a> <a href="http://localhost:4278${staffHref.me}">Settings</a>`,
      ),
      addressOf,
    ),
  ).toEqual(["http://localhost:4278/contact-preferences", `http://localhost:4278${staffHref.me}`]);
  expect(strayLinks(email("PauseAI UK <hello@pauseai.uk>", "See http://127.0.0.2:4278/"), addressOf)).toEqual([
    "http://127.0.0.2:4278/",
  ]);
});

it("leaves alone a link to its own organisation's address, to anywhere else, and an email from no organisation", () => {
  const words = [
    "http://127.0.0.2:4278/contact-preferences/t",
    "https://luma.com/evt-1",
    "https://pauseai.uk/donate",
    // The same host on another port isn't the build's, nor is what only looks like a link.
    "http://localhost:9999/staff",
    "http://[broken",
  ].join(" ");
  expect(strayLinks(email(`March to Freeze AI <noreply@${ALLIANCE_HOST}>`, words), addressOf)).toEqual([]);
  expect(strayLinks(email("Jane Smith <jane@example.com>", "http://localhost:4278/"), addressOf)).toEqual([]);
});
