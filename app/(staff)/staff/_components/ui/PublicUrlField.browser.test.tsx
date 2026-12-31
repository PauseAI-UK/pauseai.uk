import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { OrganisationProvider } from "@/components/layout/Organisation";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { PublicUrlFieldExample } from "./PublicUrlField.gallery.client";

it("fixes the organisation's address and the path before the slug's box", async () => {
  const { rerender } = await render(<PublicUrlFieldExample />);
  await expect.element(page.getByText("pauseai.uk/campaigns/")).toBeVisible();
  await rerender(
    <OrganisationProvider organisation={ALLIANCE_ORGANISATION}>
      <PublicUrlFieldExample />
    </OrganisationProvider>,
  );
  await expect.element(page.getByText(`${ALLIANCE_HOST}/campaigns/`)).toBeVisible();
});
