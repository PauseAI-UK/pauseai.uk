import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { notifications } from "@/tests/notifications";
import { importRunsCopy } from "@/lib/import-runs-copy";
import { jobsOf, NIGHTLY } from "@/lib/import-runs";
import { ORGANISATIONS } from "@/lib/organisations";
import { query } from "@/lib/server/db.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { runJob } from "./jobs.server";

beforeEach(() => {
  vi.stubEnv("CIVICRM_CHAPTER_KEY", "key");
  vi.stubEnv("CIVICRM_ACCESS_CLIENT_ID", "id");
  vi.stubEnv("CIVICRM_ACCESS_CLIENT_SECRET", "secret");
  vi.stubEnv("LUMA_API_KEY", "k");
});
afterEach(() => vi.unstubAllEnvs());

/** How many notification emails wait to be sent again. */
const unsent = async () =>
  (await query<{ n: number }>("SELECT count(*)::int AS n FROM notification_sends WHERE sent_at IS NULL"))[0].n;

describeWithDatabase("a notification whose email failed", () => {
  useTestDatabase();

  it.each(ORGANISATIONS.filter((organisation) => jobsOf(organisation).length > 0))(
    "is sent again at $name once its jobs have run",
    { timeout: 120_000 },
    async (organisation) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      await inOrganisation(organisation, async () => {
        const sent = await notifications();
        // Luma is down, so its import fails, and goes on failing: the notification of that stays true.
        server.use(http.all("https://public-api.luma.com/*", () => new HttpResponse(null, { status: 500 })));
        // Postmark is down too, as the notification is opened, so its email doesn't go.
        server.use(
          http.post(
            "https://api.postmarkapp.com/email",
            () => HttpResponse.json({ Message: "Down" }, { status: 500 }),
            {
              once: true,
            },
          ),
        );
        await expect(runJob("import-luma", NIGHTLY, undefined)).rejects.toThrow();
        expect(sent).toEqual([]);
        expect(await unsent()).toBe(1);
        // Every job of the organisation's runs, each at its time. Only the Luma import fails.
        const failed: string[] = [];
        for (const job of jobsOf(organisation)) {
          await runJob(job, NIGHTLY, undefined).catch(() => failed.push(job));
        }
        expect(failed).toEqual(["import-luma"]);
        expect(await unsent()).toBe(0);
        expect(sent.map((email) => email.Subject)).toContain(
          importRunsCopy.notifications.importFailed.title(importRunsCopy.jobTitles["import-luma"]),
        );
      });
    },
  );
});
