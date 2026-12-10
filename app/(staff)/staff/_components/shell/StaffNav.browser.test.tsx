import { staffVocabulary } from "@/lib/staff-vocabulary";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { OrganisationProvider } from "@/components/layout/Organisation";
import { TREATY_ORGANISATION } from "@/lib/organisations";
import StaffNav, { staffPageAt } from "./StaffNav";
import StaffPage from "../ui/StaffPage";
import { navigation } from "@/tests/browser/navigation";
import { accountsCopy } from "../accounts/copy";
import { shellCopy } from "./copy";
import { tipOf } from "@/tests/browser/tip";

describe("StaffNav", () => {
  it("is just the title on the login page", async () => {
    await render(<StaffNav />);
    await expect.element(page.getByText(staffVocabulary.siteTitle("PauseAI"))).toBeVisible();
    await expect.element(page.getByRole("navigation")).not.toBeInTheDocument();
    await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();
  });

  it("shows a picture of the organisation's name where it has one, then Staff, the mark standing by for a folded sidebar", async () => {
    await render(
      <OrganisationProvider organisation={TREATY_ORGANISATION}>
        <StaffNav email="jo@pauseai.uk" permissions={["supporters/people"]} current="supporters/people" />
      </OrganisationProvider>,
    );
    await expect
      .element(page.getByRole("navigation", { name: staffVocabulary.siteTitle("AI Treaty Now") }))
      .toBeVisible();
    const home = page.getByRole("link", { name: `AI Treaty Now ${staffVocabulary.staff}` });
    await expect.element(home).toHaveAttribute("href", "/staff");
    const [wordmark, mark] = [...home.element().querySelectorAll("img")];
    expect(wordmark.getAttribute("src")).toContain("AI-Treaty-Now-Wordmark.svg");
    expect(getComputedStyle(wordmark).display).not.toBe("none");
    expect(mark.getAttribute("src")).toContain("AI-Treaty-Now-Mark.svg");
    expect(getComputedStyle(mark).display).toBe("none");
  });

  it("groups the parts by section, marks the current one but keeps it a link, says who's logged in, and logs out with a POST", async () => {
    await render(
      <StaffNav
        email="jo@pauseai.uk"
        permissions={["admin", "outreach", "politicians", "supporters"]}
        current="politicians/people"
      />,
    );
    // The title is the way home, except at home.
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.siteTitle("PauseAI") }))
      .toHaveAttribute("href", "/staff");
    // The sidebar is for wider screens than the test's, so it's read from the DOM.
    const nav = document.querySelector("nav")!;
    expect(nav.querySelector(`a[href="/staff/me"]`)!.textContent).toBe("jo@pauseai.uk");
    // Home leads the list, a link like the rest.
    expect(nav.querySelector('a[href="/staff"][class*=page]')!.textContent).toBe(shellCopy.nav.home);
    const current = nav.querySelector('a[aria-current="page"]')!;
    expect(current.textContent).toBe(shellCopy.nav.parts["politicians/people"]);
    expect(current.getAttribute("href")).toBe("/staff/politicians/people");
    expect(nav.querySelector('a[href="/staff/admin/scheduled-jobs"]')!.textContent).toBe(
      shellCopy.nav.parts["admin/scheduled-jobs"],
    );
    expect(nav.querySelector('a[href="/staff/admin/accounts"]')!.textContent).toBe(
      shellCopy.nav.parts["admin/accounts"],
    );
    expect(nav.querySelector('a[href="/staff/politicians/addresses-to-fix"]')!.textContent).toBe(
      shellCopy.nav.parts["politicians/addresses-to-fix"],
    );
    // An admin opens every part.
    expect([...nav.querySelectorAll("h2")].map((h) => h.textContent).slice(0, 4)).toEqual(
      (["supporters", "politicians", "outreach", "admin"] as const).map((id) => shellCopy.nav.sections[id]),
    );
    // On a phone, a dropdown instead: the current page, with the groups, the email and the way out under it once opened.
    const menu = page.getByRole("group");
    expect((menu.element() as HTMLDetailsElement).open).toBe(false);
    await menu.getByText(shellCopy.nav.parts["politicians/people"], { exact: true }).first().click();
    await expect
      .element(menu.getByRole("link", { name: shellCopy.nav.parts["admin/scheduled-jobs"] }))
      .toHaveAttribute("href", "/staff/admin/scheduled-jobs");
    await expect.element(menu.getByRole("link", { name: shellCopy.nav.parts["admin/scheduled-jobs"] })).toBeVisible();
    await expect.element(menu.getByText("jo@pauseai.uk", { exact: false })).toBeVisible();
    const form = menu.getByRole("button", { name: shellCopy.nav.logout }).element().closest("form")!;
    expect(form.getAttribute("method")).toBe("post");
    expect(form.getAttribute("action")).toBe("/staff/api/logout");
    // The wider screen's sidebar has its own.
    expect(document.querySelectorAll('form[action="/staff/api/logout"]')).toHaveLength(2);
    // Pressed, it's marked for the line along the top till the login page comes; sent into a frame here, so this page stays.
    const frame = document.createElement("iframe");
    frame.name = "elsewhere";
    document.body.append(frame);
    form.target = "elsewhere";
    const logOut = menu.getByRole("button", { name: shellCopy.nav.logout });
    await logOut.click();
    await expect.element(logOut).toHaveAttribute("data-pending", "true");
    frame.remove();
  });

  it("shows the admin section with only Scheduled jobs to someone with only it ticked there, and at home the title isn't a link", async () => {
    await render(
      <StaffNav
        email="jo@pauseai.uk"
        permissions={["politicians", "outreach", "admin/scheduled-jobs"]}
        current="home"
      />,
    );
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.siteTitle("PauseAI") }))
      .not.toBeInTheDocument();
    const nav = document.querySelector("nav")!;
    expect(nav.querySelector('a[href="/staff/admin/accounts"]')).toBeNull();
    expect(nav.querySelector('a[href="/staff/admin/audit-log"]')).toBeNull();
    expect(nav.querySelector('a[href="/staff/admin/scheduled-jobs"]')).not.toBeNull();
    expect(nav.querySelector("summary")!.textContent).toBe(shellCopy.nav.home);
  });

  it("keeps a long address on one line in the sidebar, cut short, with the whole of it in its tip", async () => {
    await page.viewport(1280, 800);
    await render(
      <StaffPage nav={<StaffNav email="samuel.whitlock@pauseai.uk" permissions={["outreach"]} current="home" />}>
        <p>The page</p>
      </StaffPage>,
    );
    const link = document.querySelector<HTMLElement>('nav a[href="/staff/me"]')!;
    const label = link.querySelector<HTMLElement>("span")!;
    // One line of the sidebar's text, where a break at the @ would make two.
    expect(label.getBoundingClientRect().height).toBeLessThan(30);
    expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
    expect(tipOf(link)).toBe("samuel.whitlock@pauseai.uk");
  });

  it("links your address to your own page, marked when you're on it, there and in the phone's menu", async () => {
    const { rerender } = await render(
      <StaffNav
        email="jo@pauseai.uk"
        permissions={["politicians", "outreach", "admin/scheduled-jobs"]}
        current="home"
      />,
    );
    const links = () => [...document.querySelectorAll('a[href="/staff/me"]')];
    expect(links().map((a) => [a.textContent, tipOf(a), a.getAttribute("aria-current")])).toEqual([
      ["jo@pauseai.uk", "jo@pauseai.uk", null],
      ["jo@pauseai.uk", "jo@pauseai.uk", null],
    ]);
    await rerender(
      <StaffNav email="jo@pauseai.uk" permissions={["politicians", "outreach", "admin/scheduled-jobs"]} current="me" />,
    );
    expect(links()[0].getAttribute("aria-current")).toBe("page");
    expect(document.querySelector("summary")!.textContent).toBe(accountsCopy.me.title);
  });

  it("shows the Supporters section, Campaigns in it, to someone with Supporters ticked", async () => {
    await render(
      <StaffNav
        email="jo@pauseai.uk"
        permissions={["supporters", "politicians", "outreach", "admin/scheduled-jobs"]}
        current="supporters/campaigns"
      />,
    );
    const nav = document.querySelector("nav")!;
    const supporters = [...nav.querySelectorAll("section")].find(
      (section) => section.querySelector("h2")?.textContent === shellCopy.nav.sections.supporters,
    )!;
    expect([...supporters.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
      "/staff/supporters/people",
      "/staff/supporters/campaigns",
      "/staff/supporters/broadcasts",
      "/staff/supporters/blocked-addresses",
      "/staff/supporters/import-sign-ups",
      "/staff/supporters/waiting-room",
    ]);
  });
});

