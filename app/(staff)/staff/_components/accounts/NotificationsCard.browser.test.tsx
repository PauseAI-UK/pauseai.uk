import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { refused } from "@/lib/form-result";
import type { NotificationPartId } from "@/lib/notifications/kinds";
import type { DealsWith } from "@/lib/accounts/deals-with";
import { action } from "@/tests/browser/staff";
import NotificationsCard from "./NotificationsCard";
import { RefusalPlace } from "../ui/ResultForm";
import { notificationsCopy } from "../notifications/copy";
import { shellCopy } from "../shell/copy";
import { accountsCopy } from "./copy";

const names = shellCopy.nav.parts;
const copy = accountsCopy.notifications;

const others: Record<NotificationPartId, string[]> = {
  "supporters/campaigns": [],
  "supporters/broadcasts": [],
  "supporters/waiting-room": [],
  "politicians/mailings": ["sam@pauseai.uk", "kim@pauseai.uk"],
  "politicians/correspondence": [],
  "politicians/addresses-to-fix": [],
  "outreach/events": [],
  "outreach/conferences": [],
  "outreach/press": ["admin@pauseai.uk"],
  "admin/scheduled-jobs": ["admin@pauseai.uk"],
  "admin/errors": ["admin@pauseai.uk"],
};

/** A part's tick for All. */
const all = (part: NotificationPartId) => page.getByRole("checkbox", { name: copy.label(names[part]), exact: true });
/** A part's row's cells' words, as a wide screen shows them. */
const cells = (part: NotificationPartId) =>
  page
    .getByRole("row")
    .filter({ hasText: names[part] })
    .getByRole("cell")
    .all()
    .map((cell) => cell.element().textContent);
const saveButton = () => page.getByRole("button", { name: accountsCopy.accounts.save });

