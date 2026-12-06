"use client";

// A conference's review of places and beds, Approve and Decline logged (PlaceReview.gallery.tsx).
import { Logged } from "@/app/(tools)/gallery/_components/wiring";
import type { PlaceReview as Review } from "@/lib/conferences/waiting";
import PlaceReview from "./PlaceReview";

/** The review at `review`, its buttons logged. */
export function PlaceReviewExample({ review }: { review: Review }) {
  return (
    <Logged>
      {(log) => (
        <PlaceReview
          slug="pausecon-2027"
          review={review}
          decide={{
            place: (form) => (log("decide place")(form), Promise.resolve({ ok: true })),
            bed: (form) => (log("decide bed")(form), Promise.resolve({ ok: true })),
          }}
        />
      )}
    </Logged>
  );
}
