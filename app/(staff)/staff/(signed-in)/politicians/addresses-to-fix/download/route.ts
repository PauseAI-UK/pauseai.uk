import type { NextRequest } from "next/server";
import { emailBlockFilters } from "../../../../_components/email/EmailBlockFilters";
import { blockColumns } from "../../../../_components/oversight/BlocksTable";
import { filterWords } from "@/lib/staff-list-filters";
import { listBlocks } from "@/lib/oversight/blocks.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { staffDownload } from "@/lib/server/staff-download.server";
import { emailsSearch } from "@/lib/email/list-search";
import { politiciansCopy } from "../../../../_components/politicians/copy";

/** Every politician's blocked address the page's filters find, every page, in its columns, named for its filters. */
export async function GET(request: NextRequest) {
  const { email, organisation } = await requireStaff("politicians/addresses-to-fix");
  return staffDownload(request, email, async (params) => {
    const { search, filter } = emailsSearch(params);
    return {
      what: politiciansCopy.addressesToFix.title,
      filters: filterWords(emailBlockFilters(false), search, "q"),
      columns: blockColumns(organisation),
      rows: (await listBlocks("politicians", filter, "all")).blocks,
    };
  });
}
