import { staffHref } from "@/lib/staff-links";
import type { ReactNode } from "react";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { ChoosingBroadcast } from "@/lib/broadcasts/supporter-pages.server";
import type { FormResult } from "@/lib/form-result";
import { storedFilter } from "@/lib/stored-filters";
import type { SupportersSearch } from "@/lib/supporters/list-search";
import { SUPPORTERS_LIST } from "@/lib/supporters/supporters-list";
import { valuesOf } from "@/lib/list-params";
import { broadcastTerms, type BroadcastChannel } from "@/lib/broadcasts/broadcasts";
import { supporterFiltersOf } from "../supporters/SupportersTable";
import list from "../politicians/PoliticiansList.module.css";
import { Refusal, ResultForm } from "../ui/ResultForm";
import StaffLink from "../ui/StaffLink";
import Strip from "../ui/Strip";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

const copy = broadcastsCopy.broadcastPages;

/** The filters that choose who, as a form's hidden fields. */
function WhoFields({ search }: { search: SupportersSearch }) {
  return Object.entries(storedFilter(SUPPORTERS_LIST, supporterFiltersOf(search)).params).flatMap(([name, value]) =>
    valuesOf(value).map((one) => <input key={`${name}=${one}`} type="hidden" name={name} value={one} />),
  );
}

/**
 * Broadcast to N supporters, in the list's count row, counting everyone the
 * filters find, with a Consent filter answered yes: it makes a draft to them
 * and opens the writer. Without one, or while choosing for a draft, none.
 * With `going` a channel, as on an event's page, it's there whatever the
 * Consent, and makes an event message by that channel to those going to the
 * filters' events, `total` being how many that reaches.
 * Its action always goes somewhere else (`action`), so it's refused for
 * nothing; if it throws, the button says so under itself.
 */
export function BroadcastSupporters({
  search,
  total,
  action,
  choosing,
  going,
}: {
  search: SupportersSearch;
  total: number;
  action: (form: FormData) => Promise<FormResult<never>>;
  /** The draft the list is choosing for, whose way on is the bar at the foot. */
  choosing?: ChoosingBroadcast;
  going?: BroadcastChannel;
}) {
  if (choosing || !(going || broadcastTerms(search.contact))) return null;
  return (
    <ResultForm action={action} says={{}}>
      <WhoFields search={search} />
      {going && <input type="hidden" name="going" value={going} />}
      <SubmitButton variant="primary" size="small" fit>
        {going ? copy.emailGoing(total) : copy.broadcastButton(total)}
      </SubmitButton>
      <Refusal />
    </ResultForm>
  );
}

/**
 * The page, and while the list is choosing who a draft goes to, over it the
 * dark strip naming the draft, with Cancel, and at the foot the dark bar
 * with how many the filters find and the orange button back to the draft,
 * which keeps them. There are no ticks: the filters say who, and the
 * Consent is the draft's, which the list can't change while it's choosing.
 * For an event message with no event yet (`needsEvents`), the strip says to
 * choose them from the Event filter, which the list has open
 * (SupporterFilters).
 */
export function ChoosingBroadcastFrame({
  choosing,
  needsEvents = false,
  search,
  total,
  keep,
  children,
}: {
  choosing?: ChoosingBroadcast;
  /** Whether the draft is an event message with no event yet (withChoosing). */
  needsEvents?: boolean;
  search: SupportersSearch;
  total: number;
  /** Keeps the form's filter for the draft, and goes back to it (actions.ts). */
  keep: (id: number, form: FormData) => Promise<FormResult<never>>;
  children: ReactNode;
}) {
  if (!choosing) return children;
  const draft = staffHref.broadcast(choosing.id);
  return (
    <div>
      <div className={list.held}>
        <Strip
          tone="dark"
          action={
            <StaffLink className={list.cancel} href={draft}>
              {copy.choosingCancel}
            </StaffLink>
          }
        >
          <span>{choosing.blank ? copy.choosingNew : copy.choosing(choosing.title)}</span>
          <span className={list.how}>{needsEvents ? copy.choosingEvents : copy.choosingHow}</span>
        </Strip>
      </div>
      {children}
      <div className={list.bar} role="region" aria-label={copy.choosingLabel}>
        <div className={list.barStart}>
          <span className={list.count}>{copy.choosingCount(total)}</span>
        </div>
        <ResultForm action={keep.bind(null, choosing.id)} says={{}}>
          <WhoFields search={search} />
          <SubmitButton variant="primary" fit>
            {copy.useThese(total)}
          </SubmitButton>
          <Refusal />
        </ResultForm>
      </div>
    </div>
  );
}
