import { OrganisationProvider } from "@/components/layout/Organisation";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { longDay } from "@/lib/calendar-days";
import {
  MAX_SIGNUP_FILE_BYTES,
  type SignupKind,
  type SignupPlan,
  type SignupUploadInput,
} from "@/lib/supporters/signup-csv";
import { refused } from "@/lib/form-result";
import { staffDate, staffTime } from "@/lib/staff-time";
import {
  exampleSignupPlan,
  exampleSignupUpload,
  exampleSignupUploadPeople,
  exampleWhatsappPlan,
  exampleWhatsappUpload,
} from "./SignupUpload.examples";
import { eventHref } from "@/lib/staff-sections";
import SignupUploadForm from "./SignupUploadForm";
import SignupUploadPreview, { SignupPlanView, type SignupUploadActions } from "./SignupUploadPreview";
import SignupUploadResult, { SignupUploadHead, SignupUploadsList } from "./SignupUploadResult";
import { SignupUploadHelpExample } from "./SignupUploadHelp.gallery.client";
import { SignupColumnNames } from "./SignupUploadHelp";
import { SignupPlanViewExample, SignupUploadPreviewExample } from "./SignupUploadPreview.gallery.client";
import { supportersCopy } from "./copy";
import { takeReported } from "@/tests/browser/reported";

const { push, refresh } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push, refresh }),
}));

const copy = supportersCopy.signupUpload;
const words = copy.preview;
const EVENTS = [
  { id: "evt-1", name: "The march", startAt: new Date("2099-11-21T12:00:00Z"), url: "https://luma.com/the-march" },
];
const CSV = "Name,Email,March,Colour,Mailing list\nJo,jo@example.com,Y,red,Y\n";
/** PauseAI UK's kinds of upload. */
const KINDS: SignupKind[] = ["paper", "whatsapp", "bulk"];

const fileInput = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;

