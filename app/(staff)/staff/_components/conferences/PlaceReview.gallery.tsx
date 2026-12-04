// PlaceReview in the component gallery (app/(tools)/gallery/), in the staff mailings
// and events group (app/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { exampleReview, exampleWaiting } from "./Conference.examples";
import { PlaceReviewExample } from "./PlaceReview.gallery.client";

export const placeReviewGallery: Example[] = [
  {
    name: "PlaceReview",
    file: "app/(staff)/staff/_components/conferences/PlaceReview.tsx",
    variants: [
      {
        label: "Someone who asked by the form for the panel and a bed, with their answers and history, and who's next",
        render: () => (
          <StaffPage as="div">
            <PlaceReviewExample review={exampleReview} />
          </StaffPage>
        ),
      },
      {
        label: "Someone who registered on Luma alone, new to us and no supporter yet, the only one waiting",
        render: () => (
          <StaffPage as="div">
            <PlaceReviewExample review={{ person: exampleWaiting[1], position: 1, total: 1, next: null }} />
          </StaffPage>
        ),
      },
      {
        label: "Nobody waiting",
        render: () => (
          <StaffPage as="div">
            <PlaceReviewExample review={{ person: null, position: 1, total: 0, next: null }} />
          </StaffPage>
        ),
      },
    ],
  },
];
