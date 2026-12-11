"use client";

// A conference's review of places and beds, Approve and Decline logged (PlaceReview.gallery.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import type { PlaceReview as Review } from "@/lib/conferences/waiting";
import PlaceReview from "./PlaceReview";

/** The review at `review`, its buttons logged, at a conference with a nights form unless `nightsForm` says not. */
export function PlaceReviewExample({ review, nightsForm = true }: { review: Review; nightsForm?: boolean }) {
  return (
    <Logged>
      {(log) => (
        <PlaceReview
          organisation={DEFAULT_ORGANISATION}
          conference={{ id: 1, slug: "pausecon-2027" }}
          review={review}
          nightsForm={nightsForm}
          decide={{
            place: (form) => (log("decide place")(form), Promise.resolve({ ok: true })),
            bed: (form) => (log("decide bed")(form), Promise.resolve({ ok: true })),
          }}
        />
      )}
    </Logged>
  );
}
