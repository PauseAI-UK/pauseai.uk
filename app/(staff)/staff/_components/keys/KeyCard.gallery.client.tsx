"use client";

// The Keys page's cards and their buttons, each save logged (KeyCard.gallery.tsx, PasteKey.gallery.tsx).
import { Logged } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import type { KeyCardData } from "@/lib/keys/checks.server";
import { PAUSEAI_UK_ORGANISATION, type Organisation } from "@/lib/organisations";
import Grid from "../ui/Grid";
import KeyCard from "./KeyCard";
import PasteKey from "./PasteKey";

/** A service's card, as `card` says, at `organisation`, PauseAI UK unless another is given. */
export function KeyCardExample({
  card,
  organisation = PAUSEAI_UK_ORGANISATION,
}: {
  card: KeyCardData;
  organisation?: Organisation;
}) {
  return (
    <Logged>
      {(log) => (
        <Grid>
          <KeyCard
            card={card}
            organisation={organisation}
            paste={(form) => (log("paste")(form), Promise.resolve({ ok: true }))}
            setUp={(form) => (log("set up")(form), Promise.resolve({ ok: true }))}
          />
        </Grid>
      )}
    </Logged>
  );
}

/** A key's button, for one there's none of yet or one to replace. */
export function PasteKeyExample({ replacing }: { replacing: boolean }) {
  return (
    <Logged>
      {(log) => (
        <PasteKey
          service="luma"
          replacing={replacing}
          paste={(form) => (log("paste")(form), Promise.resolve({ ok: true }))}
        />
      )}
    </Logged>
  );
}
