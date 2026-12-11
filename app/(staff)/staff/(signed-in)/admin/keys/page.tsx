import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { servicesOf } from "@/lib/organisation-keys";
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
 * The organisation's keys to outside services, for admins: one card for
 * each service its jobs need, saying where its key comes from, asking the
 * service whether it works, and taking a new one.
 */
export default async function KeysPage() {
  const { organisation } = await requireStaff("admin/keys");
  const views = await Promise.all(
    servicesOf(organisation).map(async (service): Promise<KeyView> => {
      const source = await keySource(service);
      return { service, source, ...(source.from !== "none" && { check: await checkKey(service) }) };
    }),
  );
  return (
    <Page kind="board">
      <PageHead intro={keysCopy.intro}>{keysCopy.title}</PageHead>
      <Grid>
        {views.map((view) => (
          <KeyCard key={view.service} view={view} organisation={organisation} paste={pasteKeyNow} />
        ))}
      </Grid>
    </Page>
  );
}
