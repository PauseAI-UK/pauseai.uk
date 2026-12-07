import type { Metadata } from "next";
import { emailPeople, listAllLetters } from "@/lib/letters/all-letters.server";
import { oneOffInbox } from "@/lib/letters/one-off-emails.server";
import { canSeeSupporters, requireStaff } from "@/lib/accounts/auth.server";
import { stripsOnPage } from "@/lib/email/notify.server";
import { lettersNotUnderstood } from "@/lib/jobs/inbox-notifications.server";
import { unmatchedMail } from "@/lib/letters/unmatched-notifications.server";
import { allLettersSearch, type AllLettersSearch } from "@/lib/letters/list-search";
import { type ParamValue } from "@/lib/list-params";
import AllLetters from "../../../_components/letters/AllLetters";
import PageStrips from "../../../_components/oversight/PageStrips";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { lettersCopy } from "../../../_components/letters/copy";

export const metadata: Metadata = { title: lettersCopy.allLetters.title };

/** Every email with a politician, a row for each letter and one-off thread, newest first, under what waits on the letters inbox for someone; what staff without `supporters` may see. */
export default async function AllEmailsPage({
  searchParams,
}: {
  searchParams: Promise<Partial<Record<keyof AllLettersSearch, ParamValue>>>;
}) {
  const supporters = canSeeSupporters(await requireStaff("politicians/correspondence"));
  const { filter, ...search } = allLettersSearch(await searchParams);
  const [found, people] = await Promise.all([listAllLetters(filter, supporters), emailPeople(supporters)]);
  return (
    <Page
      kind="list"
      head={<PageHead intro={lettersCopy.allLetters.subtitle}>{lettersCopy.allLetters.title}</PageHead>}
      strips={<PageStrips shown={stripsOnPage("politicians/correspondence", [lettersNotUnderstood, unmatchedMail])} />}
    >
      <AllLetters found={found} people={people} search={search} supporters={supporters} inbox={oneOffInbox()} />
    </Page>
  );
}
