import Tag, { type TagTone } from "@/components/ui/Tag";
import { Muted } from "@/components/ui/Text";
import { nightRanges, type BedState } from "@/lib/conferences/conferences";
import type { SupporterSignup } from "@/lib/conferences/signups";
import { staffDate } from "@/lib/staff-time";
import { Card } from "../ui/Grid";
import { ListTable, type ListColumn } from "../ui/ListFrame";
import StaffLink from "../ui/StaffLink";
import { conferenceHref } from "./ConferencesList";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conference.signups;

/** Each state of a request for a bed, by its colour: waiting is for staff to decide. */
const BED_TONES: Record<BedState, TagTone | undefined> = { waiting: "blue", approved: "green", declined: undefined };

/** Where someone's request for a bed stands, as a tag; nothing for someone who asked for none. */
export function BedTag({ bed }: { bed: BedState | null }) {
  return bed && <Tag tone={BED_TONES[bed]}>{copy.beds[bed]}</Tag>;
}

/** The nights someone chose, or, once their bed is approved, that they haven't sent them yet; nothing before. */
export function SignupNights({ bed, nights }: { bed: BedState | null; nights: string[] | null }) {
  if (nights) return nightRanges(nights);
  return bed === "approved" && <Muted>{copy.nightsNotSent}</Muted>;
}

const COLUMNS: ListColumn<SupporterSignup>[] = [
  {
    key: "conference",
    label: conferencesCopy.supporter.conference,
    words: "name",
    cell: ({ conference }) => <StaffLink href={conferenceHref(conference.slug)}>{conference.name}</StaffLink>,
  },
  { key: "bed", label: copy.bed, short: true, cell: (signup) => <BedTag bed={signup.bed} /> },
  { key: "nights", label: copy.nights, short: true, cell: (signup) => <SignupNights {...signup} /> },
  { key: "at", label: copy.at, short: true, cell: (signup) => staffDate(signup.at) },
];

/**
 * A supporter's sign-ups to conferences, a card of their page, newest
 * first: each conference, leading to its page, with where their bed stands
 * and the nights they chose. Nothing for someone with none, as most have.
 */
export default function SupporterSignups({ signups }: { signups: SupporterSignup[] }) {
  if (signups.length === 0) return null;
  return (
    <Card title={conferencesCopy.supporter.title} id="conference-signups">
      <ListTable columns={COLUMNS} rows={signups} rowKey={({ conference }) => conference.slug} />
    </Card>
  );
}
