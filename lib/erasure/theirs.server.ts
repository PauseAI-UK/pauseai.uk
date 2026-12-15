import "server-only";
import { query, type Queryable } from "@/lib/server/db.server";

// What is one supporter's: the one answer every step of erasing them reads
// (erase.server.ts), so no step has its own idea of whose a row is. It's
// read once, before anything goes, as their links go with the records they
// name.

/** Everything erasure finds a supporter's rows by. */
export type Theirs = {
  /**
   * Their email addresses, in lower case: the one each record of theirs
   * holds now, and the one each was linked by, which differ once a Luma
   * user changes theirs.
   */
  emails: string[];
  /**
   * Their phone numbers, in international format: each one a record of
   * theirs holds, and each one a record was linked by. Most people are
   * linked by their email, so their numbers are only on their records.
   */
  numbers: string[];
  /** The names and the postcodes their records give, each as given. */
  names: string[];
  postcodes: string[];
  /** Their records in each source, by ID: form entries, Luma users and CiviCRM contacts. */
  entries: number[];
  lumaUsers: string[];
  members: number[];
};

/** A column's values as a list of those that aren't blank, each once. */
const listed = (value: string) =>
  `coalesce(array_agg(DISTINCT ${value}) FILTER (WHERE btrim(${value}::text) <> ''), '{}')`;

/**
 * What is supporter `id`'s, in an erasure's transaction: from their links,
 * and from what their records hold, by the views the supporter's page reads
 * (supporter_identity and supporter_contact), so a new source's details are
 * theirs here once it's in those. A member's record that CiviCRM no longer
 * lists gives its email and nothing else, as on their page.
 */
export async function theirs(db: Queryable, id: number): Promise<Theirs> {
  const [links] = await query<
    Pick<Theirs, "entries" | "lumaUsers" | "members"> & { emails: string[]; numbers: string[] }
  >(
    `SELECT ${listed("form_entry_id::int")} AS entries, ${listed("luma_user_id")} AS "lumaUsers",
       ${listed("civicrm_contact_id::int")} AS members,
       ${listed("CASE matched_by WHEN 'email' THEN matched_value END")} AS emails,
       ${listed("CASE matched_by WHEN 'phone' THEN matched_value END")} AS numbers
     FROM supporter_links WHERE supporter_id = $1`,
    [id],
    db,
  );
  const [identity] = await query<{ emails: string[]; names: string[] }>(
    `SELECT ${listed("lower(btrim(email))")} AS emails, ${listed("btrim(name)")} AS names
     FROM supporter_identity WHERE supporter_id = $1`,
    [id],
    db,
  );
  const [contact] = await query<{ numbers: string[]; postcodes: string[] }>(
    `SELECT ${listed("phone")} AS numbers, ${listed("btrim(postcode)")} AS postcodes
     FROM supporter_contact WHERE supporter_id = $1`,
    [id],
    db,
  );
  return {
    emails: [...new Set([...identity.emails, ...links.emails])],
    numbers: [...new Set([...contact.numbers, ...links.numbers])],
    names: identity.names,
    postcodes: contact.postcodes,
    entries: links.entries,
    lumaUsers: links.lumaUsers,
    members: links.members,
  };
}
