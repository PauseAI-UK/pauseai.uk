import { staffHref } from "@/lib/staff-links";
import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { refused } from "@/lib/form-result";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { OrganisationProvider } from "@/components/layout/Organisation";
import { ALLIANCE_ORGANISATION, type Organisation } from "@/lib/organisations";
import { type StaffAccount } from "@/lib/accounts/staff-accounts.server";
import StaffAccountsTable, { AddStaff } from "./StaffAccountsTable";
import { AddStaffExample } from "./StaffAccountsTable.gallery.client";
import { action } from "@/tests/browser/staff";
import { accountsCopy } from "./copy";
import { shellCopy } from "../shell/copy";

/** What an action that throws on the server rejects with: an error with a digest, which the server has kept. */
const serverThrew = () => Object.assign(new Error("The server threw"), { digest: "1" });

describe("StaffAccountsTable", () => {
  const accounts = [
    {
      email: "admin@pauseai.uk",
      name: null,
      permissions: ["admin"],
      addedBy: "migration",
      addedAt: new Date("2026-10-16T12:00:00Z"),
      lastLoginAt: new Date("2026-10-22T08:00:00Z"),
      lastSeenAt: new Date("2026-10-22T09:15:00Z"),
      sessions: 2,
      gmailConnectedAt: null,
      dealsWith: ["admin", "admin/errors"],
    },
    {
      email: "jo@pauseai.uk",
      name: "Jo Bloggs",
      permissions: ["outreach/press", "supporters"],
      addedBy: "admin@pauseai.uk",
      addedAt: new Date("2026-10-20T09:00:00Z"),
      lastLoginAt: null,
      lastSeenAt: null,
      sessions: 0,
      gmailConnectedAt: new Date("2026-10-21T09:00:00Z"),
      dealsWith: ["supporters/broadcasts", "supporters/waiting-room"],
    },
    {
      email: "samuel.whitlock@pauseai.uk",
      name: "Samuel Whitlock",
      permissions: [],
      addedBy: "login",
      addedAt: new Date("2026-10-21T10:30:00Z"),
      lastLoginAt: new Date("2026-10-21T10:30:00Z"),
      lastSeenAt: new Date("2026-10-21T11:00:00Z"),
      sessions: 1,
      gmailConnectedAt: null,
      dealsWith: [],
    },
  ] satisfies StaffAccount[];

  const renderTable = () => render(<StaffAccountsTable accounts={accounts} sort={{ key: "lastSeen", dir: "desc" }} />);
  const copy = accountsCopy.accounts;
  const names = shellCopy.nav.parts;
  const cells = (email: string) =>
    page
      .getByRole("row")
      .filter({ hasText: email })
      .getByRole("cell")
      .all()
      .map((cell) => cell.element().textContent);

  it("sorts by who and by when last seen, the way the table is sorted now turned round, and by nothing else", async () => {
    await renderTable();
    const columns = copy.columns;
    const heading = (name: string) => page.getByRole("link", { name, exact: true });
    expect(heading(columns.lastSeen).element().closest("th")!.getAttribute("aria-sort")).toBe("descending");
    await expect
      .element(heading(columns.lastSeen))
      .toHaveAttribute("href", `${staffHref.accounts}?sort=lastSeen&dir=asc`);
    await expect.element(heading(columns.who)).toHaveAttribute("href", `${staffHref.accounts}?sort=email&dir=asc`);
    const headings = [...document.querySelectorAll("thead th")];
    expect(headings.map((th) => th.querySelector("a") !== null)).toEqual([true, false, false, false, true]);
    expect(headings.slice(1, 4).map((th) => th.textContent)).toEqual([
      columns.name,
      columns.permissions,
      columns.notifiedAbout,
    ]);
  });

  it("links each account to its page, with its name, what it opens and is notified about all of by name, and when last seen", async () => {
    await renderTable();
    const sections = shellCopy.nav.sections;
    expect(cells("admin@pauseai.uk")).toEqual([
      "admin@pauseai.uk",
      "–",
      sections.admin,
      `${sections.admin}${names["admin/errors"]}`,
      "22 Oct 2026, 10:15",
    ]);
    expect(cells("jo@pauseai.uk")).toEqual([
      "jo@pauseai.uk",
      "Jo Bloggs",
      `${sections.supporters}${names["outreach/press"]}`,
      `${names["supporters/broadcasts"]}${names["supporters/waiting-room"]}`,
      copy.never,
    ]);
    expect(cells("samuel.whitlock@pauseai.uk").slice(1, 4)).toEqual(["Samuel Whitlock", "–", "–"]);
    await expect
      .element(page.getByRole("link", { name: "jo@pauseai.uk" }))
      .toHaveAttribute("href", staffHref.account("jo@pauseai.uk"));
    const cell = page.getByRole("cell", { name: "22 Oct 2026, 10:15", exact: true });
    expect(getComputedStyle(cell.element()).verticalAlign).toBe("middle");
    // The last row: everyone else at pauseai.uk, who can log in.
    const last = [...document.querySelectorAll("tfoot td")].map((td) => td.textContent);
    expect(last).toEqual(["*@pauseai.uk", copy.everyoneNote(["pauseai.uk"])]);
  });

  it("names each of an organisation's staff domains in the last row", async () => {
    const some: Organisation = { ...ALLIANCE_ORGANISATION, staffDomains: ["pauseai.uk", ALLIANCE_HOST] };
    await render(
      <OrganisationProvider organisation={some}>
        <StaffAccountsTable accounts={[]} sort={{ key: "email", dir: "asc" }} />
      </OrganisationProvider>,
    );
    const last = [...document.querySelectorAll("tfoot td")].map((td) => td.textContent);
    expect(last).toEqual([`*@pauseai.uk, *@${ALLIANCE_HOST}`, copy.everyoneNote(["pauseai.uk", ALLIANCE_HOST])]);
  });
});

