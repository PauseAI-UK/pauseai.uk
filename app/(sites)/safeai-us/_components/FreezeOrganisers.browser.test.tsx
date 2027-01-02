import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { ALLIANCE_IMAGES } from "@/lib/site-hosts";
import FreezeOrganisers from "./FreezeOrganisers";

describe("FreezeOrganisers", () => {
  it("shows each organiser under where they do, by their photo and name", async () => {
    await render(<FreezeOrganisers />);
    const band = page.getByRole("region", { name: "Meet the organisers" });
    await expect.element(band).toBeVisible();
    const organisers = band.getByRole("listitem").all();
    expect(
      organisers.map((one) => [
        one.getByRole("heading").element().textContent,
        one.element().querySelector("p")!.textContent,
        one.element().querySelector("img")!.getAttribute("src"),
      ]),
    ).toEqual([
      ["London", "Joseph Miller", `${ALLIANCE_IMAGES}/organisers/joseph-miller-320.webp`],
      ["Oslo", "Jan-Erik Vinje", `${ALLIANCE_IMAGES}/organisers/jan-erik-vinje-320.webp`],
      ["Germany", "Armin Gruber", `${ALLIANCE_IMAGES}/organisers/armin-gruber-320.webp`],
      ["Germany", "Markus Weiss", `${ALLIANCE_IMAGES}/organisers/markus-weiss-320.webp`],
      ["Canberra", "Peter Horniak", `${ALLIANCE_IMAGES}/organisers/peter-horniak-320.webp`],
    ]);
  });
});
