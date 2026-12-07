import type { NextRequest } from "next/server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { conferencePage } from "@/lib/conferences/records.server";
import { rowId } from "@/lib/list-params";
import { signupsToDownload } from "@/lib/conferences/signups.server";
import { staffDownload } from "@/lib/server/staff-download.server";
import { signupsDownload } from "../../../../_components/conferences/signup-download";

/**
 * Every sign-up to the conference, for staff who see supporters, as a
 * spreadsheet for booking its beds (signupsDownload); each download goes in
 * the audit log. A 404 for a conference that isn't there.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { email } = await requireStaff("supporters");
  const id = rowId((await params).id);
  const conference = id === undefined ? undefined : await conferencePage(id);
  if (!conference) return new Response(null, { status: 404 });
  return staffDownload(
    request,
    email,
    async () => signupsDownload(conference, await signupsToDownload(conference.id)),
    "download conference sign-ups",
  );
}
