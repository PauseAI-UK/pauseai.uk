"use client";

// The Keys page's cards and their paste buttons, each save logged (KeyCard.gallery.tsx, PasteKey.gallery.tsx).
import { Logged } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import type { KeyView } from "@/lib/keys/checks.server";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import Grid from "../ui/Grid";
import KeyCard from "./KeyCard";
import PasteKey from "./PasteKey";

/** Luma's card, with its keys as `views` say. */
export function KeyCardExample({ views }: { views: KeyView[] }) {
  return (
    <Logged>
      {(log) => (
        <Grid>
          <KeyCard
            outside="luma"
            views={views}
            organisation={PAUSEAI_UK_ORGANISATION}
            paste={(form) => (log("paste")(form), Promise.resolve({ ok: true }))}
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