describe("StaffNav on a phone", () => {
  it("keeps the page's name beside the title, on two lines there when there's no room for it on one", async () => {
    // In a box of a width, as the bar is in the page's margins.
    const nav = (width: number) => (
      <div style={{ width }}>
        <StaffNav
          email="jo@pauseai.uk"
          permissions={["politicians", "outreach", "admin/scheduled-jobs"]}
          current="politicians/addresses-to-fix"
        />
      </div>
    );
    const title = () => document.querySelector("nav a[href='/staff']")!.getBoundingClientRect();
    const name = () => document.querySelector("summary")!.getBoundingClientRect();
    await page.viewport(414, 896);
    const { rerender } = await render(nav(380));
    expect(document.querySelector("summary")!.textContent).toBe(shellCopy.nav.parts["politicians/addresses-to-fix"]);
    const oneLine = name().height;
    expect(name().left).toBeGreaterThan(title().right);
    // Too narrow for the name beside the title: it wraps where it is, not under the title.
    await rerender(nav(270));
    expect(name().height).toBeGreaterThan(oneLine);
    expect(name().left).toBeGreaterThanOrEqual(title().right);
    expect(name().top).toBeLessThan(title().bottom);
    expect(Math.round(name().right)).toBeLessThanOrEqual(Math.round(title().left) + 270);
  });
});

