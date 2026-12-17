import {
  hasPart,
  PAUSEAI_UK_ORGANISATION,
  postalCodeNameOf,
  ALLIANCE_ORGANISATION,
  type Organisation,
} from "@/lib/organisations";
import { staffPartAt } from "@/lib/staff-sections";
import { WITHOUT_EVENTS } from "@/tests/organisations";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { IMPORT_JOBS, jobSchedule, jobsOf, linksOf, NIGHTLY, type ImportJob } from "@/lib/import-runs";
import type { AnyImportRun } from "@/lib/import-run-types";

const SCHEDULE_ORDER = ["frequent", "quarter-hour", "hourly", "nightly", "monthly"];
import { staffTime } from "@/lib/staff-time";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { ImportJobPage, ImportOverview } from "./ImportJob";
import { ImportJobPageExample } from "./ImportJob.gallery.client";
import {
  exampleFailedRun,
  exampleCivicrmResult,
  exampleHeldImport,
  exampleImportResult,
  exampleLumaResult,
  exampleRun,
} from "./RunList.examples";
import type { RunJob } from "./JobActions";
import type { Decide } from "./Run";
import { press } from "@/tests/browser/staff";
import { politiciansCopy } from "../politicians/copy";
import { jobsCopy } from "./copy";
import { importRunsCopy } from "@/lib/import-runs-copy";
import { pressCopy } from "@/lib/press/copy";

const ran = exampleRun;

const failed = exampleFailedRun;

/** The time the overview is shown at. */
const NOW = new Date("2026-10-21T11:50:00Z");

/**
 * An organisation that runs two of the jobs: a chapter of PauseAI Global,
 * so CiviCRM's, with staff pages, so the tidying, and no Luma calendar.
 */
const FEW_JOBS: Organisation = { ...PAUSEAI_UK_ORGANISATION, parts: ["admin/scheduled-jobs"], lumaCalendar: null };

