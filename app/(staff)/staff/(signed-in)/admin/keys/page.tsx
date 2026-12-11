import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { keyCards } from "@/lib/keys/checks.server";
import { pasteKeyNow } from "../../../_components/keys/actions";
import { keysCopy } from "../../../_components/keys/copy";
import KeyCard from "../../../_components/keys/KeyCard";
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
  const cards = await keyCards(organisation);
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
