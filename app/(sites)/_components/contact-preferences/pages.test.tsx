import { expect, it } from "vitest";
import type { ReactElement } from "react";
import { TREATY_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";
import { newSettingsLink, newTopicLink } from "@/lib/supporters/email-settings.server";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { copySettings, linkSettings, startSettings } from "./pages";

/** Does `work` as AI Treaty Now. */
const atTreaty = <T,>(work: () => Promise<T>) => inOrganisation(TREATY_ORGANISATION, work);

/** The props a page's loader gave its component. */
const propsOf = (element: ReactElement) => element.props as Record<string, unknown>;

describeWithDatabase("the contact preferences page, as each site has it", () => {
  useTestDatabase();

  it("asks for a link in the organisation's own name", async () => {
    expect(propsOf(await atTreaty(startSettings))).toMatchObject({ name: "AI Treaty Now", days: 7 });
  });

  it("opens a link's page as the organisation's, and none for a token it doesn't have", async () => {
    const path = await atTreaty(() => newSettingsLink("dana@example.com"));
    const token = path.split("/").pop()!;
    const page = propsOf(await atTreaty(() => linkSettings(token)));
    expect(page).toMatchObject({ organisation: TREATY_ORGANISATION, unsubscribe: null });
    expect(page.initial).toMatchObject({ address: "dana@example.com" });
    // Another organisation's link isn't this one's.
    await expect(linkSettings(token)).rejects.toThrow();
    await expect(atTreaty(() => copySettings("no-such-copy"))).rejects.toThrow();
  });

  it("opens an email's unsubscribe link's page with its button, as the organisation's", async () => {
    await atTreaty(() =>
      addFormEntry("march-2027-02", {
        name: "Dana Treaty",
        email: "dana@example.com",
        phone: null,
        city: null,
        postcode: null,
        consent: false,
        utmSource: null,
      }),
    );
    const path = (await atTreaty(() => newTopicLink("dana@example.com", "newsletter")))!;
    const page = propsOf(await atTreaty(() => copySettings(path.split("/").pop()!)));
    expect(page).toMatchObject({ organisation: TREATY_ORGANISATION, unsubscribe: ["newsletter"] });
  });
});
