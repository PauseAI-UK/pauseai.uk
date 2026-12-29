import type { NextRequest } from "next/server";
import { allLetterColumns, allLetterWords } from "../../../../_components/letters/AllLetters";
import { lettersCopy } from "../../../../_components/letters/copy";
import { requireStaff } from "@/lib/accounts/auth.server";
import { emailPeople, listAllLetters } from "@/lib/letters/all-letters.server";
import { allLettersSearch } from "@/lib/letters/list-search";
import { staffDownload } from "@/lib/server/staff-download.server";
import { currentSite } from "@/lib/site-url.server";

/**
 * Every email the correspondence page's filters find, in its order and
 * columns with each row's page, named for its filters; each download goes
 * in the audit log, as a one-off thread's sender may be a supporter.
 */
export async function GET(request: NextRequest) {
  const staff = await requireStaff("politicians/correspondence");
  const here = await currentSite();
  const { organisation } = staff;
  return staffDownload(
    request,
    staff.email,
    async (params) => {
      const { filter, page, ...values } = allLettersSearch(params);
      void page;
      const [found, people] = await Promise.all([listAllLetters({ ...filter, page: 1 }, null), emailPeople()]);
      return {
        what: lettersCopy.allLetters.title,
        filters: allLetterWords(values, people),
        columns: allLetterColumns(here.url("/").origin, organisation),
        rows: found.letters,
      };
    },
    "download letters",
  );
}