describe("ImportOverview", () => {
  it("shows only the jobs that run for the organisation, under the headings they have", async () => {
    await render(<ImportOverview waiting={[]} organisation={FEW_JOBS} newest={[]} running={[]} now={NOW} />);
    const headings = page.getByRole("heading", { level: 2 }).all();
    expect(headings.map((h) => h.element().textContent)).toEqual([jobsCopy.import.hourly, jobsCopy.import.nightly]);
    expect(page.getByRole("link").all()).toHaveLength(2);
    await expect.element(page.getByRole("link", { name: importRunsCopy.jobTitles["import-civicrm"] })).toBeVisible();
  });

  it("says on a job's card, in place of when it runs again, that it waits for its key, and on its page how it stands", async () => {
    const { unmount } = await render(
      <ImportOverview
        waiting={["import-luma"]}
        organisation={ALLIANCE_ORGANISATION}
        newest={[]}
        running={[]}
        now={NOW}
      />,
    );
    expect(page.getByText(jobsCopy.import.waitingForKey).all()).toHaveLength(1);
    await unmount();
    await render(
      <ImportJobPage
        waiting
        organisation={ALLIANCE_ORGANISATION}
        job="import-luma"
        runs={[]}
        run={vi.fn()}
        decide={vi.fn()}
        now={NOW}
      />,
    );
    // How it stands, in amber, whatever its last run did, and when it runs next.
    const state = page.getByText(jobsCopy.import.waitingForKey).element().closest("[data-tone]");
    expect(state?.getAttribute("data-tone")).toBe("amber");
    await expect.element(page.getByText(jobsCopy.import.nextRunWithKey)).toBeVisible();
  });

  it("says a job waiting for its key is running, while a staff member's run of it is going", async () => {
    await render(
      <ImportJobPage
        waiting
        running={press}
        organisation={ALLIANCE_ORGANISATION}
        job="import-luma"
        runs={[]}
        run={vi.fn()}
        decide={vi.fn()}
        now={NOW}
      />,
    );
    await expect.element(page.getByText(jobsCopy.runs.status.running).first()).toBeVisible();
    expect(page.getByText(jobsCopy.import.waitingForKey).all()).toHaveLength(0);
  });

  it("is a card per job, each a link to its page, with how its newest run ended, or that it never ran", async () => {
    // In the order of IMPORT_JOBS.
    const newest: (AnyImportRun | undefined)[] = [
      ran("import-luma", { ...exampleLumaResult, stoppedBy: "time" }, { at: new Date("2026-10-21T11:17:00Z") }),
      ran("import-civicrm", exampleCivicrmResult, { at: new Date("2026-10-21T11:49:00Z") }),
      ran("read-gmail", { accounts: [] }, { at: new Date("2026-10-21T11:20:00Z"), status: "unchanged" }),
      undefined,
      exampleHeldImport,
      ran("import-scottish-parliament", exampleImportResult, {
        at: new Date("2026-10-21T06:22:00Z"),
        status: "unchanged",
      }),
      undefined,
      undefined,
      failed("import-controlai", "No PDF linked", { at: new Date("2026-10-21T02:00:00Z") }),
      undefined,
      undefined,
    ];
    await render(
      <ImportOverview waiting={[]} organisation={PAUSEAI_UK_ORGANISATION} newest={newest} running={[]} now={NOW} />,
    );
    // A heading for each schedule, its jobs' cards under it.
    expect(
      page
        .getByRole("heading", { level: 2 })
        .all()
        .map((h) => h.element().textContent),
    ).toEqual([
      jobsCopy.import.frequent,
      jobsCopy.import["quarter-hour"],
      jobsCopy.import.hourly,
      jobsCopy.import.nightly,
    ]);
    const cards = [...document.querySelectorAll("section")];
    // Each ends with when it next runs, in London as the staff pages' times are: Luma's at 2 minutes past each five,
    // sending's at 3 past each quarter, Parliament's tomorrow morning; and not what it does, which its own page says.
    const words = jobsCopy.import;
    expect(cards[0].lastElementChild!.textContent).toBe(words.runsAgain(staffVocabulary.dueIn.minutes(2), "12:52"));
    expect(cards[2].lastElementChild!.textContent).toBe(words.runsAgain(staffVocabulary.dueIn.minutes(13), "13:03"));
    expect(cards[4].lastElementChild!.textContent).toBe(words.runsAgain(staffVocabulary.dueIn.hours(19), "07:21"));
    expect(cards[1].textContent).toContain(words.runsAgain(staffVocabulary.dueIn.minutes(5), "12:55"));
    expect(document.body.textContent).not.toContain(politiciansCopy.politicianImports.intros["import-parliament"].link);
    expect(cards.map((card) => card.querySelector("h3 a")!.getAttribute("href"))).toEqual([
      "/staff/admin/scheduled-jobs/luma",
      "/staff/admin/scheduled-jobs/gmail",
      "/staff/admin/scheduled-jobs/sending",
      "/staff/admin/scheduled-jobs/civicrm",
      "/staff/admin/scheduled-jobs/parliament",
      "/staff/admin/scheduled-jobs/scottish-parliament",
      "/staff/admin/scheduled-jobs/senedd",
      "/staff/admin/scheduled-jobs/ni-assembly",
      "/staff/admin/scheduled-jobs/controlai",
      "/staff/admin/scheduled-jobs/controlai-statement",
      "/staff/admin/scheduled-jobs/edm",
      "/staff/admin/scheduled-jobs/press",
      "/staff/admin/scheduled-jobs/tidying",
    ]);
    expect(cards.map((card) => card.querySelector("h3 a")!.textContent)).toEqual([
      importRunsCopy.jobTitles["import-luma"],
      importRunsCopy.jobTitles["read-gmail"],
      importRunsCopy.jobTitles["send-mailings"],
      importRunsCopy.jobTitles["import-civicrm"],
      importRunsCopy.jobTitles["import-parliament"],
      importRunsCopy.jobTitles["import-scottish-parliament"],
      importRunsCopy.jobTitles["import-senedd"],
      importRunsCopy.jobTitles["import-ni-assembly"],
      importRunsCopy.jobTitles["import-controlai"],
      importRunsCopy.jobTitles["import-controlai-statement"],
      importRunsCopy.jobTitles["import-edm"],
      importRunsCopy.jobTitles["import-press"],
      importRunsCopy.jobTitles["tidy-logs"],
    ]);
    // Under the name, its newest run on a line: how it ended, after a dot of its colour, when, and what it found.
    const status = (i: number) => cards[i].querySelector("h3")!.parentElement!.nextElementSibling!.firstElementChild!;
    const tone = (i: number) => status(i).querySelector("[data-tone]")?.getAttribute("data-tone");
    expect(status(0).textContent).toMatch(new RegExp(`^${jobsCopy.runs.status.incomplete}21 Oct 2026, 12:17.`));
    expect([0, 1, 3, 4, 5, 8].map(tone)).toEqual(["amber", "green", "green", "amber", "green", "red"]);
    expect(status(8).textContent).toContain(jobsCopy.runs.error("No PDF linked"));
    expect(tone(2)).toBeUndefined();
    expect(status(2).textContent).toBe(jobsCopy.import.never);
    expect(status(6).textContent).toBe(jobsCopy.import.never);
    expect(status(10).textContent).toBe(jobsCopy.import.never);
    expect(status(11).textContent).toBe(jobsCopy.import.never);
    // Its name alone: how often it runs is the heading over it, and when, its foot.
    expect(cards[0].querySelector("h3")!.textContent).toBe(importRunsCopy.jobTitles["import-luma"]);
    expect(cards[1].querySelector("h3")!.textContent).toBe(importRunsCopy.jobTitles["read-gmail"]);
    expect(cards.some((card) => card.querySelector("h3 [class*=tag]"))).toBe(false);
  });

  it("shows an applied run, and one that changed nothing, in green, one discarded plainly, and one going in blue", async () => {
    const applied = ran("import-parliament", exampleImportResult, { status: "applied" });
    const discarded = ran("import-parliament", exampleImportResult, { status: "discarded" });
    const unchanged = ran("import-luma", exampleLumaResult, { status: "unchanged" });
    const { rerender } = await render(
      <ImportOverview
        waiting={[]}
        organisation={PAUSEAI_UK_ORGANISATION}
        running={[]}
        newest={[unchanged, undefined, undefined, undefined, applied]}
        now={NOW}
      />,
    );
    const tone = (i: number) =>
      document.querySelectorAll("section")[i].querySelector("[data-tone], [class*=state]")!.getAttribute("data-tone");
    expect(tone(0)).toBe("green");
    expect(tone(4)).toBe("green");
    await rerender(
      <ImportOverview
        waiting={[]}
        organisation={PAUSEAI_UK_ORGANISATION}
        running={[]}
        newest={[undefined, undefined, undefined, undefined, discarded]}
        now={NOW}
      />,
    );
    expect(tone(4)).toBeNull();
    await rerender(
      <ImportOverview
        waiting={[]}
        organisation={PAUSEAI_UK_ORGANISATION}
        now={NOW}
        newest={[undefined, undefined, undefined, undefined, applied]}
        running={[undefined, undefined, undefined, undefined, press]}
      />,
    );
    expect(tone(4)).toBe("blue");
    expect(document.body.textContent).toContain(jobsCopy.runs.status.running);
    expect(document.body.textContent).toContain(staffTime(press.startedAt, PAUSEAI_UK_ORGANISATION));
  });
});

