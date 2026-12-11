import type { Metadata } from "next";
import { emailPeople, listAllLetters } from "@/lib/letters/all-letters.server";
import { oneOffInbox } from "@/lib/letters/one-off-emails.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { stripsOnPage } from "@/lib/email/notify.server";
import { lettersNotUnderstood } from "@/lib/jobs/inbox-notifications.server";
import { unmatchedMail } from "@/lib/letters/unmatched-notifications.server";
import { allLettersSearch, type AllLettersSearch } from "@/lib/letters/list-search";
import { type ParamValue } from "@/lib/list-params";
import AllLetters from "../../../_components/letters/AllLetters";
import PageStrips from "../../../_components/oversight/PageStrips";
import ReadAgain from "../../../_components/jobs/ReadAgain";
import { readAgainNow } from "../../../_components/jobs/actions";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { lettersCopy } from "../../../_components/letters/copy";

export const metadata: Metadata = { title: lettersCopy.allLetters.title };

/**
 * Every email with a politician, a row for each letter and one-off thread,
 * newest first, under what waits on the letters inbox for someone, with
 * Read again on each email it didn't understand.
 */
export default async function AllEmailsPage({
  searchParams,
}: {
  searchParams: Promise<Partial<Record<keyof AllLettersSearch, ParamValue>>>;
}) {
  const { organisation } = await requireStaff("politicians/correspondence");
  const { filter, ...search } = allLettersSearch(await searchParams);
  const [found, people] = await Promise.all([listAllLetters(filter), emailPeople()]);
  return (
    <Page
      kind="list"
      head={<PageHead intro={lettersCopy.allLetters.subtitle}>{lettersCopy.allLetters.title}</PageHead>}
      strips={
        <PageStrips
          shown={stripsOnPage("politicians/correspondence", [lettersNotUnderstood, unmatchedMail])}
          readAgain={(m) => <ReadAgain message={m.gmailMessageId} action={readAgainNow} />}
        />
      }
    >
      <AllLetters organisation={organisation} found={found} people={people} search={search} inbox={oneOffInbox()} />
    </Page>
  );
}
