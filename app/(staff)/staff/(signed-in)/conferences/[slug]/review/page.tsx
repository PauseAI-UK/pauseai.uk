import type { Metadata } from "next";
import { canSeeSupporters, requireStaff } from "@/lib/accounts/auth.server";
import { hasNightsForm } from "@/lib/conferences/nights-forms";
import { conferencePage } from "@/lib/conferences/records.server";
import { reviewToShow } from "@/lib/conferences/waiting.server";
import { found } from "@/lib/found";
import { firstOf, type ParamValue } from "@/lib/list-params";
import { decideBedNow, decidePlaceNow } from "../../../../_components/conferences/actions";
import { conferencesCopy } from "../../../../_components/conferences/copy";
import PlaceReview from "../../../../_components/conferences/PlaceReview";
import Page from "../../../../_components/ui/Page";

const copy = conferencesCopy.review;

type Params = { params: Promise<{ slug: string }>; searchParams: Promise<{ who?: ParamValue }> };

export async function generateMetadata({ params }: Pick<Params, "params">): Promise<Metadata> {
  await requireStaff();
  return { title: `${copy.title}: ${found(await conferencePage((await params).slug)).name}` };
}

/**
 * A conference's review of places and beds, for staff who see supporters,
 * or for others, that it's kept from them: one person at a time, the one
 * the URL's `who` names or whoever asked first, to approve or decline each
 * place and bed they wait for.
 */
export default async function ReviewPage({ params, searchParams }: Params) {
  const staff = await requireStaff();
  const conference = found(await conferencePage((await params).slug));
  const review = await reviewToShow(conference.id, canSeeSupporters(staff), firstOf((await searchParams).who));
  return (
    <Page
      kind="record"
      under="conferences"
      via={[{ href: `/staff/conferences/${conference.slug}`, label: conference.name }]}
      here={copy.title}
    >
      <PlaceReview
        slug={conference.slug}
        review={review}
        decide={{ place: decidePlaceNow, bed: decideBedNow }}
        nightsForm={hasNightsForm(conference.slug)}
      />
    </Page>
  );
}
