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
 * service it needs, saying how it stands, asking it whether its key works
 * and whether it's set up as the site needs, and taking a new one for each
 * of its keys an admin pastes.
 */
export default async function KeysPage() {
  const { organisation, email } = await requireStaff("admin/keys");
  const cards = await keyCards(organisation, email);
  return (
    <Page kind="board">
      <PageHead intro={keysCopy.intro}>{keysCopy.title}</PageHead>
      <Grid>
        {cards.map((card) => (
          <KeyCard key={card.outside} card={card} organisation={organisation} paste={pasteKeyNow} />
        ))}
      </Grid>
    </Page>
  );
}