/** Chooses a file as the input would. */
async function choose(file: File) {
  const transfer = new DataTransfer();
  transfer.items.add(file);
  const input = fileInput();
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

const csvFile = (text: string, name = "f.csv") => new File([text], name, { type: "text/csv" });

/** What the preview's Server Action answers for a plan. */
const planned = (plan: SignupPlan) => ({ ok: true as const, plan });

const kindButton = (kind: SignupKind) => page.getByRole("radio", { name: copy.kind[kind] });

/** The form with paper sign-ups picked, its actions answering with the example plan, and what they were asked. */
async function showForm() {
  const preview = vi.fn(async (input: SignupUploadInput) => planned({ ...exampleSignupPlan, input }));
  const finish = vi.fn(async () => ({ ok: true as const, uploadId: 9 }));
  const view = await render(
    <SignupUploadForm kinds={KINDS} events={EVENTS} today="2026-10-31" actions={{ preview, finish }} />,
  );
  await kindButton("paper").click();
  return { view, preview, finish };
}

const note = () => page.getByRole("textbox", { name: copy.form.note }).fill("Camden");
/** Finds the march by typing in the event search, and picks it. */
async function event() {
  await page.getByRole("searchbox", { name: copy.form.findEvent }).fill("march");
  await page.getByRole("button", { name: /The march/ }).click();
}
const importButton = () => page.getByRole("button", { name: /^Import \d+ people/ });

describe("SignupUploadForm", () => {
  it("asks what's being imported first, with nothing picked and no other step", async () => {
    await render(
      <SignupUploadForm
        kinds={KINDS}
        events={EVENTS}
        today="2026-10-31"
        actions={{ preview: vi.fn(), finish: vi.fn() }}
      />,
    );
    await expect.element(kindButton("paper")).toHaveAttribute("aria-checked", "false");
    await expect.element(kindButton("whatsapp")).toHaveAttribute("aria-checked", "false");
    await expect.element(kindButton("bulk")).toHaveAttribute("aria-checked", "false");
    expect(
      page
        .getByRole("heading", { level: 2 })
        .all()
        .map((heading) => heading.element().textContent),
    ).toEqual([`1${copy.kind.label}`]);
  });

  it("shows its five steps in order before a file, the event greyed out, and what stops the import", async () => {
    await showForm();
    const titles = page
      .getByRole("heading", { level: 2 })
      .all()
      .map((heading) => heading.element().textContent);
    expect(titles).toEqual([
      `1${copy.kind.label}`,
      `2${copy.form.formsTitle}`,
      `3${copy.steps.file}`,
      copy.help.title,
      `4${copy.form.eventTitle}`,
      `5${copy.steps.check}`,
    ]);
    await expect.element(page.getByText("Name, Phone, Postcode and Town columns (optional)")).toBeVisible();
    await expect.element(page.getByText(words.needsFile)).toBeVisible();
    await expect.element(page.getByRole("combobox", { name: copy.form.eventColumn })).toBeDisabled();
    await expect.element(page.getByRole("searchbox", { name: copy.form.findEvent })).toBeDisabled();
    await expect.element(importButton()).toBeDisabled();
    await expect.element(page.getByText(words.blockers.file)).toBeVisible();
    await expect.element(page.getByText(words.blockers.note)).toBeVisible();
  });

  it("opens every column name in a section of its own, and closes it", async () => {
    await showForm();
    await page.getByRole("button", { name: copy.help.more }).click();
    await expect.element(page.getByRole("heading", { name: copy.help.more })).toBeVisible();
    await expect.element(page.getByText(copy.help.postcodeValues.GB)).toBeVisible();
    await page.getByRole("button", { name: copy.help.less }).click();
    expect(page.getByRole("heading", { name: copy.help.more }).elements()).toEqual([]);
  });

  it("previews a file without a note, but imports only with one", async () => {
    const { view, preview, finish } = await showForm();
    await view;
    await choose(csvFile(CSV));
    await expect.element(page.getByRole("heading", { name: /f\.csv/ })).toBeVisible();
    await expect.element(page.getByText(copy.drop.read(1, 5))).toBeVisible();
    await expect.element(page.getByRole("cell", { name: "Colour" })).toBeVisible();
    await expect.poll(() => preview.mock.calls.length).toBeGreaterThan(0);
    await expect.element(importButton()).toBeDisabled();
    expect(page.getByText(words.blockers.file).elements()).toEqual([]);
    await note();
    await expect.element(importButton()).toBeEnabled();
    expect(preview).toHaveBeenLastCalledWith({
      kind: "paper",
      csv: CSV,
      filename: "f.csv",
      eventId: null,
      eventColumn: null,
      signedOn: "2026-10-31",
      note: "Camden",
    });
    await importButton().click();
    await expect.poll(() => push.mock.calls.at(-1)).toEqual(["/staff/supporters/import-sign-ups/previous/9"]);
    expect(finish).toHaveBeenCalled();
  });

  it("takes the column first, then the event, and lets the event go again", async () => {
    const { view, preview } = await showForm();
    await view;
    await choose(csvFile("Name,Email,March,Stall\nJo,jo@example.com,Y,Y\n"));
    await note();
    await page.getByRole("combobox", { name: copy.form.eventColumn }).selectOptions("Stall");
    await expect.element(page.getByRole("cell", { name: copy.columns.event, exact: true })).toBeVisible();
    await expect.element(page.getByText(words.blockers.event)).toBeVisible();
    await expect.element(importButton()).toBeDisabled();
    await event();
    await expect.poll(() => preview.mock.lastCall?.[0]).toMatchObject({ eventId: "evt-1", eventColumn: "Stall" });
    await expect
      .element(page.getByRole("link", { name: /The march/ }))
      .toHaveAttribute("href", "https://luma.com/the-march");
    await expect.element(importButton()).toBeEnabled();
    await page.getByRole("button", { name: copy.form.removeEvent }).click();
    await expect.element(page.getByText(words.blockers.event)).toBeVisible();
    await page.getByRole("combobox", { name: copy.form.eventColumn }).selectOptions(copy.form.noColumn);
    await expect.poll(() => preview.mock.lastCall?.[0]).toMatchObject({ eventId: null, eventColumn: null });
    await page.getByRole("button", { name: copy.drop.another }).click();
    await expect.element(page.getByText(words.needsFile)).toBeVisible();
  });

  it("says when a file has no column to link an event to", async () => {
    await showForm();
    await choose(csvFile("Name,Email\nJo,jo@example.com\n"));
    await expect.element(page.getByText(copy.form.noEventColumn)).toBeVisible();
    await expect.element(page.getByRole("combobox", { name: copy.form.eventColumn })).toBeDisabled();
  });

  it("says why it can't read a file", async () => {
    await showForm();
    await choose(csvFile(""));
    await expect.element(page.getByText(copy.refused.empty)).toBeVisible();
    await choose(csvFile("Comment\nHello\n"));
    await expect.element(page.getByText(copy.refused.missing(copy.help.fields.email.label, "Comment"))).toBeVisible();
    await choose(csvFile("Name,Email,E-mail\na,b,c\n"));
    await expect
      .element(page.getByText(copy.refused.clash(copy.help.fields.email.label, "Email, E-mail")))
      .toBeVisible();
  });

  it("refuses a spreadsheet's own file and one too big, and the next good file clears it", async () => {
    await showForm();
    await choose(new File(["PK"], "list.XLSX"));
    await expect.element(page.getByText(copy.drop.notCsv("list.XLSX"))).toBeVisible();
    await choose(csvFile("x".repeat(MAX_SIGNUP_FILE_BYTES + 1)));
    await expect.element(page.getByText(copy.drop.tooBig)).toBeVisible();
    await choose(csvFile(CSV));
    await expect.element(page.getByRole("heading", { name: /f\.csv/ })).toBeVisible();
    expect(page.getByText(copy.drop.tooBig).elements()).toEqual([]);
  });

  it("takes a file dropped on the box, lit while one's over it, and ignores a drop of nothing", async () => {
    await showForm();
    const box = fileInput().closest("label")!;
    const plain = box.className;
    const transfer = new DataTransfer();
    box.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    await expect.poll(() => box.className).not.toBe(plain);
    box.dispatchEvent(new DragEvent("dragleave", { bubbles: true }));
    await expect.poll(() => box.className).toBe(plain);
    box.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    await expect.element(page.getByText(words.needsFile)).toBeVisible();
    transfer.items.add(csvFile(CSV, "dropped.csv"));
    box.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    await expect.element(page.getByRole("heading", { name: /dropped\.csv/ })).toBeVisible();
  });

  it("does nothing when choosing a file is cancelled", async () => {
    await showForm();
    fileInput().dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect.element(page.getByText(words.needsFile)).toBeVisible();
  });

  it("sets the date from the calendar", async () => {
    const { view, preview } = await showForm();
    await view;
    await choose(csvFile(CSV));
    await page.getByRole("button", { name: copy.form.signedOn }).click();
    await page.getByRole("button", { name: new RegExp(`^${longDay("2026-10-30", "en-GB")}`) }).click();
    await expect.poll(() => preview.mock.lastCall?.[0].signedOn).toBe("2026-10-30");
  });
});

describe("SignupPlanView", () => {
  it("shows everyone, held back first, then one pile, with the download where it belongs", async () => {
    await render(<SignupPlanView plan={exampleSignupPlan} />);
    await expect.element(page.getByText(words.summary.event("PauseAI London March", 1))).toBeVisible();
    await expect.element(page.getByText(words.summary.held(2))).toBeVisible();
    const lines = () =>
      page
        .getByRole("row")
        .all()
        .slice(1)
        .map((row) => row.element().textContent);
    // Everyone, those held back first, as they're what needs doing.
    expect(lines()).toHaveLength(6);
    expect(lines()[0]).toContain("Ruth Bell");
    expect(lines()[0]).toContain(words.happens.notImported);
    expect(lines()[0]).toContain(words.problems["same-email"]);
    expect(lines()[1]).toContain(words.unread("Maybe", "March"));
    const said = words.happens;
    expect(lines()[2]).toContain(`${said.register}${said.mailing}`);
    expect(lines()[3]).toContain(`${said.known.email}${said.going}`);
    expect(lines()[3]).toContain("07700 900123");
    expect(lines()[4]).toContain(`${said.known.mobile}${said.mailing}${said.phone}`);
    expect(lines()[5]).toContain(said.alreadyImported);
  });

  it("has what it needs to say with no event, note or anyone held back", async () => {
    const plan: SignupPlan = {
      ...exampleSignupPlan,
      eventName: null,
      input: { ...exampleSignupPlan.input, note: "  " },
      rows: exampleSignupPlan.rows.filter((row) => row.pile === "none"),
    };
    await render(<SignupPlanView plan={plan} />);
    expect(page.getByText(/registered for/).elements()).toEqual([]);
    expect(page.getByText(/won't be imported/).elements()).toEqual([]);
  });
});

describe("SignupUploadPreview", () => {
  const input = exampleSignupPlan.input;
  const button = () => page.getByRole("button", { name: words.importNow(3, 1) });
  const show = (actions: Partial<SignupUploadActions>, of: typeof input | null = input, blockers: string[] = []) =>
    render(
      <SignupUploadPreview
        step={5}
        input={of}
        blockers={blockers}
        preview={actions.preview ?? (async () => planned(exampleSignupPlan))}
        finish={actions.finish ?? vi.fn()}
      />,
    );

  it("says a file is needed, with nothing to import, before there's one", async () => {
    const preview = vi.fn();
    await show({ preview }, null, [words.blockers.file]);
    await expect.element(page.getByText(words.needsFile)).toBeVisible();
    await expect.element(page.getByRole("button", { name: words.importOnly(0) })).toBeDisabled();
    await expect.element(page.getByText(words.blockers.file)).toBeVisible();
    expect(preview).not.toHaveBeenCalled();
  });

  it("shows nothing to import, with no button, when a file has nothing new", async () => {
    const done = { ...exampleSignupPlan, rows: exampleSignupPlan.rows.filter((row) => row.pile === "done") };
    await show({ preview: async () => planned(done) });
    await expect.element(page.getByText(words.nothing)).toBeVisible();
    expect(page.getByRole("button", { name: /^Import \d+ people/ }).elements()).toEqual([]);
  });

  it("says it's working, then shows what the server says, and imports it", async () => {
    let answer!: (plan: SignupPlan) => void;
    const preview = vi.fn(
      () => new Promise<ReturnType<typeof planned>>((resolve) => (answer = (plan) => resolve(planned(plan)))),
    );
    const finish = vi.fn(async () => ({ ok: true as const, uploadId: 7 }));
    await show({ preview, finish });
    await expect.element(page.getByRole("status")).toHaveTextContent(words.loading);
    await expect.poll(() => preview.mock.calls.length).toBe(1);
    answer(exampleSignupPlan);
    await button().click();
    await expect.poll(() => push.mock.calls.at(-1)).toEqual(["/staff/supporters/import-sign-ups/previous/7"]);
    expect(finish).toHaveBeenCalledWith(input, exampleSignupPlan.signature);
  });

  it("keeps the last preview, but not to import, while a change is worked out", async () => {
    const view = await show({});
    await expect.element(button()).toBeEnabled();
    await view.rerender(
      <SignupUploadPreview
        step={5}
        input={{ ...input, note: "Changed" }}
        blockers={[]}
        preview={async () => planned(exampleSignupPlan)}
        finish={vi.fn()}
      />,
    );
    await expect.element(page.getByRole("status")).toHaveTextContent(words.loading);
    await expect.element(button()).toBeDisabled();
    await expect.element(button()).toBeEnabled();
  });

  it("shows what would happen now, if things changed", async () => {
    const changed = { ...exampleSignupPlan, rows: exampleSignupPlan.rows.slice(1) };
    await show({ finish: async () => ({ ok: false, reason: "changed", plan: changed }) });
    await button().click();
    await expect.element(page.getByText(words.changed)).toBeVisible();
    await expect.element(page.getByRole("button", { name: words.importNow(2, 0) })).toBeVisible();
  });

  it("keeps saying things changed when the preview runs again, until something else is chosen", async () => {
    const changed = { ...exampleSignupPlan, rows: exampleSignupPlan.rows.slice(1) };
    const finish = async () => ({ ok: false as const, reason: "changed" as const, plan: changed });
    const view = await show({ finish });
    await button().click();
    await expect.element(page.getByText(words.changed)).toBeVisible();
    // The page refreshed after the import: new actions, the same file.
    const again = vi.fn(async () => planned(changed));
    await view.rerender(<SignupUploadPreview step={4} input={input} blockers={[]} preview={again} finish={finish} />);
    await expect.poll(() => again.mock.calls.length).toBe(1);
    await expect.element(page.getByText(words.changed)).toBeVisible();
    // Another file.
    const other = { ...input, filename: "other.csv" };
    await view.rerender(<SignupUploadPreview step={4} input={other} blockers={[]} preview={again} finish={finish} />);
    await expect.poll(() => again.mock.calls.length).toBe(2);
    await expect.element(page.getByText(words.changed)).not.toBeInTheDocument();
  });

  it("says when the file can't go in, on previewing or importing", async () => {
    const view = await show({ preview: async () => refused("bad-choice") });
    await expect.element(page.getByText(copy.refused.badChoice)).toBeVisible();
    await view.unmount();
    await show({ finish: async () => refused("bad-choice") });
    await button().click();
    await expect.element(page.getByText(copy.refused.badChoice)).toBeVisible();
  });

  it("says when it fails, on previewing or importing", async () => {
    const down = async () => {
      throw new Error("down");
    };
    const view = await show({ preview: down });
    await expect.element(page.getByText(words.failed)).toBeVisible();
    expect(takeReported()).toHaveLength(1);
    await view.unmount();
    const failing = await show({ finish: down });
    await button().click();
    await expect.element(page.getByText(words.failed)).toBeVisible();
    expect(takeReported()).toHaveLength(1);
    // The preview stays under it, to try again; something else chosen, it's no longer said.
    await expect.element(button()).toBeEnabled();
    await failing.rerender(
      <SignupUploadPreview
        step={5}
        input={{ ...input, note: "Changed" }}
        blockers={[]}
        preview={async () => planned(exampleSignupPlan)}
        finish={down}
      />,
    );
    await expect.element(page.getByText(words.failed)).not.toBeInTheDocument();
    await expect.element(button()).toBeEnabled();
  });

  it("doesn't take an answer that comes after it's gone", async () => {
    for (const preview of [
      () =>
        new Promise<ReturnType<typeof planned>>((resolve) =>
          setTimeout(() => resolve(planned(exampleSignupPlan)), 500),
        ),
      () => new Promise<ReturnType<typeof planned>>((_, reject) => setTimeout(() => reject(new Error("down")), 500)),
    ]) {
      const view = await show({ preview });
      await new Promise((resolve) => setTimeout(resolve, 450));
      await view.unmount();
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
    expect(page.getByText(words.failed).elements()).toEqual([]);
    // Though not said, what the browser threw is still told to the site.
    expect(takeReported()).toHaveLength(1);
  });

  it("leaves the site untold of a failed preview that the server threw, as the server has kept it", async () => {
    await show({ preview: async () => Promise.reject(Object.assign(new Error("server"), { digest: "1234" })) });
    await expect.element(page.getByText(words.failed)).toBeVisible();
    expect(takeReported()).toEqual([]);
  });
});

describe("SignupUploadHead", () => {
  const facts = () => page.getByRole("banner").element().querySelector("p")!.textContent;
  const always = [
    copy.result.summary(exampleSignupUpload.imported, exampleSignupUpload.heldBack),
    copy.result.by(exampleSignupUpload.uploadedBy, staffTime(exampleSignupUpload.uploadedAt, PAUSEAI_UK_ORGANISATION)),
    copy.result.signedOn(staffDate(new Date(exampleSignupUpload.signedOn), PAUSEAI_UK_ORGANISATION)),
  ];

  it("titles the page with the file, and says under it what came of it, its event and where it was collected", async () => {
    await render(<SignupUploadHead organisation={PAUSEAI_UK_ORGANISATION} upload={exampleSignupUpload} />);
    await expect
      .element(page.getByRole("heading", { level: 1 }))
      .toHaveTextContent(copy.result.title(exampleSignupUpload.filename));
    expect(facts()).toBe(
      [
        ...always,
        `${copy.result.event} ${exampleSignupUpload.eventName}`,
        copy.result.note(exampleSignupUpload.note!),
      ].join(" · "),
    );
    await expect
      .element(page.getByRole("link", { name: new RegExp(exampleSignupUpload.eventName!) }))
      .toHaveAttribute("href", eventHref(exampleSignupUpload.eventId!));
  });

  it("leaves out an event or a note it hasn't", async () => {
    await render(
      <SignupUploadHead
        organisation={PAUSEAI_UK_ORGANISATION}
        upload={{ ...exampleSignupUpload, eventName: null, note: null }}
      />,
    );
    expect(facts()).toBe(always.join(" · "));
  });
});

describe("SignupUploadResult", () => {
  it("shows what became of each person, a link for those with a supporter", async () => {
    await render(<SignupUploadResult organisation={PAUSEAI_UK_ORGANISATION} upload={exampleSignupUploadPeople} />);
    await expect
      .element(page.getByRole("link", { name: "Person 1" }))
      .toHaveAttribute("href", "/staff/supporters/people/1");
    expect(page.getByRole("link", { name: "Person 3" }).elements()).toEqual([]);
    const said = copy.preview.happens;
    const luma = copy.result.luma;
    const lines = page
      .getByRole("row")
      .all()
      .slice(1)
      .map((row) => row.element().lastElementChild!.textContent);
    expect(lines).toEqual([
      `${luma.added}${said.mailing}${said.phone}`,
      `${said.known.email}${luma.skipped}${said.mailing}`,
      `${said.alreadyImported}${luma.failed}`,
      `${said.known.mobile}${said.going}${said.mailing}`,
      said.mailing,
    ]);
  });

  it("while Luma's being read, says so by a spinner, and asks for the page again every few seconds", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      const shown = await render(
        <SignupUploadResult
          organisation={PAUSEAI_UK_ORGANISATION}
          upload={{ ...exampleSignupUploadPeople, lumaReading: true }}
        />,
      );
      await expect.element(page.getByRole("status")).toHaveTextContent(copy.result.lumaReading);
      refresh.mockClear();
      vi.advanceTimersByTime(10000);
      expect(refresh).toHaveBeenCalledTimes(2);
      await shown.unmount();
      vi.advanceTimersByTime(10000);
      expect(refresh).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("titles the page with the file's name", () => {
    expect(copy.result.title("flyering.csv")).toContain("flyering.csv");
  });

  it("says so when everyone's gone, with no event or note", async () => {
    await render(
      <SignupUploadResult
        organisation={PAUSEAI_UK_ORGANISATION}
        upload={{ ...exampleSignupUpload, eventName: null, note: null, people: [], lumaReading: false }}
      />,
    );
    await expect.element(page.getByText(copy.result.none)).toBeVisible();
  });
});

describe("SignupUploadsList", () => {
  it("lists each upload under its month or year, by its note or else its file, with this year's date short", async () => {
    await render(
      <SignupUploadsList
        organisation={PAUSEAI_UK_ORGANISATION}
        now="2026-11-07T12:00:00Z"
        uploads={[
          exampleSignupUpload,
          { ...exampleSignupUpload, id: 2, signedOn: "2025-06-14", note: null, eventName: null },
        ]}
      />,
    );
    await expect.element(page.getByRole("heading", { name: "October 2026" })).toBeVisible();
    await expect.element(page.getByRole("heading", { name: "2025" })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "Flyering at Camden Town" }))
      .toHaveAttribute("href", "/staff/supporters/import-sign-ups/previous/1");
    await expect.element(page.getByText("31 Oct", { exact: true })).toBeVisible();
    await expect.element(page.getByText("14 Jun 2025")).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: /PauseAI London March/ }))
      .toHaveAttribute("href", eventHref("evt-example"));
    await expect
      .element(page.getByRole("link", { name: "flyering.csv" }))
      .toHaveAttribute("href", "/staff/supporters/import-sign-ups/previous/2");
  });

  it("says there are none before the first", async () => {
    await render(<SignupUploadsList organisation={PAUSEAI_UK_ORGANISATION} now="2026-11-07T12:00:00Z" uploads={[]} />);
    await expect.element(page.getByText(copy.uploads.none)).toBeVisible();
  });
});

