import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { iconsOf } from "./organisation-icons";
import { ALLIANCE_ORGANISATION, ORGANISATIONS } from "./organisations";

/** Every address `icons` names. */
function urlsOf(icons: ReturnType<typeof iconsOf>): string[] {
  const { icon, apple } = icons as { icon: { url: string }[]; apple: { url: string } };
  return [...icon.map((one) => one.url), apple.url];
}

describe("iconsOf", () => {
  it("names an organisation's four icons, in its own pictures", () => {
    expect(urlsOf(iconsOf(ALLIANCE_ORGANISATION))).toEqual([
      "/safeai-us/images/favicon/favicon-96x96.png",
      "/safeai-us/images/favicon/favicon.svg",
      "/safeai-us/images/favicon/favicon.ico",
      "/safeai-us/images/favicon/apple-touch-icon.png",
    ]);
  });

  it("names only files every organisation has, as its staff pages and its favicon.ico ask for them", () => {
    for (const organisation of ORGANISATIONS) {
      for (const url of urlsOf(iconsOf(organisation))) {
        expect(existsSync(join(process.cwd(), "public", url)), `${organisation.name}: public${url}`).toBe(true);
      }
    }
  });
});