describe("StaffNav in the signed-in pages' layout", () => {
  it("marks the page the URL is, or is under, and closes the phone's menu when the page changes", async () => {
    navigation.pathname = "/staff/supporters/people/3/letters";
    const nav = () => (
      <StaffNav email="jo@pauseai.uk" permissions={["supporters", "politicians", "outreach", "admin/scheduled-jobs"]} />
    );
    const { rerender } = await render(nav());
    const current = () => document.querySelector('nav a[aria-current="page"]')?.textContent;
    expect(current()).toBe(shellCopy.nav.parts["supporters/people"]);
    const menu = () => page.getByRole("group").element() as HTMLDetailsElement;
    await page.getByRole("group").getByText(shellCopy.nav.parts["supporters/people"], { exact: true }).first().click();
    expect(menu().open).toBe(true);
    navigation.pathname = "/staff/supporters/campaigns/letters/7";
    await rerender(nav());
    expect(current()).toBe(shellCopy.nav.parts["supporters/campaigns"]);
    expect(menu().open).toBe(false);
  });

  it("marks home at /staff and your own page at yours", async () => {
    expect(staffPageAt("/staff")).toBe("home");
    expect(staffPageAt("/staff/me")).toBe("me");
    expect(staffPageAt("/staff/politicians/addresses-to-fix")).toBe("politicians/addresses-to-fix");
    expect(staffPageAt("/staff/login")).toBeUndefined();
  });
});

