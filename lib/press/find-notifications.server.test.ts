import { afterEach, expect, it, vi } from "vitest";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { notifications } from "@/tests/notifications";
import { sweepNotifications, waitingByPage } from "@/lib/email/notify.server";
import { query } from "@/lib/server/db.server";
import { countPressFinds, pressFinds } from "./find-notifications.server";
import { pressCopy } from "./copy";

afterEach(() => vi.unstubAllEnvs());

/** A find waiting, from `outlet` or, with none, its address's site. */
const addFind = (title: string, outlet: string | null) =>
  query(`INSERT INTO press_finds (google_link, title, outlet_name, url, state) VALUES ($1, $1, $2, $3, 'waiting')`, [
    title,
    outlet,
    `https://www.example-${title.length}.co.uk/news`,
  ]);

describeWithDatabase("press finds waiting", () => {
  useTestDatabase();

  it("opens one counting the finds waiting, emailed once with each, and ends it once none waits", async () => {
    const sent = await notifications();
    await addFind("March on Whitehall", "The Example Gazette");
    await addFind("Pause now", null);
    await countPressFinds(undefined);
    await countPressFinds(undefined);
    expect(sent.map((email) => email.Subject)).toEqual([`${pressCopy.waiting.title} (2)`]);
    expect(sent[0].TextBody).toContain("The Example Gazette: March on Whitehall");
    expect(sent[0].TextBody).toContain("example-9.co.uk: Pause now");
    expect(await waitingByPage("jo@pauseai.uk")).toEqual({ press: { yours: 0, others: 2 } });
    await query("UPDATE press_finds SET state = 'not ours'");
    // Until the sweep, it has no words, as nothing waits.
    const [open] = await query<{ id: number }>("SELECT id::int AS id FROM notifications");
    expect(
      await pressFinds.look({
        id: open.id,
        blockedAddress: null,
        mailingId: null,
        lumaEventId: null,
        gmailAccount: null,
        templateId: null,
        errorId: null,
        campaignSlug: null,
        conferenceId: null,
        facts: {},
      }),
    ).toBeNull();
    await sweepNotifications([pressFinds], undefined);
    expect(await query("SELECT ended_how FROM notifications")).toEqual([{ ended_how: "done" }]);
  });
});
