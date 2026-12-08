import type { NextRequest } from "next/server";
import { allLetterColumns, allLetterWords } from "../../../../_components/letters/AllLetters";
import { lettersCopy } from "../../../../_components/letters/copy";
import { canSeeSupporters, requireStaff } from "@/lib/accounts/auth.server";
import { emailPeople, listAllLetters } from "@/lib/letters/all-letters.server";
import { allLettersSearch } from "@/lib/letters/list-search";
import { staffDownload } from "@/lib/server/staff-download.server";
import { siteUrl } from "@/lib/site-url.server";

/**
 * Every email the correspondence page's filters find, as much as this staff
 * member may see, in its order and columns with each row's page, named for
 * its filters; each download goes in the audit log, as its senders may be
 * supporters.
 */
export async function GET(request: NextRequest) {
  const staff = await requireStaff("politicians/correspondence");
  const supporters = canSeeSupporters(staff);
  return staffDownload(
    request,
    staff.email,
    async (params) => {
      const { filter, page, ...values } = allLettersSearch(params);
      void page;
      const [found, people] = await Promise.all([
        listAllLetters({ ...filter, page: 1 }, supporters, null),
        emailPeople(supporters),
      ]);
      return {
        what: lettersCopy.allLetters.title,
        filters: allLetterWords(values, supporters, people),
        columns: allLetterColumns(siteUrl("/", request).origin),
        rows: found.letters,
      };
    },
    "download letters",
  );
}
