import { staffDate } from "@/lib/staff-time";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { type StaffAccount } from "@/lib/accounts/staff-accounts.server";
import StaffAccountsTable, { AddStaff } from "./StaffAccountsTable";
import { AddStaffExample } from "./StaffAccountsTable.gallery.client";
import { action } from "@/tests/browser/staff";
import { accountsCopy } from "./copy";
import { emailCopy } from "../email/copy";
import { NOTIFICATION_CATEGORIES } from "@/lib/email/notification-kinds";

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
      dealsWith: ["technical"],
    },
    {
      email: "jo@pauseai.uk",
      name: "Jo Bloggs",
      permissions: ["supporters"],
      addedBy: "admin@pauseai.uk",
      addedAt: new Date("2026-10-20T09:00:00Z"),
      lastLoginAt: null,
      lastSeenAt: null,
      sessions: 0,
      gmailConnectedAt: new Date("2026-10-21T09:00:00Z"),
      dealsWith: ["broadcasts", "supporters"],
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

  const renderTable = async (list: StaffAccount[] = accounts) => {
    const save = action();
    const remove = action();
    const end = action();
    await render(
      <StaffAccountsTable
        save={save.fn}
        remove={remove.fn}
        endSessions={end.fn}
        accounts={list}
        you="admin@pauseai.uk"
        sort={{ key: "lastSeen", dir: "desc" }}
      />,
    );
    return { save, remove, end };
  };
  const copy = accountsCopy.accounts;
  const names = emailCopy.categories;
  /** The row's Edit, which opens its bubble. */
  const edit = (email: string) => page.getByRole("button", { name: copy.editLabel(email) });
  /** The bubble's form of the row's permissions and categories. */
  const editor = (email: string) => page.getByRole("form", { name: copy.editLabel(email) });
  const open = (email: string) =>
    document
      .querySelector(`form[aria-label="${copy.editLabel(email)}"]`)!
      .closest("[popover]")!
      .matches(":popover-open");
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
    await expect.element(heading(columns.lastSeen)).toHaveAttribute("href", "/staff/accounts?sort=lastSeen&dir=asc");
    await expect.element(heading(columns.who)).toHaveAttribute("href", "/staff/accounts?sort=email&dir=asc");
    await expect.element(heading(columns.permissions)).not.toBeInTheDocument();
    await expect.element(heading(columns.dealsWith)).not.toBeInTheDocument();
  });

  it("says who each is, by name or address, with their sessions and Gmail under it, their permissions and what they deal with by name, and when last seen", async () => {
    await renderTable();
    expect(cells("admin@pauseai.uk").slice(0, 4)).toEqual([
      `admin@pauseai.uk${copy.sessionsOpen(2)}`,
      copy.names.admin,
      names.technical,
      "22 Oct 2026, 10:15",
    ]);
    expect(cells("jo@pauseai.uk").slice(0, 4)).toEqual([
      `Jo Bloggsjo@pauseai.uk · ${copy.sessionsOpen(0)} · ${copy.gmailConnectedSince(staffDate(accounts[1].gmailConnectedAt!))}`,
      copy.names.supporters,
      `${names.broadcasts}, ${names.supporters}`,
      copy.never,
    ]);
    expect(cells("samuel.whitlock@pauseai.uk").slice(1, 3)).toEqual(["–", "–"]);
    const cell = page.getByRole("cell", { name: "22 Oct 2026, 10:15", exact: true });
    expect(getComputedStyle(cell.element()).verticalAlign).toBe("middle");
    // The last row: everyone else at pauseai.uk, who can log in with no permissions.
    const last = [...document.querySelectorAll("tfoot td")].map((td) => td.textContent);
    expect(last).toEqual([copy.everyone, copy.everyoneNote]);
    // Every bubble is shut.
    expect([...document.querySelectorAll("input[type=checkbox]")].some((box) => box.checkVisibility())).toBe(false);
    // Under its heading, what each permission opens, a row each: its name in bold, then what it opens.
    await expect.element(page.getByRole("heading", { level: 2, name: copy.permissionsKey })).toBeVisible();
    const opens = [...document.querySelectorAll("dl > div")].map((row) => [
      row.querySelector("dt")!.textContent,
      row.querySelector("dd")!.textContent,
    ]);
    expect(opens).toEqual([
      [copy.names.supporters, copy.opens.supporters],
      [copy.names.admin, copy.opens.admin],
    ]);
    expect(Number(getComputedStyle(document.querySelector("dt")!).fontWeight)).toBeGreaterThanOrEqual(600);
  });

  it("names the categories nobody deals with over the table, and the admins they go to", async () => {
    await renderTable();
    await expect
      .element(page.getByText(copy.nobodyDealsWith([names.letters, names.press, names.events], ["admin@pauseai.uk"])))
      .toBeVisible();
  });

  it("says nothing over the table when every category has someone dealing with it", async () => {
    await renderTable([{ ...accounts[0], dealsWith: [...NOTIFICATION_CATEGORIES] }]);
    await expect.element(page.getByRole("table")).toBeVisible();
    const before = copy.nobodyDealsWith(["X"], []).split("X")[0];
    expect(document.body.textContent).not.toContain(before);
  });

  it("edits an account in a bubble: its name, its permissions, the categories they allow, then when it was added and last logged in", async () => {
    await renderTable();
    await edit("jo@pauseai.uk").click();
    const form = editor("jo@pauseai.uk");
    await expect.element(form.getByRole("heading", { name: "Jo Bloggs" })).toBeVisible();
    expect(
      form
        .getByRole("checkbox")
        .all()
        .map((box) => [box.element().parentElement!.textContent, (box.element() as HTMLInputElement).checked]),
    ).toEqual([
      [copy.names.supporters, true],
      [copy.names.admin, false],
      [names.broadcasts, true],
      [names.supporters, true],
      [names.letters, false],
      [names.press, false],
      [names.events, false],
      [names.technical, false],
    ]);
    // Technical needs admin, which Jo hasn't.
    await expect.element(form.getByRole("checkbox", { name: names.technical })).toBeDisabled();
    await expect.element(form.getByRole("checkbox", { name: names.letters })).toBeEnabled();
    const more = form.element().closest("[popover]")!.textContent!;
    expect(more).toContain(`${copy.added} 20 Oct 2026, 10:00 ${copy.addedBy("admin@pauseai.uk")}`);
    expect(more).toContain(`${copy.lastLogin} ${copy.never}`);
  });

  it("says in its bubble that an account's own login added it, and heads one without a name by its address", async () => {
    await renderTable();
    await edit("samuel.whitlock@pauseai.uk").click();
    expect(editor("samuel.whitlock@pauseai.uk").element().closest("[popover]")!.textContent).toContain(
      copy.addedByLogin,
    );
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => open("samuel.whitlock@pauseai.uk")).toBe(false);
    await edit("admin@pauseai.uk").click();
    await expect.element(editor("admin@pauseai.uk").getByRole("heading", { name: "admin@pauseai.uk" })).toBeVisible();
  });

  it("keeps Save off till something differs, forgets ticks on Cancel, and saves whose, the permissions and the categories ticked", async () => {
    const { save } = await renderTable();
    await edit("jo@pauseai.uk").click();
    const form = editor("jo@pauseai.uk");
    const admin = form.getByRole("checkbox", { name: copy.names.admin });
    const letters = form.getByRole("checkbox", { name: names.letters });
    const saveButton = form.getByRole("button", { name: copy.save });
    await expect.element(saveButton).toBeDisabled();
    await letters.click();
    await expect.element(saveButton).toBeEnabled();
    await letters.click();
    await expect.element(saveButton).toBeDisabled();
    await admin.click();
    await expect.element(saveButton).toBeEnabled();
    await form.getByRole("button", { name: copy.cancel }).click();
    await expect.poll(() => open("jo@pauseai.uk")).toBe(false);
    expect(save.sent).toHaveLength(0);
    await edit("jo@pauseai.uk").click();
    await expect.element(admin).not.toBeChecked();
    // Admin lets Jo deal with technical things.
    await admin.click();
    await form.getByRole("checkbox", { name: names.technical }).click();
    await saveButton.click();
    await vi.waitFor(() => expect(save.sent).toHaveLength(1));
    expect(save.sent[0]).toEqual({
      email: "jo@pauseai.uk",
      "permission:supporters": "on",
      "permission:admin": "on",
      dealsWith: "on",
      "category:broadcasts": "on",
      "category:supporters": "on",
      "category:technical": "on",
    });
    await expect.poll(() => open("jo@pauseai.uk")).toBe(false);
  });

  it("unticks the categories a permission taken away no longer allows, and saves none of them", async () => {
    const { save } = await renderTable();
    await edit("jo@pauseai.uk").click();
    const form = editor("jo@pauseai.uk");
    await form.getByRole("checkbox", { name: copy.names.supporters }).click();
    await expect.element(form.getByRole("checkbox", { name: names.broadcasts })).not.toBeChecked();
    await expect.element(form.getByRole("checkbox", { name: names.broadcasts })).toBeDisabled();
    await form.getByRole("button", { name: copy.save }).click();
    await vi.waitFor(() => expect(save.sent).toHaveLength(1));
    expect(save.sent[0]).toEqual({ email: "jo@pauseai.uk", dealsWith: "on" });
  });

  it("says under the buttons when a save fails, leaving the bubble open with its boxes as they were ticked", async () => {
    const { save } = await renderTable();
    save.fn.mockRejectedValueOnce(serverThrew());
    await edit("jo@pauseai.uk").click();
    const form = editor("jo@pauseai.uk");
    await form.getByRole("checkbox", { name: copy.names.admin }).click();
    await form.getByRole("button", { name: copy.save }).click();
    await expect.element(form.getByRole("alert")).toHaveTextContent(staffVocabulary.notDone);
    await expect.element(form.getByRole("checkbox", { name: copy.names.admin })).toBeChecked();
    expect(open("jo@pauseai.uk")).toBe(true);
  });

  it("ends an account's sessions from its bubble, only where it has some, saying on your own that it logs you out", async () => {
    const { end } = await renderTable();
    const form = (email: string) => page.getByRole("form", { name: `${copy.endSessions}: ${email}` });
    expect(document.querySelector(`form[aria-label="${copy.endSessions}: jo@pauseai.uk"]`)).toBeNull();
    await edit("admin@pauseai.uk").click();
    await expect.element(form("admin@pauseai.uk").getByRole("button")).toHaveTextContent(copy.endMySessions);
    // An open bubble covers the rows under it, so it's closed before the next is opened.
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => open("admin@pauseai.uk")).toBe(false);
    await edit("samuel.whitlock@pauseai.uk").click();
    await expect.element(form("samuel.whitlock@pauseai.uk").getByRole("button")).toHaveTextContent(copy.endSessions);
    await form("samuel.whitlock@pauseai.uk").getByRole("button").click();
    await vi.waitFor(() => expect(end.sent).toEqual([{ email: "samuel.whitlock@pauseai.uk" }]));
  });

  it("says by its button when ending sessions fails", async () => {
    const { end } = await renderTable();
    end.fn.mockRejectedValueOnce(serverThrew());
    await edit("samuel.whitlock@pauseai.uk").click();
    const form = page.getByRole("form", { name: `${copy.endSessions}: samuel.whitlock@pauseai.uk` });
    await form.getByRole("button").click();
    await expect.element(form.getByRole("alert")).toHaveTextContent(staffVocabulary.notDone);
  });

  it("removes an account from its bubble, pressed twice", async () => {
    const { remove } = await renderTable();
    // With timers faked, the seconds Confirm? waits for can't run out between the presses, however busy the machine.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    await edit("jo@pauseai.uk").click();
    const bubble = page
      .getByRole("form", { name: copy.editLabel("jo@pauseai.uk") })
      .element()
      .closest("[popover]")!;
    const inBubble = (name: string) =>
      [...bubble.querySelectorAll("button")].find((button) => button.textContent === name)!;
    await userEvent.click(inBubble(copy.remove));
    expect(remove.sent).toHaveLength(0);
    await userEvent.click(inBubble(staffVocabulary.deleteItShort));
    await vi.waitFor(() => expect(remove.sent).toHaveLength(1));
    expect(remove.sent[0]).toEqual({ email: "jo@pauseai.uk" });
  });
});

