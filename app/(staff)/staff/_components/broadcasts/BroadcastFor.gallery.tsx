// BroadcastFor in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import { BroadcastContact, BroadcastWho } from "./BroadcastFor";
import { exampleBroadcastData, exampleSupporterChoices } from "./BroadcastWriter.examples";
import StaffPage from "../ui/StaffPage";
import { BroadcastForExample } from "./BroadcastFor.gallery.client";

export const broadcastForGallery: Example[] = [
  {
    name: "BroadcastFor",
    file: "app/(staff)/staff/_components/broadcasts/BroadcastFor.tsx",
    variants: [
      {
        label: "As it stands: here, sent",
        render: () => (
          <StaffPage as="div">
            <BroadcastForExample />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "BroadcastContact",
    file: "app/(staff)/staff/_components/broadcasts/BroadcastFor.tsx",
    variants: [
      {
        label: "What they all said yes to: by email, then by text; then an event message, to those going",
        render: () => (
          <StaffPage as="div">
            <p>
              <BroadcastContact
                terms={{ channel: "email", topics: ["events"] }}
                consent={DEFAULT_ORGANISATION.consent}
              />
            </p>
            <p>
              <BroadcastContact
                terms={{ channel: "text", topics: ["events"] }}
                consent={DEFAULT_ORGANISATION.consent}
              />
            </p>
            <p>
              <BroadcastContact terms={{ channel: "email", topics: [] }} consent={DEFAULT_ORGANISATION.consent} />
            </p>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "BroadcastWho",
    file: "app/(staff)/staff/_components/broadcasts/BroadcastFor.tsx",
    variants: [
      {
        label: "The filters but Consent, as pills",
        render: () => (
          <StaffPage as="div">
            <BroadcastWho
              organisation={DEFAULT_ORGANISATION}
              params={exampleBroadcastData.filter.params}
              choices={exampleSupporterChoices}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
