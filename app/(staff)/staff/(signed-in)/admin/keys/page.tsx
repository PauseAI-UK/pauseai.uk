import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { servicesByOutside } from "@/lib/organisation-keys";
import { checkKey } from "@/lib/server/key-checks.server";
import { keySource } from "@/lib/server/organisation-keys.server";
import { pasteKeyNow } from "../../../_components/keys/actions";
import { keysCopy } from "../../../_components/keys/copy";
import KeyCard, { type KeyView } from "../../../_components/keys/KeyCard";
import Grid from "../../../_components/ui/Grid";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";

export const metadata: Metadata = { title: keysCopy.title };

/**
 * The organisation's keys to outside services, for admins: a card for each
 * service its jobs need, saying how it stands, asking it whether its key
 * works, and taking a new one for each of its keys.
 */
export default async function KeysPage() {
  const { organisation } = await requireStaff("admin/keys");
  const cards = await Promise.all(
    servicesByOutside(organisation).map(async ([outside, services]) => ({
      outside,
      views: await Promise.all(
        services.map(async (service): Promise<KeyView> => {
          const source = await keySource(service);
          return { service, source, ...(source.from !== "none" && { check: await checkKey(service) }) };
        }),
      ),
    })),
  );
  return (
    <Page kind="board">
      <PageHead intro={keysCopy.intro}>{keysCopy.title}</PageHead>
      <Grid>
        {cards.map(({ outside, views }) => (
          <KeyCard key={outside} outside={outside} views={views} organisation={organisation} paste={pasteKeyNow} />
        ))}
      </Grid>
    </Page>
  );
}
