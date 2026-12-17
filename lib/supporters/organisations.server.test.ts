import { expect, it } from "vitest";
import { query, queryAsOwner } from "@/lib/server/db.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION, type Organisation } from "@/lib/organisations";
import { addNewRows, addRow, describeWithDatabase, importFromLuma, useTestDatabase } from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { refreshSupportersList } from "./facts.server";
import { linkSupporters } from "./records.server";

// One person in two organisations is two supporters, each listed with only
// their own organisation's records, though the outside services give both
// the same ids. The kept list is rebuilt for every organisation at once, by
// the database's owner, whom the policies don't limit
// (0197_organisations.sql), so this holds each join beneath it to its
// organisation.

/**
 * Jane, as `organisation` has her: the same Luma user, event and CiviCRM
 * contact as the other has, a form entry with the same email, and the same
 * postcode, which each organisation places in a town of its own.
 */
async function jane(organisation: Organisation, town: string) {
  await inOrganisation(organisation, async () => {
    // A form of its own, as each organisation has its forms.
    await addNewRows("forms", { form: "email-your-mp", yes_email: true, yes_text: true });
    await importFromLuma({
      events: [
        lumaEvent(
          "evt-1",
          "The march",
          "2026-10-01T18:00:00Z",
          { city: "London" },
          {
            coordinate: { latitude: 51.5, longitude: -0.1 },
            guests: [
              {
                ...lumaGuest(
                  "evt-1",
                  { name: "Jane Smith", email: "jane@example.com", user: "usr-1" },
                  "2026-09-20T10:00:00Z",
                ),
                registration_answers: [{ label: "Your postcode", answer: "SW1A 1AA" }],
              },
            ],
          },
        ),
      ],
      contacts: [
        {
          id: "usr-1",
          user_id: "usr-1",
          email: "jane@example.com",
          name: "Jane Smith",
          created_at: "2026-09-01T10:00:00Z",
        },
      ],
    });
    await addRow("civicrm_contacts", { contact_id: 7, email: "jane@example.com", first_name: "Jane" });
    await addRow("form_entries", { email: "jane@example.com", name: "Jane Smith", postcode: "SW1A 1AA" });
    await linkSupporters();
    // The postcode placed in a town of this organisation's own: as PauseAI UK's lookup placed it, or as Safe
    // AI Alliance US's list of postal codes, which it doesn't look up, has it.
    await query(
      `INSERT INTO postcode_places (postcode, place, latitude, longitude) VALUES ('SW1A1AA', $1, 51.5, -0.14)
       ON CONFLICT (org_id, postcode) DO UPDATE SET place = excluded.place`,
      [town],
    );
  });
}

type Listed = { name: string; emails: string[]; sources: string[]; events: number; member: boolean; place: string };

/** The supporters `organisation`'s pages list, from the kept list. */
const listed = (organisation: Organisation) =>
  inOrganisation(organisation, () =>
    query<Listed>("SELECT name, emails, sources, events, member, place FROM supporters_listed ORDER BY id"),
  );

describeWithDatabase("one person in two organisations", () => {
  useTestDatabase();

  it("is a supporter of each, listed with that organisation's records alone", async () => {
    await jane(PAUSEAI_UK_ORGANISATION, "Westminster");
    await jane(ALLIANCE_ORGANISATION, "Elsewhere");
    // Only Safe AI Alliance US's Jane has opted out of hearing about events, which the list counts against following Luma.
    await inOrganisation(ALLIANCE_ORGANISATION, () =>
      addRow("opt_outs", { address: "jane@example.com", list: "events", source: "link", source_ref: "1" }),
    );
    await refreshSupportersList();

    expect(await queryAsOwner("SELECT org_id AS org FROM supporters ORDER BY id")).toEqual([
      { org: PAUSEAI_UK_ORGANISATION.id },
      { org: ALLIANCE_ORGANISATION.id },
    ]);
    const each = { name: "Jane Smith", emails: ["jane@example.com"], sources: ["civicrm", "email-your-mp", "luma"] };
    expect(await listed(PAUSEAI_UK_ORGANISATION)).toEqual([{ ...each, events: 1, member: true, place: "Westminster" }]);
    expect(await listed(ALLIANCE_ORGANISATION)).toEqual([{ ...each, events: 1, member: true, place: "Elsewhere" }]);

    // As the owner rebuilds the list, seeing both: each supporter's records and opt-outs are their organisation's.
    expect(
      await queryAsOwner(
        `SELECT s.org_id AS org, a.kind FROM supporter_activity a JOIN supporters s ON s.id = a.supporter_id
         ORDER BY s.org_id, a.kind`,
      ),
    ).toEqual(
      [PAUSEAI_UK_ORGANISATION.id, ALLIANCE_ORGANISATION.id].flatMap((org) => [
        { org, kind: "form-entry" },
        { org, kind: "luma-contact" },
        { org, kind: "luma-registered" },
        { org, kind: "member-joined" },
        ...(org === ALLIANCE_ORGANISATION.id ? [{ org, kind: "opted-out" }] : []),
      ]),
    );
    expect(
      await queryAsOwner("SELECT org_id AS org, luma_contact AS follows FROM supporters_summary ORDER BY org_id"),
    ).toEqual([
      { org: PAUSEAI_UK_ORGANISATION.id, follows: true },
      { org: ALLIANCE_ORGANISATION.id, follows: false },
    ]);
  });

  it("is listed by an organisation before the list is rebuilt, from that organisation's records alone", async () => {
    await jane(PAUSEAI_UK_ORGANISATION, "Westminster");
    await refreshSupportersList();
    // Safe AI Alliance US's Jane signs a form, and is linked, with no import after to rebuild the list.
    await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      await addNewRows("forms", { form: "email-your-mp", yes_email: true, yes_text: true });
      await addRow("form_entries", { email: "jane@example.com", name: "Jane Smith" });
      await linkSupporters();
    });
    expect(await listed(PAUSEAI_UK_ORGANISATION)).toEqual([
      expect.objectContaining({ sources: ["civicrm", "email-your-mp", "luma"], place: "Westminster" }),
    ]);
    expect(await listed(ALLIANCE_ORGANISATION)).toEqual([
      {
        name: "Jane Smith",
        emails: ["jane@example.com"],
        sources: ["email-your-mp"],
        events: 0,
        member: false,
        place: null,
      },
    ]);
  });
});