describe("StaffNav's marks", () => {
  it("has all emails in the menu, under Politicians", async () => {
    await render(<StaffNav email="jo@pauseai.uk" permissions={["politicians", "outreach", "admin/scheduled-jobs"]} />);
    expect(document.querySelector('nav a[href="/staff/politicians/correspondence"]')?.textContent).toContain(
      shellCopy.nav.parts["politicians/correspondence"],
    );
    // Without supporters, the Supporters section has no part to show, so it hides.
    expect(document.querySelector('nav a[href="/staff/supporters/people"]')).toBeNull();
  });

  it("marks new pages in the navigation", async () => {
    await render(
      <StaffNav
        email="jo@pauseai.uk"
        permissions={["supporters", "politicians", "outreach", "admin/scheduled-jobs"]}
        fresh={["supporters/campaigns"]}
      />,
    );
    const tagged = [...document.querySelectorAll("nav a")].filter((a) => a.textContent?.endsWith(shellCopy.nav.newTag));
    expect(tagged.map((a) => a.getAttribute("href"))).toContain("/staff/supporters/campaigns");
    expect(tagged.map((a) => a.getAttribute("href"))).not.toContain("/staff/supporters/people");
  });

  it("counts what waits beside each page: theirs in orange, then others' after a plus in grey, or grey alone; theirs again in the phone's bar", async () => {
    await render(
      <StaffNav
        email="jo@pauseai.uk"
        permissions={["politicians", "outreach", "admin/scheduled-jobs"]}
        current="politicians/mailings"
        waiting={{
          "politicians/mailings": { yours: 3, others: 2 },
          "politicians/addresses-to-fix": { yours: 0, others: 1 },
          "supporters/broadcasts": { yours: 5, others: 0 },
        }}
      />,
    );
    const nav = document.querySelector("nav")!;
    const mailings = nav.querySelector('a[href="/staff/politicians/mailings"]')!;
    expect(
      [...mailings.querySelectorAll("[role=img]")].map((pill) => [
        pill.textContent,
        pill.getAttribute("aria-label"),
        pill.getAttribute("data-tone"),
      ]),
    ).toEqual([
      ["3", shellCopy.nav.waiting.yours(3), "orange"],
      ["+2", shellCopy.nav.waiting.others(2), "grey"],
    ]);
    const addresses = nav.querySelector('a[href="/staff/politicians/addresses-to-fix"]')!;
    expect(
      [...addresses.querySelectorAll("[role=img]")].map((pill) => [pill.textContent, pill.getAttribute("data-tone")]),
    ).toEqual([["1", "grey"]]);
    // Broadcasts isn't theirs to see, so its 5 aren't counted in the bar's 3.
    const bar = nav.querySelector("summary")!;
    expect([...bar.querySelectorAll("[role=img]")].map((pill) => pill.textContent)).toEqual(["3"]);
  });

  it("counts what waits on their own page beside their address, and in the phone's bar", async () => {
    await render(
      <StaffNav
        email="jo@pauseai.uk"
        permissions={["politicians", "outreach", "admin/scheduled-jobs"]}
        current="me"
        waiting={{ me: { yours: 1, others: 0 } }}
      />,
    );
    const me = document.querySelector('nav a[href="/staff/me"]')!;
    expect([...me.querySelectorAll("[role=img]")].map((pill) => pill.textContent)).toEqual(["1"]);
    expect([...document.querySelectorAll("nav summary [role=img]")].map((pill) => pill.textContent)).toEqual(["1"]);
  });

  it("counts nothing in the phone's bar when nothing waiting is theirs", async () => {
    await render(
      <StaffNav
        email="jo@pauseai.uk"
        permissions={["politicians", "outreach", "admin/scheduled-jobs"]}
        current="politicians/mailings"
        waiting={{ "politicians/mailings": { yours: 0, others: 2 } }}
      />,
    );
    expect(document.querySelector("nav summary [role=img]")).toBeNull();
  });
});