describe("the upload's examples in the gallery", () => {
  it("opens and closes every column name under what the file needs", async () => {
    await render(<SignupUploadHelpExample />);
    const help = supportersCopy.signupUpload.help;
    await page.getByRole("button", { name: help.more }).click();
    await expect.element(page.getByText(help.postcodeValues.GB)).toBeVisible();
    await page.getByRole("button", { name: help.less }).click();
    expect(page.getByText(help.postcodeValues.GB).elements()).toEqual([]);
  });

  it("previews and imports an upload, going to what it did", async () => {
    await render(<SignupPlanViewExample />);
    await render(<SignupUploadPreviewExample />);
    const importNow = page.getByRole("button", { name: supportersCopy.signupUpload.preview.importNow(3, 1) });
    await expect.element(importNow).toBeEnabled();
    await importNow.click();
    await expect.poll(() => push.mock.calls.at(-1)).toEqual(["/staff/supporters/import-sign-ups/previous/6"]);
  });
});

describe("a WhatsApp group's upload", () => {
  const said = copy.preview.happens;

  it("asks for the group's name in place of the date and note, with no event, and sends it", async () => {
    const { preview } = await showForm();
    await kindButton("whatsapp").click();
    await expect.element(kindButton("whatsapp")).toHaveAttribute("aria-checked", "true");
    const titles = () =>
      page
        .getByRole("heading", { level: 2 })
        .all()
        .map((heading) => heading.element().textContent);
    expect(titles()).toEqual([
      `1${copy.kind.label}`,
      `2${copy.form.groupTitle}`,
      `3${copy.steps.file}`,
      copy.help.title,
      `4${copy.steps.check}`,
    ]);
    await expect.element(page.getByText(copy.help.short.whatsapp[0])).toBeVisible();
    await expect.element(page.getByText(words.blockers.group)).toBeVisible();
    await choose(csvFile("Name,Phone,Email\nJo,07700900123,jo@example.com\n"));
    await expect.element(page.getByRole("cell", { name: copy.columns.ignored })).toBeVisible();
    await page.getByRole("textbox", { name: copy.form.group }).fill("Oxford group");
    await expect
      .poll(() => preview.mock.calls.at(-1)?.[0])
      .toEqual({
        kind: "whatsapp",
        csv: "Name,Phone,Email\nJo,07700900123,jo@example.com\n",
        filename: "f.csv",
        eventId: null,
        eventColumn: null,
        signedOn: "2026-10-31",
        note: "Oxford group",
      });
  });

  it("clears the file and a column chosen before when the other kind's chosen, keeping the note", async () => {
    await showForm();
    await choose(csvFile(CSV));
    await page.getByRole("combobox", { name: copy.form.eventColumn }).selectOptions("March");
    await page.getByRole("textbox", { name: copy.form.note }).fill("Leeds market");
    await kindButton("whatsapp").click();
    await expect.element(page.getByText(copy.drop.title)).toBeVisible();
    await expect.element(page.getByRole("textbox", { name: copy.form.group })).toHaveValue("Leeds market");
    await kindButton("paper").click();
    await expect.element(page.getByText(copy.drop.title)).toBeVisible();
    await expect.element(page.getByRole("combobox", { name: copy.form.eventColumn })).toHaveValue("");
  });

  it("clears a file it couldn't read when the other kind's chosen", async () => {
    await showForm();
    await kindButton("whatsapp").click();
    await choose(csvFile(CSV));
    await expect.element(page.getByText(/no Phone column/)).toBeVisible();
    await kindButton("paper").click();
    await expect.element(page.getByText(/no Phone column/)).not.toBeInTheDocument();
  });

  it("previews each member by name and number, with what will happen", async () => {
    await render(<SignupPlanView plan={exampleWhatsappPlan} />);
    await expect.element(page.getByRole("table")).toBeVisible();
    expect([...document.querySelectorAll("thead th")].map((cell) => cell.textContent)).toEqual([
      words.table.row,
      copy.help.fields.name.label,
      copy.help.fields.phone.label,
      copy.help.fields.town.label,
      words.table.happens,
    ]);
    const lines = page
      .getByRole("row")
      .all()
      .slice(1)
      .map((row) => row.element().lastElementChild!.textContent);
    expect(lines).toEqual([
      `${said.notImported}${words.problems.erased}`,
      said.texts,
      `${said.known.mobile}${said.texts}`,
      said.alreadyImported,
    ]);
  });

  it("leaves out the town's column for a file, or an upload, that gives no town", async () => {
    const headings = () => [...document.querySelectorAll("thead th")].map((cell) => cell.textContent);
    const town = copy.help.fields.town.label;
    const plan = await render(
      <SignupPlanView
        plan={{ ...exampleWhatsappPlan, rows: exampleWhatsappPlan.rows.map((row) => ({ ...row, city: null })) }}
      />,
    );
    await expect.element(page.getByRole("table")).toBeVisible();
    expect(headings()).not.toContain(town);
    await plan.unmount();
    const upload = {
      ...exampleWhatsappUpload,
      people: exampleWhatsappUpload.people.map((p) => ({ ...p, city: null })),
    };
    const { rerender } = await render(<SignupUploadResult organisation={PAUSEAI_UK_ORGANISATION} upload={upload} />);
    await expect.element(page.getByRole("table")).toBeVisible();
    expect(headings()).not.toContain(town);
    await rerender(<SignupUploadResult organisation={PAUSEAI_UK_ORGANISATION} upload={exampleWhatsappUpload} />);
    expect(headings()).toContain(town);
  });

  it("lists a group's columns, the phone needed", async () => {
    const { rerender } = await render(<SignupColumnNames kind="whatsapp" organisation={PAUSEAI_UK_ORGANISATION} />);
    expect(
      page
        .getByRole("row")
        .all()
        .slice(1)
        .map((row) => [row.element().firstElementChild!.textContent, Boolean(row.element().querySelector("span"))]),
    ).toEqual([
      [copy.help.whatsappFields.name.label, false],
      [copy.help.whatsappFields.phone.label, true],
      [copy.help.fields.town.label, false],
    ]);
    // Where a town is found with its state, the file can have a column for it, named as the country names it.
    await rerender(<SignupColumnNames kind="whatsapp" organisation={ALLIANCE_ORGANISATION} />);
    const state = page.getByRole("row", { name: /^State/ });
    await expect.element(state).toBeVisible();
    expect(state.element().lastElementChild!.textContent).toBe(copy.help.stateValues);
  });

  it("titles a group's upload with its name, and shows each member with newsletter texts", async () => {
    await render(
      <>
        <SignupUploadHead organisation={PAUSEAI_UK_ORGANISATION} upload={exampleWhatsappUpload} />
        <SignupUploadResult organisation={PAUSEAI_UK_ORGANISATION} upload={exampleWhatsappUpload} />
      </>,
    );
    expect(page.getByRole("banner").element().querySelector("p")!.textContent).toBe(
      [
        copy.result.summary(2, 1),
        copy.result.by(
          exampleWhatsappUpload.uploadedBy,
          staffTime(exampleWhatsappUpload.uploadedAt, PAUSEAI_UK_ORGANISATION),
        ),
        copy.result.group("PauseAI UK Oxford"),
      ].join(" · "),
    );
    await expect
      .element(page.getByRole("link", { name: supportersCopy.supporters.noName }))
      .toHaveAttribute("href", "/staff/supporters/people/6");
    const lines = page
      .getByRole("row")
      .all()
      .slice(1)
      .map((row) => row.element().lastElementChild!.textContent);
    expect(lines).toEqual([said.texts, `${said.known.mobile}${said.texts}`]);
  });

  it("says each upload's kind in the list", async () => {
    await render(
      <SignupUploadsList
        organisation={PAUSEAI_UK_ORGANISATION}
        now="2026-11-20T12:00:00Z"
        uploads={[exampleWhatsappUpload, exampleSignupUpload]}
      />,
    );
    await expect.element(page.getByText(new RegExp(`^${copy.kind.whatsapp} · oxford-group\\.csv`))).toBeVisible();
    await expect
      .element(page.getByText(new RegExp(`^${copy.kind.paper} · ${exampleSignupUpload.filename}`)))
      .toBeVisible();
  });
});

