import { render } from "vitest-browser-react";
import { expect, it } from "vitest";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { OrganisationProvider, useOrganisation } from "./Organisation";

function Name() {
  return <p>{useOrganisation().name}</p>;
}

it("says whose pages these are: the organisation given, or PauseAI UK outside one", async () => {
  const outside = await render(<Name />);
  await expect.element(outside.getByText("PauseAI UK")).toBeVisible();
  const inside = await render(
    <OrganisationProvider organisation={ALLIANCE_ORGANISATION}>
      <Name />
    </OrganisationProvider>,
  );
  await expect.element(inside.getByText("Safe AI Alliance US")).toBeVisible();
});
