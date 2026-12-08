import { beforeEach, expect, it, vi } from "vitest";
import { query } from "@/lib/server/db.server";
import { createSavedFilter } from "@/lib/server/saved-filters.server";
import { createSession } from "@/lib/accounts/auth.server";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { expectForbidden, expectRedirect, requestCookies } from "@/tests/next-headers";
import { deleteFilter, renameFilter, saveFilter, updateFilter } from "./saved-filter-actions";
import { openSavedList } from "@/lib/server/saved-lists.server";
import { eventsSavedList } from "./_components/events/saved-list.server";
import { SAVED } from "./saved-lists";

vi.mock("next/headers", () => import("@/tests/next-headers"));
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));

const JO = "jo@pauseai.uk";

/** What a list's URL means for its saved filters, as its page asks. */
const savedOf = async (...asked: Parameters<typeof openSavedList>) => (await openSavedList(...asked)).saved;

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.append(name, value);
  return data;
}

const filters = async () =>
  query<{ id: number; list: string; name: string; params: object; created_by: string }>(
    "SELECT id::int AS id, list, name, params, created_by FROM saved_filters ORDER BY id",
  );

describeWithDatabase("the saved filters' Server Actions", () => {
  useTestDatabase();

  beforeEach(async () => {
    requestCookies.clear();
    revalidatePath.mockClear();
    await addRow("staff_accounts", {
      email: JO,
      permissions: ["supporters", "politicians", "outreach", "admin/scheduled-jobs"],
      added_by: "admin@pauseai.uk",
    });
    requestCookies.set("staff_session", await createSession(JO));
  });

  it("change nothing without a session", async () => {
    requestCookies.clear();
    const id = await createSavedFilter(SAVED.events, "One", {}, JO);
    for (const action of [saveFilter, updateFilter, renameFilter, deleteFilter]) {
      expect(await expectRedirect(() => action(form({ list: "events", id: String(id), name: "New" })))).toContain(
        "/staff/login",
      );
    }
    expect(await filters()).toMatchObject([{ id, name: "One" }]);
  });

  it("needs Supporters for that list, but not the others", async () => {
    const id = await createSavedFilter(SAVED.supporters, "Theirs", {}, JO);
    await query("UPDATE staff_accounts SET permissions = '{politicians,outreach}' WHERE email = $1", [JO]);
    const attempt = { list: "supporters", id: String(id), name: "New", back: "/staff/supporters/people?q=x" };
    for (const action of [saveFilter, updateFilter, renameFilter, deleteFilter]) {
      await expectForbidden(() => action(form(attempt)));
    }
    expect(await filters()).toMatchObject([{ id, name: "Theirs" }]);
    await expectRedirect(() => saveFilter(form({ list: "events", name: "Mine", back: "/staff/outreach/events?q=x" })));
    expect(await filters()).toHaveLength(2);
  });

  it("throw on a form without its list or its filter's ID, which the form fills in itself", async () => {
    const id = String(await createSavedFilter(SAVED.events, "One", {}, JO));
    await expect(saveFilter(form({ list: "mailings", name: "New" }))).rejects.toThrow("without its list");
    await expect(renameFilter(form({ name: "New", id }))).rejects.toThrow("without its list");
    await expect(updateFilter(form({ id }))).rejects.toThrow("without its list");
    await expect(deleteFilter(form({ id }))).rejects.toThrow("without its list");
    await expect(renameFilter(form({ list: "events", name: "New" }))).rejects.toThrow(`"id" isn't a row's ID`);
    await expect(updateFilter(form({ list: "events", id: "one" }))).rejects.toThrow(`"id" isn't a row's ID`);
    await expect(deleteFilter(form({ list: "events", id: "0" }))).rejects.toThrow(`"id" isn't a row's ID`);
    expect(await filters()).toMatchObject([{ name: "One" }]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("refuse a name that's blank, saying so", async () => {
    const id = String(await createSavedFilter(SAVED.events, "One", {}, JO));
    expect(await saveFilter(form({ list: "events", name: "  " }))).toEqual({ ok: false, reason: "blank" });
    expect(await renameFilter(form({ list: "events", id, name: " \n " }))).toEqual({ ok: false, reason: "blank" });
    expect(await filters()).toMatchObject([{ name: "One" }]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("say a filter has gone, to rename or update, and show the list without it", async () => {
    const id = String(await createSavedFilter(SAVED.events, "One", {}, JO));
    await query("DELETE FROM saved_filters");
    expect(await renameFilter(form({ list: "events", id, name: "Two" }))).toEqual({ ok: false, reason: "gone" });
    expect(await updateFilter(form({ list: "events", id, back: "/staff/outreach/events?tag=Stall" }))).toEqual({
      ok: false,
      reason: "gone",
    });
    expect(revalidatePath).toHaveBeenCalledTimes(2);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("take deleting a filter that's gone already as done", async () => {
    const id = String(await createSavedFilter(SAVED.events, "One", {}, JO));
    await query("DELETE FROM saved_filters");
    expect(await expectRedirect(() => deleteFilter(form({ list: "events", id })))).toBe("/staff/outreach/events");
  });

  it("save what the page has on, loaded, keeping who a mailing's for, not its page", async () => {
    const back = "/staff/politicians/people?party=Labour&party=Green&sort=name&page=3&mailing=12&pasted=Jo";
    const to = await expectRedirect(() => saveFilter(form({ list: "politicians", name: "Labour\n  or Green", back })));
    const [saved] = await filters();
    expect(saved).toMatchObject({
      list: "politicians",
      name: "Labour or Green",
      params: { party: ["Labour", "Green"], sort: "name" },
      created_by: JO,
    });
    expect(to).toBe(
      `/staff/politicians/people?party=Labour&party=Green&sort=name&mailing=12&pasted=Jo&saved=${saved.id}`,
    );
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("go back only to the list's own page", async () => {
    for (const back of ["https://example.com/", "/staff/supporters/people?q=secret", "/staff/events-more"]) {
      const to = await expectRedirect(() => saveFilter(form({ list: "events", name: "One", back })));
      expect(to).toMatch(/^\/staff\/outreach\/events\?saved=\d+$/);
    }
    expect((await filters()).map((one) => one.params)).toEqual([{}, {}, {}]);
    await expectRedirect(() => saveFilter(form({ list: "events", name: "No back" })));
    expect(await filters()).toHaveLength(4);
  });

  it("update a filter with what the page has on, staying loaded", async () => {
    const id = await createSavedFilter(SAVED.events, "One", { tag: "Talk" }, JO);
    const to = await expectRedirect(() =>
      updateFilter(form({ list: "events", id: String(id), back: `/staff/outreach/events?tag=Stall&saved=${id}` })),
    );
    expect(to).toBe(`/staff/outreach/events?tag=Stall&saved=${id}`);
    expect((await savedOf(eventsSavedList, { saved: String(id), tag: "Stall" })).loaded?.edited).toBe(false);
  });

  it("update nothing that isn't that list's", async () => {
    const id = await createSavedFilter(SAVED.supporters, "One", { q: "x" }, JO);
    const result = await updateFilter(
      form({ list: "events", id: String(id), back: "/staff/outreach/events?tag=Stall" }),
    );
    expect(result).toEqual({ ok: false, reason: "gone" });
    expect(await filters()).toMatchObject([{ params: { q: "x" } }]);
  });

  it("rename a filter, staying on the page", async () => {
    const id = await createSavedFilter(SAVED.events, "One", {}, JO);
    expect(await renameFilter(form({ list: "events", id: String(id), name: " Two " }))).toEqual({ ok: true });
    expect(await filters()).toMatchObject([{ name: "Two" }]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("delete a filter and go back to the page", async () => {
    const id = await createSavedFilter(SAVED.events, "One", {}, JO);
    const back = `/staff/outreach/events?tag=Talk&page=2&saved=${id}`;
    expect(await expectRedirect(() => deleteFilter(form({ list: "events", id: String(id), back })))).toBe(back);
    expect(await filters()).toEqual([]);
  });
});