describe("a bulk upload", () => {
  const said = copy.preview.happens;
  const titles = () =>
    page
      .getByRole("heading", { level: 2 })
      .all()
      .map((heading) => heading.element().textContent);
  const bulkPlan: SignupPlan = { ...exampleSignupPlan, input: { ...exampleSignupPlan.input, kind: "bulk" } };

  it("with only bulk uploads to offer, has it chosen already, in its own words, at Safe AI Alliance US", async () => {
    const preview = vi.fn(async (input: SignupUploadInput) => planned({ ...bulkPlan, input }));
    await render(
      <OrganisationProvider organisation={ALLIANCE_ORGANISATION}>
        <SignupUploadForm kinds={["bulk"]} events={EVENTS} today="2026-12-14" actions={{ preview, finish: vi.fn() }} />
      </OrganisationProvider>,
    );
    await expect.element(kindButton("bulk")).toHaveAttribute("aria-checked", "true");
    expect(page.getByRole("radio").elements()).toHaveLength(1);
    expect(titles()).toEqual([
      `1${copy.kind.label}`,
      `2${copy.form.bulk.formsTitle}`,
      `3${copy.steps.file}`,
      copy.help.title,
      `4${copy.steps.check}`,
    ]);
    // No date to give, as its people are dated the day it's uploaded.
    expect(page.getByText(copy.form.signedOn).elements()).toEqual([]);
    // The columns it takes, as the US names a postal code and a region, and no phone or event.
    expect(page.getByText(/column for an event/).elements()).toEqual([]);
    await expect.element(page.getByText("Name, ZIP code, Town and State columns (optional)")).toBeVisible();
    await expect.element(page.getByText(words.blockers.bulk)).toBeVisible();
    await choose(csvFile("Email,ZIP,State,State \nsam@example.com,02139,Massachusetts,MA\n"));
    await expect.element(page.getByText(copy.refused.clash("State", "State, State"))).toBeVisible();
    await choose(csvFile("Email,ZIP\nsam@example.com,02139\n"));
    await expect.element(page.getByRole("cell", { name: "ZIP code" })).toBeVisible();
    await page.getByRole("textbox", { name: copy.form.bulk.note }).fill("Sign-ups from pauseai.info");
    await expect
      .poll(() => preview.mock.calls.at(-1)?.[0])
      .toMatchObject({ kind: "bulk", signedOn: "2026-12-14", note: "Sign-ups from pauseai.info" });
  });

  it("names the postal code as the country does in what the file needs", async () => {
    await render(<SignupUploadHelpExample kind="bulk" alliance />);
    await expect.element(page.getByText("Name, ZIP code, Town and State columns (optional)")).toBeVisible();
    await page.getByRole("button", { name: copy.help.more }).click();
    await expect.element(page.getByRole("row", { name: /^ZIP code/ })).toBeVisible();
    await expect.element(page.getByText(copy.help.postcodeValues.US)).toBeVisible();
    expect(page.getByRole("row", { name: new RegExp(`^${copy.help.event.label}`) }).elements()).toEqual([]);
  });

  it("previews each person with email updates, with no phone column and a ZIP code's named as such", async () => {
    await render(
      <OrganisationProvider organisation={ALLIANCE_ORGANISATION}>
        <SignupPlanView plan={bulkPlan} />
      </OrganisationProvider>,
    );
    await expect.element(page.getByRole("table")).toBeInTheDocument();
    const headings = [...document.querySelectorAll("thead th")].map((cell) => cell.textContent);
    expect(headings).toContain("ZIP code");
    expect(headings).not.toContain(copy.help.fields.phone.label);
    const lines = page
      .getByRole("row")
      .all()
      .slice(1)
      .map((row) => row.element().lastElementChild!.textContent);
    expect(lines[4]).toContain(said.mailing);
    expect(lines[4]).not.toContain(said.phone);
  });

  it("warns of a ZIP code it couldn't read, which the row goes in without, showing what it said, after those held back", async () => {
    const ben = bulkPlan.rows.findIndex((row) => row.pile === "none");
    const rows = bulkPlan.rows.map((row, i) =>
      i === ben ? { ...row, warnings: [{ kind: "bad-postcode" as const }], given: { postcode: "12" } } : row,
    );
    await render(
      <OrganisationProvider organisation={ALLIANCE_ORGANISATION}>
        <SignupPlanView plan={{ ...bulkPlan, rows }} />
      </OrganisationProvider>,
    );
    await expect.element(page.getByText(words.warnings["bad-postcode"]("ZIP code"))).toBeInTheDocument();
    expect(page.getByText(/^Ignoring bad ZIP code$/).elements()).toHaveLength(1);
    const lines = page
      .getByRole("row")
      .all()
      .slice(1)
      .map((row) => row.element().textContent!);
    expect(lines.map((line) => line.includes(said.notImported))).toEqual([true, true, false, false, false, false]);
    expect(lines[2]).toContain(rows[ben].name);
    expect(lines[2]).toContain("12");
  });

  it("shows a held-back row's bad email and number as the file had them", async () => {
    const plan: SignupPlan = {
      ...exampleSignupPlan,
      rows: [
        { ...exampleSignupPlan.rows[0], pile: "held", problem: { kind: "bad-email" }, email: "jo@example" },
        {
          ...exampleSignupPlan.rows[1],
          pile: "held",
          problem: { kind: "bad-phone" },
          phone: null,
          given: { phone: "0770 bad" },
        },
      ],
    };
    await render(<SignupPlanView plan={plan} />);
    await expect.element(page.getByText("jo@example", { exact: true })).toBeInTheDocument();
    await expect.element(page.getByText("0770 bad", { exact: true })).toBeInTheDocument();
  });

  it("heads its upload with its description and no date, and shows each person with email updates alone", async () => {
    const upload = { ...exampleSignupUploadPeople, kind: "bulk" as const, eventName: null, eventId: null };
    await render(
      <>
        <SignupUploadHead organisation={PAUSEAI_UK_ORGANISATION} upload={upload} />
        <SignupUploadResult organisation={PAUSEAI_UK_ORGANISATION} upload={upload} />
      </>,
    );
    expect(page.getByRole("banner").element().querySelector("p")!.textContent).toBe(
      [
        copy.result.summary(upload.imported, upload.heldBack),
        copy.result.by(upload.uploadedBy, staffTime(upload.uploadedAt, PAUSEAI_UK_ORGANISATION)),
        copy.result.bulk.note(upload.note!),
      ].join(" · "),
    );
    const lines = page
      .getByRole("row")
      .all()
      .slice(1)
      .map((row) => row.element().lastElementChild!.textContent);
    expect(lines.some((line) => line.includes(said.phone))).toBe(false);
    expect(lines.some((line) => line.includes(said.mailing))).toBe(true);
    expect([...document.querySelectorAll("thead th")].map((cell) => cell.textContent)).not.toContain(
      copy.result.columns.phone,
    );
  });
});
