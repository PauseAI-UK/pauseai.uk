// SupporterBadges in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff supporters group
// (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-supporters.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import SupporterBadges from "./SupporterBadges";
import { exampleMemberDetails, exampleSupporter } from "./SupportersTable.examples";

export const supporterBadgesGallery: Example[] = [
  {
    name: "SupporterBadges",
    file: "app/(staff)/staff/_components/supporters/SupporterBadges.tsx",
    variants: [
      {
        label: "A calendar contact who registered twice and wrote to their MP",
        render: () => (
          <StaffPage as="div">
            <SupporterBadges supporter={exampleSupporter} />
          </StaffPage>
        ),
      },
      {
        label: "Large, as on their own page",
        render: () => (
          <StaffPage as="div">
            <SupporterBadges supporter={exampleSupporter} large />
          </StaffPage>
        ),
      },
      {
        label: "Someone who asked to be told of a march near them, and has signed up for none",
        render: () => (
          <StaffPage as="div">
            <SupporterBadges
              supporter={{
                ...exampleSupporter,
                lumaContact: false,
                events: 0,
                letters: 0,
                sources: ["march-interest"],
              }}
            />
          </StaffPage>
        ),
      },
      {
        label: "A member",
        render: () => (
          <StaffPage as="div">
            <SupporterBadges supporter={exampleMemberDetails.summary} />
          </StaffPage>
        ),
      },
    ],
  },
];
