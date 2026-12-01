import type { Metadata } from "next";
import { emailPeople, listAllLetters } from "@/lib/letters/all-letters.server";
import { oneOffInbox } from "@/lib/letters/one-off-emails.server";
import { canSeeSupporters, requireStaff } from "@/lib/accounts/auth.server";
import { stripsOf } from "@/lib/email/notify.server";
import { lettersNotUnderstood } from "@/lib/jobs/inbox-notifications.server";
import { unmatchedMail } from "@/lib/letters/unmatched-notifications.server";
import { allLettersSearch, type AllLettersSearch } from "@/lib/letters/list-search";
import { type ParamValue } from "@/lib/list-params";
import AllLetters from "../../_components/letters/AllLetters";
import { dismissNotificationNow } from "../../_components/oversight/actions";
import NotificationStrips from "../../_components/email/NotificationStrips";
import Page from "../../_components/ui/Page";
import { lettersCopy } from "../../_components/letters/copy";

export const metadata: Metadata = { title: lettersCopy.allLetters.title };

/** What waits on the letters inbox for someone, then every email with a politician, a row for each letter and one-off thread, newest first; what staff without `supporters` may see. */
export default async function AllEmailsPage({
  searchParams,
}: {
  searchParams: Promise<Partial<Record<keyof AllLettersSearch, ParamValue>>>;
}) {
  const staff = await requireStaff();
  const supporters = canSeeSupporters(staff);
  const { filter, ...search } = allLettersSearch(await searchParams);
  const [found, people, strips] = await Promise.all([
    listAllLetters(filter, supporters),
    emailPeople(supporters),
    stripsOf([lettersNotUnderstood, unmatchedMail], staff.email),
  ]);
  return (
    <Page kind="list">
      <AllLetters
        found={found}
        people={people}
        search={search}
        supporters={supporters}
        inbox={oneOffInbox()}
        strips={<NotificationStrips strips={strips} dismiss={dismissNotificationNow} />}
      />
    </Page>
  );
}
