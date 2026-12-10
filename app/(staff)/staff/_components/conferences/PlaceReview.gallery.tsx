// PlaceReview in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff mailings
// and events group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { exampleReview, exampleWaiting } from "./Conference.examples";
import { PlaceReviewExample } from "./PlaceReview.gallery.client";

export const placeReviewGallery: Example[] = [
  {
    name: "PlaceReview",
    file: "app/(staff)/staff/_components/conferences/PlaceReview.tsx",
    variants: [
      {
        label:
          "The queue beside someone who asked by the form for the panel and a bed, their band of what they've done with us, and their answers",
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
            <PlaceReviewExample
              review={{
                queue: [exampleWaiting[1]],
                person: exampleWaiting[1],
                position: 1,
                previous: null,
                next: null,
              }}
            />
          </StaffPage>
        ),
      },
      {
        label: "Someone waiting for a bed alone, the last of three",
        render: () => (
          <StaffPage as="div">
            <PlaceReviewExample review={{ ...exampleReview, person: exampleWaiting[2], position: 3 }} />
          </StaffPage>
        ),
      },
      {
        label: "Someone waiting for a bed at a conference with no nights form, whose Approve can't be pressed",
        render: () => (
          <StaffPage as="div">
            <PlaceReviewExample
              nightsForm={false}
              review={{ ...exampleReview, person: exampleWaiting[2], position: 3 }}
            />
          </StaffPage>
        ),
      },
      {
        label: "Nobody waiting",
        render: () => (
          <StaffPage as="div">
            <PlaceReviewExample review={{ queue: [], person: null, position: 1, previous: null, next: null }} />
          </StaffPage>
        ),
      },
    ],
  },
];
