import { expect, it } from "vitest";
import { query, transaction } from "@/lib/server/db.server";
import { addRow, addRows, addTestContact, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { linkSupporters } from "@/lib/supporters/records.server";
import { theirs } from "./theirs.server";

/** What is the one supporter's, each list in order. */
async function ofTheOnlySupporter() {
  const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM supporters");
  const found = await transaction((db) => theirs(db, id));
  return Object.fromEntries(Object.entries(found).map(([what, values]) => [what, values.toSorted()]));
}

describeWithDatabase("what is a supporter's", () => {
  useTestDatabase();

  it("is every address and number their records hold or were linked by, with their names, postcodes and records", async () => {
    // A member, and a march sign-up with the same email, which gives a number.
    await addTestContact(101, "jane.smith@example.com", {
      name: "Jane Smith",
      phone: "+447700900001",
      postcode: "SW1A 1AA",
    });
    const [signup] = await addRows("form_entries", {
      form: "march-2026-11",
      name: " Jane S ",
      email: "Jane.Smith@example.com",
      phone: "+447700900123",
      postcode: "ZZ99 9ZZ",
      contact_consent: true,
    });
    await linkSupporters();
    // Then an entry with that number and no email, as the WhatsApp community's upload makes, linked by the number.
    const member = await addRow("form_entries", {
      form: "whatsapp-community",
      name: "Jane",
      phone: "+447700900123",
      contact_consent: true,
    });
    await linkSupporters();
    // And CiviCRM has a new address for her since her record was linked by the old one.
    await query("UPDATE civicrm_contacts SET email = 'jane@new.example' WHERE contact_id = 101");
    expect(await ofTheOnlySupporter()).toEqual({
      emails: ["jane.smith@example.com", "jane@new.example"],
      numbers: ["+447700900001", "+447700900123"],
      names: ["Jane", "Jane S", "Jane Smith"],
      postcodes: ["SW1A 1AA", "ZZ99 9ZZ"],
      entries: [signup.id, member.id],
      lumaUsers: [],
      members: [101],
    });
  });

  it("is only the email of a member's record that CiviCRM no longer lists, as on their page", async () => {
    await addTestContact(101, "jane.smith@example.com", {
      name: "Jane Smith",
      phone: "+447700900001",
      postcode: "SW1A 1AA",
    });
    await linkSupporters();
    await query("UPDATE civicrm_contacts SET gone_at = now()");
    expect(await ofTheOnlySupporter()).toEqual({
      emails: ["jane.smith@example.com"],
      numbers: [],
      names: [],
      postcodes: [],
      entries: [],
      lumaUsers: [],
      members: [101],
    });
  });

  it("is nothing for a supporter with no records", async () => {
    await addRow("supporters", {});
    expect(await ofTheOnlySupporter()).toEqual({
      emails: [],
      numbers: [],
      names: [],
      postcodes: [],
      entries: [],
      lumaUsers: [],
      members: [],
    });
  });
});
