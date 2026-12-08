import type { Metadata } from "next";
import { canSeeSupporters, requireStaff } from "@/lib/accounts/auth.server";
import { hasNightsForm } from "@/lib/conferences/nights-forms";
import { conferencePage } from "@/lib/conferences/records.server";
import { reviewToShow } from "@/lib/conferences/waiting.server";
import { found } from "@/lib/found";
import { staffConferenceId } from "@/lib/conferences/staff-address.server";
import { reviewHref } from "@/lib/conferences/waiting";
import { firstOf, type ParamValue } from "@/lib/list-params";
import { decideBedNow, decidePlaceNow } from "../../../../../_components/conferences/actions";
import { conferencesCopy } from "../../../../../_components/conferences/copy";
import PlaceReview from "../../../../../_components/conferences/PlaceReview";
import { conferenceHref } from "../../../../../_components/conferences/ConferencesList";
import Page from "../../../../../_components/ui/Page";

const copy = conferencesCopy.review;

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ who?: ParamValue }> };

export async function generateMetadata({ params }: Pick<Params, "params">): Promise<Metadata> {
  await requireStaff("outreach/conferences");
  return {
    title: `${copy.title}: ${found(await conferencePage(await staffConferenceId((await params).id, reviewHref))).name}`,
  };
}

/**
 * A conference's review of places and beds, for staff who see supporters,
 * or for others, that it's kept from them: one person at a time, the one
 * the URL's `who` names or whoever asked first, to approve or decline each
 * place and bed they wait for.
 */
export default async function ReviewPage({ params, searchParams }: Params) {
  const staff = await requireStaff("outreach/conferences");
  const conference = found(await conferencePage(await staffConferenceId((await params).id, reviewHref)));
  const review = await reviewToShow(conference.id, canSeeSupporters(staff), firstOf((await searchParams).who));
  return (
    <Page
      kind="record"
      under="outreach/conferences"
      via={[{ href: conferenceHref(conference.id), label: conference.name }]}
      here={copy.title}
    >
      <PlaceReview
        conference={conference}
        review={review}
        decide={{ place: decidePlaceNow, bed: decideBedNow }}
        nightsForm={hasNightsForm(conference.slug)}
      />
    </Page>
  );
}