describe("ImportJobPage", () => {
  it("says when a run of it is going, a press or one of its schedule's", async () => {
    const props = { job: "import-parliament" as const, runs: [], run: vi.fn(), decide: vi.fn(), now: NOW };
    const { rerender } = await render(
      <ImportJobPage
        waiting={false}
        organisation={PAUSEAI_UK_ORGANISATION}
        {...props}
        running={{ ...press, startedBy: NIGHTLY }}
      />,
    );
    expect(document.body.textContent).toContain(
      jobsCopy.import.runningScheduled(staffTime(press.startedAt, PAUSEAI_UK_ORGANISATION)),
    );
    await rerender(<ImportJobPage waiting={false} organisation={PAUSEAI_UK_ORGANISATION} {...props} running={press} />);
    expect(document.body.textContent).toContain(
      jobsCopy.import.running(press.startedBy, staffTime(press.startedAt, PAUSEAI_UK_ORGANISATION)),
    );
    await rerender(<ImportJobPage waiting={false} organisation={PAUSEAI_UK_ORGANISATION} {...props} />);
    expect(document.body.textContent).not.toContain(press.startedBy);
  });

  it("can't be run again while a run of it is going", async () => {
    const props = { job: "import-parliament" as const, runs: [], run: vi.fn(), decide: vi.fn(), now: NOW };
    const button = page.getByRole("button", { name: politiciansCopy.politicianImports.importNow["import-parliament"] });
    const { rerender } = await render(
      <ImportJobPage waiting={false} organisation={PAUSEAI_UK_ORGANISATION} {...props} running={press} />,
    );
    await expect.element(button).toBeDisabled();
    await rerender(<ImportJobPage waiting={false} organisation={PAUSEAI_UK_ORGANISATION} {...props} />);
    await expect.element(button).toBeEnabled();
  });

  it("says what each job does, linking where it reads from", async () => {
    /** The paragraph under the title of `job`'s page. */
    const about = async (job: ImportJob) => {
      const { container } = await render(
        <ImportJobPage
          waiting={false}
          organisation={PAUSEAI_UK_ORGANISATION}
          job={job}
          runs={[]}
          run={vi.fn()}
          decide={vi.fn()}
          now={NOW}
        />,
      );
      return container.querySelector<HTMLParagraphElement>("[class*=subtitle]")!;
    };
    // In the overview's order, by schedule, as the checks below were written for its cards.
    const order = [...IMPORT_JOBS].sort(
      (x, y) => SCHEDULE_ORDER.indexOf(jobSchedule(x)) - SCHEDULE_ORDER.indexOf(jobSchedule(y)),
    );
    const cards: HTMLParagraphElement[] = [];
    for (const job of order) cards.push(await about(job));
    // Each body's import links its list and says what it holds.
    const link = (i: number) => cards[i].querySelector("a")!.getAttribute("href");
    expect(link(4)).toBe("https://data.parliament.uk/membersdataplatform/memberquery.aspx");
    expect(link(5)).toBe("https://data.parliament.scot/#/api-list/");
    expect(link(6)).toBe("https://business.senedd.wales/mgWebService.asmx");
    expect(link(7)).toBe("https://data.niassembly.gov.uk/members.asmx");
    expect(cards[4].textContent).toContain(politiciansCopy.politicianImports.held);
    expect(link(9)).toBe("https://controlai.org/statement");
    // ControlAI's imports link the ask they mark, the quotes around its name left out of the link.
    const askLinks = (i: number) =>
      [...cards[i].querySelectorAll("a")].slice(1).map((a) => [a.getAttribute("href"), a.textContent]);
    // A staff page in this tab, with no arrow; another site in a new one.
    const tabs = (i: number) => [...cards[i].querySelectorAll("a")].map((a) => [a.getAttribute("href"), a.target]);
    expect(tabs(8)).toEqual([
      ["https://controlai.org/uk-pm-letter", "_blank"],
      ["/staff/politicians/asks/controlai-letter", ""],
    ]);
    expect(askLinks(8)).toEqual([
      ["/staff/politicians/asks/controlai-letter", "ControlAI's letter to the Prime Minister"],
    ]);
    expect(askLinks(9)).toEqual([["/staff/politicians/asks/controlai-statement", "ControlAI's campaign statement"]]);
    expect(cards[9].textContent).toContain("“ControlAI's campaign statement”.");
    // The EDM's links the motion on Parliament's site, then its ask.
    expect(link(10)).toBe("https://edm.parliament.uk/early-day-motion/66900");
    expect(askLinks(10)).toEqual([["/staff/politicians/asks/superintelligence-edm", jobsCopy.edm.introThen.link]]);
    // CiviCRM's card links CiviCRM; Gmail's leads to where it's connected; the sending's to the campaigns' letters
    // and the mailings, the tidying's to the audit log, the mailings and the errors.
    expect(link(3)).toBe("https://crm.pauseai.info/");
    // The postal codes' card links GeoNames, which is the credit its data asks for.
    expect(link(13)).toBe("https://www.geonames.org/");
    // Its words call the codes what the organisation's country does.
    const postcodes = jobsCopy.postalCodes(postalCodeNameOf(PAUSEAI_UK_ORGANISATION));
    expect(cards[13].textContent).toBe(Object.values(postcodes.intro).join(""));
    expect(cards[13].textContent).toContain("every postcode in the country");
    expect(link(1)).toBe("/staff/me");
    expect([...cards[2].querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
      "/staff/supporters/campaigns",
      "/staff/politicians/mailings",
      "/staff/supporters/broadcasts",
    ]);
    expect(cards[2].textContent).toBe(
      [
        jobsCopy.sending.intro.before,
        jobsCopy.sending.intro.link,
        jobsCopy.sending.list.comma,
        jobsCopy.sending.introThen.link,
        jobsCopy.sending.list.and,
        jobsCopy.sending.introLast.link,
        jobsCopy.sending.list.end,
      ].join(""),
    );
    // The press survey's links the Press page, where its finds wait.
    expect([...cards[11].querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/staff/outreach/press"]);
    expect(cards[11].textContent).toBe(
      [pressCopy.job.intro.before, pressCopy.job.intro.link, pressCopy.job.intro.after].join(""),
    );
    expect([...cards[12].querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
      "/staff/admin/audit-log",
      "/staff/admin/errors",
    ]);
    expect(cards[12].textContent).toBe(
      [
        jobsCopy.tidying.intro.before,
        jobsCopy.tidying.intro.link,
        jobsCopy.tidying.intro.after,
        jobsCopy.tidying.list.and,
        jobsCopy.tidying.introLast.link,
        jobsCopy.tidying.introLast.after,
        jobsCopy.tidying.list.end,
      ].join(""),
    );
  });

  it("links a job's description only to the parts the organisation has, leaving out of a list what it hasn't", async () => {
    for (const organisation of [PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION]) {
      for (const job of jobsOf(organisation)) {
        const { container, unmount } = await render(
          <ImportJobPage
            waiting={false}
            organisation={organisation}
            job={job}
            runs={[]}
            run={vi.fn()}
            decide={vi.fn()}
            now={NOW}
          />,
        );
        const intro = container.querySelector<HTMLParagraphElement>("[class*=subtitle]")!;
        const staffLinks = [...intro.querySelectorAll("a")]
          .map((a) => a.getAttribute("href")!)
          .filter((href) => href.startsWith("/staff/"));
        // Each leads to a page the organisation has: one in a part of its staff pages, or Your account.
        const dead = staffLinks.filter((href) => href !== "/staff/me" && !hasPart(organisation, staffPartAt(href)!.id));
        expect(dead, `${organisation.name}, ${job}`).toEqual([]);
        await unmount();
      }
    }
    // Safe AI Alliance US runs the tidying, and has no mailings, so its list leaves their drafts out.
    const { container } = await render(
      <ImportJobPage
        waiting={false}
        organisation={ALLIANCE_ORGANISATION}
        job="tidy-logs"
        runs={[]}
        run={vi.fn()}
        decide={vi.fn()}
        now={NOW}
      />,
    );
    const intro = container.querySelector<HTMLParagraphElement>("[class*=subtitle]")!;
    expect([...intro.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
      "/staff/admin/audit-log",
      "/staff/admin/errors",
    ]);
    expect(intro.textContent).toBe(
      [
        jobsCopy.tidying.intro.before,
        jobsCopy.tidying.intro.link,
        jobsCopy.tidying.intro.after,
        jobsCopy.tidying.list.and,
        jobsCopy.tidying.introLast.link,
        jobsCopy.tidying.introLast.after,
        jobsCopy.tidying.list.end,
      ].join(""),
    );
  });

  it("says Safe AI Alliance US's sending sends its broadcasts, and its Gmail reading reads their replies, as it has no mailings", async () => {
    const intro = async (job: ImportJob, organisation: Organisation) => {
      const { container, unmount } = await render(
        <ImportJobPage
          waiting={false}
          organisation={organisation}
          job={job}
          runs={[]}
          run={vi.fn()}
          decide={vi.fn()}
          now={NOW}
        />,
      );
      const text = container.querySelector<HTMLParagraphElement>("[class*=subtitle]")!.textContent;
      await unmount();
      return text;
    };
    expect(await intro("send-mailings", ALLIANCE_ORGANISATION)).toBe(
      [jobsCopy.sending.intro.before, jobsCopy.sending.introLast.link, jobsCopy.sending.list.end].join(""),
    );
    expect(await intro("read-gmail", ALLIANCE_ORGANISATION)).toBe(
      Object.values(jobsCopy.gmailReading.introBroadcasts).join(""),
    );
    expect(await intro("read-gmail", PAUSEAI_UK_ORGANISATION)).toBe(
      Object.values(jobsCopy.gmailReading.intro).join(""),
    );
    // A job that isn't a list keeps the words of a place the organisation hasn't, unlinked.
    expect(await intro("import-edm", ALLIANCE_ORGANISATION)).toContain(jobsCopy.edm.introThen.link);
  });

  it("links each job's description to the places its declaration says, in order", async () => {
    // PauseAI UK has every part, so every link shows. Safe AI Alliance US runs the one job it doesn't.
    for (const job of IMPORT_JOBS) {
      const organisation = jobsOf(PAUSEAI_UK_ORGANISATION).includes(job)
        ? PAUSEAI_UK_ORGANISATION
        : { ...ALLIANCE_ORGANISATION, parts: "all" as const };
      const { container, unmount } = await render(
        <ImportJobPage
          waiting={false}
          organisation={organisation}
          job={job}
          runs={[]}
          run={vi.fn()}
          decide={vi.fn()}
          now={NOW}
        />,
      );
      const intro = container.querySelector<HTMLParagraphElement>("[class*=subtitle]")!;
      const places = [...intro.querySelectorAll("a")].map((a) => {
        const href = a.getAttribute("href")!;
        if (!href.startsWith("/staff/")) return "outside";
        return href === "/staff/me" ? "me" : staffPartAt(href)!.id;
      });
      expect(places, job).toEqual(linksOf(job));
      await unmount();
    }
  });

  it("links Luma's import to the organisation's own calendar, saying it tags events only where it has Events", async () => {
    const intro = async (organisation: Organisation) => {
      const { container } = await render(
        <ImportJobPage
          waiting={false}
          organisation={organisation}
          job="import-luma"
          runs={[]}
          run={vi.fn()}
          decide={vi.fn()}
          now={NOW}
        />,
      );
      return container.querySelector<HTMLParagraphElement>("[class*=subtitle]")!;
    };
    const uk = await intro(PAUSEAI_UK_ORGANISATION);
    expect(uk.querySelector("a")!.getAttribute("href")).toBe("https://luma.com/pauseai.uk");
    expect(uk.textContent).toContain(jobsCopy.luma.tags.trim());
    const alliance = await intro(WITHOUT_EVENTS);
    expect(alliance.querySelector("a")!.getAttribute("href")).toBe("https://luma.com/safeaialliance");
    expect(alliance.textContent).not.toContain(jobsCopy.luma.tags.trim());
  });

  it("names the job with its icon, says how it stands and when it runs, runs it, and lists every run by day", async () => {
    const run = vi.fn<RunJob>(async () => ({ ok: true }));
    const decide = vi.fn<Decide>(async () => ({ ok: true }));
    const runs: AnyImportRun[] = [
      exampleHeldImport,
      ran("import-parliament", exampleImportResult, {
        id: 1,
        at: new Date("2026-10-11T06:21:00Z"),
        status: "unchanged",
      }),
    ];
    const { rerender } = await render(
      <ImportJobPage
        waiting={false}
        organisation={PAUSEAI_UK_ORGANISATION}
        job="import-parliament"
        runs={runs}
        run={run}
        decide={decide}
        now={NOW}
      />,
    );
    const band = () => document.querySelector("h1")!.closest("[class*=band]")!;
    // The band's facts, each its label and value.
    const facts = () =>
      [...band().querySelectorAll("dt")].map((dt) => [dt.textContent, dt.nextElementSibling!.textContent]);
    const head = band();
    expect(page.getByRole("heading", { level: 1 }).element().textContent).toBe(
      importRunsCopy.jobTitles["import-parliament"],
    );
    await expect.element(page.getByRole("img", { name: jobsCopy.import.parliament })).toBeVisible();
    expect(head.querySelector("[class*=tag]")).toBeNull();
    // Under the title, what it does; then how it stands, when it last ran, when it runs again, tomorrow morning, and
    // how often.
    expect(head.textContent).toContain(politiciansCopy.politicianImports.intros["import-parliament"].link);
    expect(head.querySelector("dd [data-tone]")!.getAttribute("data-tone")).toBe("amber");
    const said = jobsCopy.import.facts;
    expect(facts()).toEqual([
      [said.now, jobsCopy.runs.status.held],
      [said.lastRun, staffTime(exampleHeldImport.at, PAUSEAI_UK_ORGANISATION)],
      [said.nextRun, jobsCopy.import.nextRunAt(staffVocabulary.dueIn.hours(19), "07:21")],
      [said.runs, jobsCopy.import.nightly],
    ]);
    // No strip under the band, with nothing running.
    expect(head.nextElementSibling?.querySelector("[data-strip]") ?? null).toBeNull();
    await page.getByRole("button", { name: politiciansCopy.politicianImports.importNow["import-parliament"] }).click();
    await vi.waitFor(() => expect(run).toHaveBeenCalledOnce());
    expect(
      page
        .getByRole("heading", { level: 2 })
        .all()
        .map((h) => h.element().textContent),
    ).toEqual(["13 Oct 2026", "11 Oct 2026"]);
    await page.getByRole("button", { name: politiciansCopy.politicianImports.apply }).click();
    await vi.waitFor(() =>
      expect(decide.mock.calls.map(([form]) => Object.fromEntries(form))).toEqual([
        { id: "4", job: "import-parliament", decision: "apply" },
      ]),
    );

    await rerender(
      <ImportJobPage
        waiting={false}
        organisation={PAUSEAI_UK_ORGANISATION}
        job="import-controlai-statement"
        runs={[]}
        run={run}
        decide={decide}
        now={NOW}
      />,
    );
    await expect.element(page.getByText(jobsCopy.import.never)).toBeVisible();
    // Never run: nothing to say of how it stands or when it last ran.
    expect(facts()).toEqual([
      [jobsCopy.import.facts.nextRun, jobsCopy.import.nextRunAt(staffVocabulary.dueIn.hours(19), "07:26")],
      [jobsCopy.import.facts.runs, jobsCopy.import.nightly],
    ]);
    await expect.element(page.getByRole("img", { name: jobsCopy.import.controlai })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: jobsCopy.controlAiStatement.intro.link }))
      .toHaveAttribute("target", "_blank");
  });

  it("logs a press of the job's button, in its examples: with runs, with one going, and never run", async () => {
    const { rerender } = await render(<ImportJobPageExample />);
    await page.getByRole("button", { name: politiciansCopy.politicianImports.importNow["import-parliament"] }).click();
    await expect
      .element(page.getByRole("list", { name: "Event log" }).getByRole("listitem"))
      .toHaveTextContent("run({})");
    await rerender(<ImportJobPageExample running="jo@pauseai.uk" />);
    await expect.element(page.getByText(/^Running, started by jo@pauseai\.uk/)).toBeVisible();
    await rerender(<ImportJobPageExample never />);
    await expect.element(page.getByText(jobsCopy.import.never)).toBeVisible();
  });
});