describe("AddStaff", () => {
  it("adds someone at once, from its box, refusing an address not at pauseai.uk or in the table already, and keeping it to put right", async () => {
    const save = action();
    await render(<AddStaff accounts={[{ email: "jo@pauseai.uk" } as StaffAccount]} add={save.fn} />);
    await page.getByRole("button", { name: accountsCopy.accounts.addStaff }).click();
    const field = page.getByRole("textbox", { name: accountsCopy.accounts.addLabel });
    await expect.element(field).toBeVisible();
    await expect.element(field).toHaveAttribute("placeholder", "@pauseai.uk email address");
    const addButton = page.getByRole("button", { name: accountsCopy.accounts.add, exact: true });
    // While its box is open, Add staff is pressed, not orange: Add is the one to press.
    const opener = page.getByRole("button", { name: accountsCopy.accounts.addStaff }).element();
    expect(getComputedStyle(opener).color).toBe(getComputedStyle(field.element()).color);

    await field.fill("sam@example.com");
    await addButton.click();
    await expect.element(page.getByRole("alert")).toHaveTextContent("Only addresses @pauseai.uk can have an account.");
    await expect.element(field).toHaveAttribute("aria-invalid", "true");
    await expect.element(field).toHaveValue("sam@example.com");
    await field.fill("JO@pauseai.uk");
    await addButton.click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(accountsCopy.accounts.alreadyThere);
    expect(save.sent).toHaveLength(0);

    // Enter adds too: an account opening what a new account does, and the field empty again.
    await userEvent.fill(field, " Lee@PauseAI.uk ");
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(save.sent).toHaveLength(1));
    expect(save.sent[0]).toEqual({ email: "lee@pauseai.uk" });
    await expect.element(field).toHaveValue("");
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
    await expect.element(field).toHaveAttribute("aria-invalid", "false");

    // An add that fails says so under the field.
    save.fn.mockRejectedValueOnce(serverThrew());
    await userEvent.fill(field, "sam@pauseai.uk");
    await addButton.click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(staffVocabulary.notDone);

    // One the server refuses says why there too.
    save.fn.mockResolvedValueOnce(refused("not-pauseai") as never);
    await addButton.click();
    await expect.element(page.getByRole("alert")).toHaveTextContent("Only addresses @pauseai.uk can have an account.");
  });
});

describe("the accounts page's examples in the gallery", () => {
  // Their Server Actions are logged, not sent: pressing each adds its line to the event log.
  const log = () => page.getByRole("list", { name: "Event log" }).getByRole("listitem");

  it("logs someone added", async () => {
    await render(<AddStaffExample />);
    await page.getByRole("button", { name: accountsCopy.accounts.addStaff }).click();
    await page.getByRole("textbox", { name: accountsCopy.accounts.addLabel }).fill("lee@pauseai.uk");
    await page.getByRole("button", { name: accountsCopy.accounts.add, exact: true }).click();
    await expect.element(log().nth(0)).toHaveTextContent('addStaffAccount({"email":"lee@pauseai.uk"})');
  });
});
