import "server-only";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import type { FormName, RegisteringStatus } from "./forms";
import { linkSupporters } from "./records.server";
import type { PhoneNumber } from "@/lib/phone";

// Keeping a form entry: one person filling in one of our forms once
// (form_entries; docs/domain-concepts.md, "Form entries"), and its sender
// linked to a supporter in the same transaction.

export type FormEntry = {
  name: string;
  /** None for someone let in from the WhatsApp waiting room who gave none: the entry is then linked by its number. */
  email: string | null;
  phone: PhoneNumber | null;
  /** The first line of their address, on a form that asks for it. */
  addressFirstLine?: string | null;
  city: string | null;
  /** The city they picked from the list of the world's cities, by its GeoNames id (./cities.ts), on a form that asks for one: its name is `city`. */
  geonamesId?: number | null;
  postcode: string | null;
  /** The box to hear from us. */
  consent: boolean;
  utmSource: string | null;
};

/** What adding them to a Luma event came to, for each event a form registers them on. */
export type EntryLuma = { eventId: string; status: RegisteringStatus };

/**
 * Keeps an entry, and what Luma said for each event the form registered them
 * on, and links its supporter. Returns its ID. In a transaction of its own,
 * or in `within`, for a form that keeps more with the entry.
 */
export async function addFormEntry(
  form: FormName,
  entry: FormEntry,
  luma: EntryLuma[] = [],
  within?: Queryable,
): Promise<number> {
  const add = async (db: Queryable) => {
    const [{ id }] = await query<{ id: number }>(
      `INSERT INTO form_entries
         (form, name, email, phone, address_first_line, city, geonames_id, postcode, contact_consent, utm_source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id::int AS id`,
      [
        form,
        entry.name,
        entry.email,
        entry.phone,
        entry.addressFirstLine ?? null,
        entry.city,
        entry.geonamesId ?? null,
        entry.postcode,
        entry.consent,
        entry.utmSource,
      ],
      db,
    );
    if (luma.length > 0) {
      await query(
        `INSERT INTO form_entry_luma (entry_id, event_id, status)
         SELECT $1, unnest($2::text[]), unnest($3::text[])`,
        [id, luma.map((event) => event.eventId), luma.map((event) => event.status)],
        db,
      );
    }
    await linkSupporters(db);
    return id;
  };
  return within ? add(within) : transaction(add);
}