describe("NotificationsCard", () => {
  it("has a row for each part yours to open, under its section, saying who else gets all of it, and saves your ticks", async () => {
    await page.viewport(1280, 800);
    const save = action();
    await render(
      <NotificationsCard
        allowed={["politicians/mailings", "outreach/events", "outreach/press"]}
        sections={[]}
        dealsWith={["outreach/press"]}
        others={others}
        notEmailed={["outreach/events"]}
        save={save.fn}
      />,
    );
    await expect.element(page.getByText(copy.intro("orange"))).toBeVisible();
    expect([...document.querySelectorAll("thead th")].map((th) => th.textContent)).toEqual([
      copy.columns.part,
      copy.columns.all,
      copy.columns.email,
      copy.columns.whoElse,
    ]);
    // A heading for each section with a part of theirs, in the sidebar's order.
    expect([...document.querySelectorAll("tbody th")].map((th) => th.textContent)).toEqual([
      shellCopy.nav.sections.politicians,
      shellCopy.nav.sections.outreach,
    ]);
    expect(page.getByRole("checkbox").all()).toHaveLength(6);
    await expect.element(all("politicians/mailings")).not.toBeChecked();
    await expect.element(all("outreach/press")).toBeChecked();
    // Who else gets all of each, or a dash for nobody.
    expect(cells("politicians/mailings")[3]).toBe("sam@pauseai.uk, kim@pauseai.uk");
    expect(cells("outreach/events")[3]).toBe(copy.nobodyElse);
    const emailed = (part: NotificationPartId) =>
      page.getByRole("checkbox", { name: copy.emailLabel(names[part]), exact: true });
    await expect.element(emailed("politicians/mailings")).toBeChecked();
    await expect.element(emailed("outreach/events")).not.toBeChecked();

    // Save is off till something differs from what's saved, and off again once it's put back.
    await expect.element(saveButton()).toBeDisabled();
    await emailed("politicians/mailings").click();
    await expect.element(saveButton()).toBeEnabled();
    await emailed("politicians/mailings").click();
    await expect.element(saveButton()).toBeDisabled();
    await all("politicians/mailings").click();
    await expect.element(saveButton()).toBeEnabled();
    await all("outreach/press").click();
    await emailed("outreach/events").click();
    await emailed("outreach/press").click();
    await saveButton().click();
    await vi.waitFor(() =>
      expect(save.sent).toEqual([
        {
          "part:politicians/mailings": "on",
          "email:politicians/mailings": "on",
          "email:outreach/events": "on",
        },
      ]),
    );
  });

  it("shows an admin every part of a staff member's, its ticks off where their permissions don't open it, and saves both", async () => {
    await page.viewport(1280, 800);
    const save = action();
    await render(
      <NotificationsCard
        allowed={["politicians/mailings", "outreach/events", "outreach/press"]}
        sections={[]}
        dealsWith={["politicians/mailings"]}
        others={others}
        notEmailed={["politicians/mailings"]}
        of="jo@pauseai.uk"
        save={save.fn}
      />,
    );
    await expect.element(page.getByText(copy.introFor("orange"))).toBeVisible();
    expect(page.getByRole("checkbox").all()).toHaveLength(22);
    await expect.element(all("admin/errors")).toBeDisabled();
    await expect.element(all("outreach/events")).toBeEnabled();
    const emailed = (part: NotificationPartId) =>
      page.getByRole("checkbox", { name: copy.emailLabelFor(names[part]), exact: true });
    await expect.element(emailed("politicians/mailings")).not.toBeChecked();
    await expect.element(emailed("outreach/press")).toBeChecked();
    await expect.element(emailed("admin/errors")).toBeDisabled();
    await expect.element(emailed("outreach/press")).toBeEnabled();
    await all("outreach/events").click();
    await emailed("politicians/mailings").click();
    await emailed("outreach/press").click();
    await saveButton().click();
    // Email is sent for the parts their permissions open, ticked.
    await vi.waitFor(() =>
      expect(save.sent).toEqual([
        {
          "part:politicians/mailings": "on",
          "part:outreach/events": "on",
          email: "jo@pauseai.uk",
          "email:politicians/mailings": "on",
          "email:outreach/events": "on",
        },
      ]),
    );
  });

  it("has an All on the heading of each section they open whole, which covers and greys its parts, keeping their own", async () => {
    await page.viewport(1280, 800);
    const save = action();
    await render(
      <NotificationsCard
        allowed={["politicians/mailings", "outreach/events", "outreach/conferences", "outreach/press"]}
        sections={["outreach"]}
        dealsWith={["outreach/press"]}
        others={others}
        notEmailed={[]}
        save={save.fn}
      />,
    );
    const section = (name: string) => page.getByRole("checkbox", { name: copy.sectionLabel(name), exact: true });
    // Politicians isn't theirs whole, so its heading has no tick.
    await expect.element(section(shellCopy.nav.sections.politicians)).not.toBeInTheDocument();
    const outreach = section(shellCopy.nav.sections.outreach);
    await expect.element(outreach).not.toBeChecked();
    await outreach.click();
    await expect.element(all("outreach/events")).toBeChecked();
    await expect.element(all("outreach/events")).toBeDisabled();
    await expect.element(all("politicians/mailings")).toBeEnabled();
    await saveButton().click();
    // The section, and the part's own choice, kept under it.
    await vi.waitFor(() =>
      expect(save.sent).toEqual([
        {
          "part:outreach": "on",
          "part:outreach/press": "on",
          "email:politicians/mailings": "on",
          "email:outreach/events": "on",
          "email:outreach/conferences": "on",
          "email:outreach/press": "on",
        },
      ]),
    );
    await outreach.click();
    await expect.element(all("outreach/events")).not.toBeChecked();
    await expect.element(all("outreach/press")).toBeChecked();
  });

  it('lists what\'s in a part in a bubble from the "i" after its name', async () => {
    await render(
      <NotificationsCard
        allowed={["admin/scheduled-jobs"]}
        sections={[]}
        dealsWith={[]}
        others={others}
        notEmailed={[]}
        save={action().fn}
      />,
    );
    await page.getByRole("button", { name: copy.kindsName(names["admin/scheduled-jobs"]) }).click();
    await expect.element(page.getByText(copy.kindsHeading(names["admin/scheduled-jobs"]))).toBeVisible();
    expect([...document.querySelectorAll("[popover]:popover-open li")].map((item) => item.textContent)).toEqual([
      notificationsCopy.kinds["import-held"],
      notificationsCopy.kinds["job-failed"],
      notificationsCopy.kinds["job-problems"],
      notificationsCopy.kinds["inbox-disconnected"],
    ]);
  });

  it("shows the choices the page sends it anew, as after one saved", async () => {
    const card = (dealsWith: DealsWith[]) => (
      <NotificationsCard
        allowed={["politicians/mailings", "outreach/events"]}
        sections={[]}
        dealsWith={dealsWith}
        others={others}
        notEmailed={[]}
        of="jo@pauseai.uk"
        save={action().fn}
      />
    );
    const { rerender } = await render(card(["outreach/events"]));
    await expect.element(all("outreach/events")).toBeChecked();
    await rerender(card([]));
    await expect.element(all("outreach/events")).not.toBeChecked();
    await expect.element(saveButton()).toBeDisabled();
  });

  it("says under Save that the change would leave a part with nobody on All, keeping the ticks", async () => {
    await render(
      <NotificationsCard
        allowed={["politicians/mailings", "outreach/events", "outreach/press"]}
        sections={[]}
        dealsWith={["outreach/press"]}
        others={others}
        notEmailed={[]}
        save={() => Promise.resolve(refused("last"))}
      />,
    );
    await all("outreach/press").click();
    await saveButton().click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(accountsCopy.accounts.lastOnAll);
    await expect.element(all("outreach/press")).not.toBeChecked();
  });

  it("on a phone, says who else gets all of a part under its name", async () => {
    await page.viewport(390, 800);
    await render(
      <NotificationsCard
        allowed={["politicians/mailings", "outreach/events"]}
        sections={[]}
        dealsWith={[]}
        others={others}
        notEmailed={[]}
        save={action().fn}
      />,
    );
    await expect.element(page.getByText(copy.columns.whoElse)).not.toBeVisible();
    // Under the part's name, and its "i".
    const under = (part: NotificationPartId) =>
      page.getByRole("row").filter({ hasText: names[part] }).getByRole("cell").first().element().lastElementChild!;
    expect(under("politicians/mailings").textContent).toBe("sam@pauseai.uk, kim@pauseai.uk");
    expect((under("politicians/mailings") as HTMLElement).checkVisibility()).toBe(true);
    expect(under("outreach/events").textContent).toBe(copy.nobodyElse);
  });

  it("says at the top of the page that the account has gone since it loaded", async () => {
    await render(
      <RefusalPlace>
        <NotificationsCard
          allowed={["politicians/mailings"]}
          sections={[]}
          dealsWith={[]}
          others={others}
          notEmailed={[]}
          of="jo@pauseai.uk"
          save={() => Promise.resolve(refused("gone"))}
        />
      </RefusalPlace>,
    );
    await all("politicians/mailings").click();
    await saveButton().click();
    const alert = page.getByRole("alert");
    await expect.element(alert).toHaveTextContent(accountsCopy.account.gone);
    expect(saveButton().element().closest("form")!.contains(alert.element())).toBe(false);
  });
});
