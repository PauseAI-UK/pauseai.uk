import "server-only";
import { permanentRedirect } from "next/navigation";
import { found } from "@/lib/found";
import { rowId } from "@/lib/list-params";
import { query } from "@/lib/server/db.server";

/**
 * The ID of the conference a staff page's address names. An address with
 * the conference's slug where the ID goes, as links in emails to staff
 * have, redirects to the same page by its ID (`at`); one that names no
 * conference is a 404.
 */
export async function staffConferenceId(param: string, at: (id: number) => string): Promise<number> {
  const id = rowId(param);
  if (id !== undefined) return id;
  const [row] = await query<{ id: number }>("SELECT id::int FROM conferences WHERE slug = $1", [param]);
  permanentRedirect(at(found(row).id));
}
