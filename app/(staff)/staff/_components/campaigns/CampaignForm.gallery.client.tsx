"use client";

// CampaignForm's example, which logs what Save and Delete send (CampaignForm.gallery.tsx).
import type { EditableCampaign } from "@/lib/campaigns/made-campaigns.server";
import CampaignForm from "./CampaignForm";
import { exampleAsks } from "./CampaignLetterWriter.examples";
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";

/** The form for `campaign`, or a new one, its actions logged. */
export function CampaignFormExample({ campaign }: { campaign: EditableCampaign | null }) {
  return (
    <Logged>
      {(log) => (
        <CampaignForm
          campaign={campaign}
          asks={exampleAsks}
          save={async (form) => {
            log("saveCampaign")(Object.fromEntries(form));
            return { ok: true as const };
          }}
          remove={async (form) => {
            log("deleteCampaignNow")(Object.fromEntries(form));
            return { ok: true as const };
          }}
        />
      )}
    </Logged>
  );
}
