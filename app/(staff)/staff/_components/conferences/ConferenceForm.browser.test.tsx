import { staffVocabulary } from "@/lib/staff-vocabulary";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import type { FormResult } from "@/lib/form-result";
import ConferenceForm, { type ConferenceSaveRefusal } from "./ConferenceForm";
import { exampleEditableConference, exampleEventChoices } from "./Conference.examples";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conferenceForm;
type Save = (form: FormData) => Promise<FormResult<ConferenceSaveRefusal>>;

async function renderForm(
  conference: Parameters<typeof ConferenceForm>[0]["conference"],
  save = vi.fn<Save>(async () => ({ ok: true })),
  events = exampleEventChoices,
) {
  await render(<ConferenceForm conference={conference} events={events} save={save} />);
  return save;
}

/** What the form sent: each field's values, in the order sent. */
function sent(save: ReturnType<typeof vi.fn<Save>>) {
  const form = save.mock.calls[0][0];
  return Object.fromEntries([...new Set(form.keys())].map((name) => [name, form.getAll(name)]));
}

const box = (name: string | RegExp) => page.getByRole("checkbox", { name });
const press = () => page.getByRole("button", { name: copy.save }).click();

describe("ConferenceForm", () => {
  it("suggests a new one's slug from its name, until staff type their own, and again once they empty it", async () => {
    await renderForm(null);
    await userEvent.fill(page.getByLabelText(copy.name), "PauseCon 2027!");
    await expect.element(page.getByRole("textbox", { name: staffVocabulary.publicUrl })).toHaveValue("pausecon-2027");
    await userEvent.fill(page.getByRole("textbox", { name: staffVocabulary.publicUrl }), "pausecon");
    await userEvent.fill(page.getByLabelText(copy.name), "PauseCon 2028");
    await expect.element(page.getByRole("textbox", { name: staffVocabulary.publicUrl })).toHaveValue("pausecon");
    // Emptied, it stays empty to type into, and the next change to the name fills it again.
    await userEvent.clear(page.getByRole("textbox", { name: staffVocabulary.publicUrl }));
    await expect.element(page.getByRole("textbox", { name: staffVocabulary.publicUrl })).toHaveValue("");
    await userEvent.fill(page.getByLabelText(copy.name), "PauseCon 2029");
    await expect.element(page.getByRole("textbox", { name: staffVocabulary.publicUrl })).toHaveValue("pausecon-2029");
  });

  it("offers the nights from the one before the first event ticked to the night of the last, once any is", async () => {
    await renderForm(null);
    await expect.element(page.getByText(copy.nightsNeedEvents)).toBeVisible();
    await box(/training and canvassing/).click();
    await expect.element(page.getByText(copy.nightsNeedEvents)).not.toBeInTheDocument();
    await expect.element(box("Friday 26 February")).toBeVisible();
    await expect.element(box("Saturday 27 February")).toBeVisible();
    await expect.element(box("Sunday 28 February")).not.toBeInTheDocument();
    await box(/special guest panel/).click();
    await expect.element(box("Sunday 28 February")).toBeVisible();
  });

  it("sends a new one's name, slug, events and nights, but no night its events no longer span", async () => {
    const save = await renderForm(null);
    await userEvent.fill(page.getByLabelText(copy.name), "PauseCon 2027");
    await box(/training and canvassing/).click();
    await box(/special guest panel/).click();
    await box("Friday 26 February").click();
    await box("Sunday 28 February").click();
    // Unticking the panel takes Sunday's night away, ticked as it was.
    await box(/special guest panel/).click();
    await press();
    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    expect(sent(save)).toEqual({
      name: ["PauseCon 2027"],
      slug: ["pausecon-2027"],
      events: ["evt-saturday"],
      nights: ["2027-02-26"],
    });
  });

  it("edits one with its events and nights ticked, its slug shown and sent as it is; a night unticked isn't sent", async () => {
    const save = await renderForm(exampleEditableConference);
    await expect.element(page.getByLabelText(copy.name)).toHaveValue("PauseCon 2027");
    await expect.element(page.getByRole("code")).toHaveTextContent("pausecon-2027");
    await expect.element(page.getByRole("textbox", { name: staffVocabulary.publicUrl })).not.toBeInTheDocument();
    await expect.element(box(/special guest panel/)).toBeChecked();
    await expect.element(box(/March Against AI Extinction/)).not.toBeChecked();
    await expect.element(box("Saturday 27 February")).toBeChecked();
    await expect.element(box("Sunday 28 February")).not.toBeChecked();
    await box("Saturday 27 February").click();
    await press();
    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    expect(sent(save)).toEqual({
      slug: ["pausecon-2027"],
      name: ["PauseCon 2027"],
      events: ["evt-saturday", "evt-sunday", "evt-panel"],
      nights: ["2027-02-26"],
    });
  });

  it("says why it wasn't saved, marking the box that's wrong, and keeps what was typed", async () => {
    const refuses = (reason: ConferenceSaveRefusal) => vi.fn<Save>(async () => ({ ok: false, reason }));
    const first = await render(
      <ConferenceForm conference={null} events={exampleEventChoices} save={refuses("no-name")} />,
    );
    await press();
    await expect.element(page.getByText(copy.refusals["no-name"])).toBeVisible();
    await expect.element(page.getByLabelText(copy.name)).toHaveAttribute("aria-invalid", "true");
    await first.unmount();
    await renderForm(null, refuses("slug-taken"));
    await userEvent.fill(page.getByLabelText(copy.name), "PauseCon 2027");
    await press();
    await expect.element(page.getByText(copy.refusals["slug-taken"])).toBeVisible();
    await expect
      .element(page.getByRole("textbox", { name: staffVocabulary.publicUrl }))
      .toHaveAttribute("aria-invalid", "true");
    await expect.element(page.getByLabelText(copy.name)).toHaveValue("PauseCon 2027");
  });

  it("says so when Luma has no events to come", async () => {
    await renderForm(null, undefined, []);
    await expect.element(page.getByText(copy.noEvents)).toBeVisible();
    await expect.element(page.getByText(copy.reminders)).toBeVisible();
  });
});