describe("AddStaff", () => {
  it("adds someone at once, from its box, refusing an address not at pauseai.uk or in the table already, and keeping it to put right", async () => {
    const save = action();
    await render(<AddStaff accounts={[{ email: "jo@pauseai.uk" } as StaffAccount]} add={save.fn} />);
    await page.getByRole("button", { name: accountsCopy.accounts.addStaff }).click();
    const field = page.getByRole("textbox", { name: accountsCopy.accounts.addLabel });
    await expect.element(field).toBeVisible();
    await expect.element(field).toHaveAttribute("placeholder", accountsCopy.accounts.addTitle);
    const addButton = page.getByRole("button", { name: accountsCopy.accounts.add, exact: true });
    // While its box is open, Add staff is pressed, not orange: Add is the one to press.
    const opener = page.getByRole("button", { name: accountsCopy.accounts.addStaff }).element();
    expect(getComputedStyle(opener).color).toBe(getComputedStyle(field.element()).color);

    await field.fill("sam@example.com");
    await addButton.click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(accountsCopy.accounts.notPauseai);
    await expect.element(field).toHaveAttribute("aria-invalid", "true");
    await expect.element(field).toHaveValue("sam@example.com");
    await field.fill("JO@pauseai.uk");
    await addButton.click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(accountsCopy.accounts.alreadyThere);
    expect(save.sent).toHaveLength(0);

    // Enter adds too: an account with no permissions, and the field empty again.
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
    await expect.element(log().nth(0)).toHaveTextContent('saveStaffAccount({"email":"lee@pauseai.uk"})');
  });
});
