import { expect, it, vi } from "vitest";
import { emailProblems } from "@/lib/email/copy";
import type { MailingDoc } from "@/lib/mailings/doc";
import { addFollower, EVENT_WORDS } from "@/tests/broadcast-fixtures";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql } from "@/tests/build";
import { createBroadcastDraft } from "./new-draft.server";
import { filledTemplate, paramName, templateText } from "./whatsapp-template";
import { metaName, templateParams, textResult, textSent, textsLeftToday } from "./whatsapp-texts.server";

/** Words with both fields, each twice. */
const BOTH: MailingDoc = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Hi " },
        { type: "field", attrs: { field: "firstName" } },
        { type: "text", text: " (" },
        { type: "field", attrs: { field: "name" } },
        { type: "text", text: "), see you there, " },
        { type: "field", attrs: { field: "firstName" } },
        { type: "text", text: "." },
      ],
    },
  ],
};

it("names each field's parameter in WhatsApp's lower case", () => {
  expect(paramName("firstName")).toBe("first_name");
  expect(paramName("name")).toBe("name");
  expect(paramName("mpLink:support-sobel-bill")).toBe("mp_link_support_sobel_bill");
});

it("gives a text's words with each field as its parameter, and each field's words once", () => {
  expect(templateText(BOTH)).toBe("Hi {{first_name}} ({{name}}), see you there, {{first_name}}.");
  // As WhatsApp fills it in; a parameter it isn't given stays as it is.
  expect(filledTemplate(templateText(BOTH), { first_name: "Jane" })).toBe("Hi Jane ({{name}}), see you there, Jane.");
  expect(templateParams(BOTH, { values: { firstName: "Jane", name: "Jane Smith" }, meets: [] })).toEqual([
    { name: "first_name", text: "Jane" },
    { name: "name", text: "Jane Smith" },
  ]);
  // One with no value has none to give.
  expect(templateParams(EVENT_WORDS, { values: {}, meets: [] })).toEqual([{ name: "first_name", text: "" }]);
});

it("names a template for WhatsApp by its own name and its ID", () => {
  expect(metaName("March day: where to meet!", 7)).toBe("march_day_where_to_meet_7");
  expect(metaName("Café", 8)).toBe("cafe_8");
  expect(metaName("!!!", 9)).toBe("text_9");
});

it("keeps what WhatsApp said of a send", () => {
  expect(textResult({ sent: true, id: "wamid.1" })).toEqual({ sent: true, id: "wamid.1" });
  const refused = (code: number | null) => textResult({ sent: false, code, reason: "No" });
  expect(refused(131026)).toEqual({ sent: false, why: "unreachable" });
  expect(refused(131050)).toEqual({ sent: false, why: "stopped" });
  expect(refused(131049)).toEqual({ sent: false, why: "held" });
  const later = { sent: false, why: "later", fixNeeded: false, detail: "No" };
  expect(refused(130429)).toEqual(later);
  expect(refused(132015)).toEqual(later);
  // Our number limited, or WhatsApp can't take messages just now: the next text would fail the same, so try later.
  expect(refused(131048)).toEqual(later);
  expect(refused(131016)).toEqual(later);
  // Our token expired, or the template disabled for good: later too, once someone has fixed it.
  expect(refused(190)).toEqual({ ...later, fixNeeded: true });
  expect(refused(132016)).toEqual({ ...later, fixNeeded: true });
  expect(refused(131000)).toEqual({ sent: false, why: "refused", detail: "No" });
  // What WhatsApp said of a failure is kept, for the copy's tag.
  expect(refused(null)).toEqual({ sent: false, why: "refused", detail: "No" });
});

it("says a text whose send threw may have gone, as WhatsApp may have taken it, and reports it", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await textSent("broadcast-answer", async () => ({ sent: true, id: "wamid.1" }))).toEqual({
    sent: true,
    id: "wamid.1",
  });
  expect(await textSent("broadcast-answer", () => Promise.reject(new Error("socket hang up")))).toEqual({
    sent: false,
    why: "may-have-gone",
  });
  expect(error.mock.calls).toEqual([
    [emailProblems.sendFailed({ purpose: "broadcast-answer" }).what, "socket hang up"],
  ]);
  error.mockRestore();
});

describeWithDatabase("the daily limit", () => {
  useTestDatabase();

  it("counts the people texted in the last day against the limit, or none for no limit", async () => {
    expect(await textsLeftToday(null)).toBeNull();
    const supporter = await addFollower("usr-1", "jane@example.com", "Jane", { phone: "+447700900001" });
    const text = (await createBroadcastDraft("jo@pauseai.uk", { contact: "text:events:yes" }))!;
    await addRow("broadcast_messages", {
      mailing_id: text,
      supporter_id: supporter,
      address: "+447700900001",
      sent_at: sql("now() - interval '1 hour'"),
    });
    expect(await textsLeftToday(250)).toBe(249);
    expect(await textsLeftToday(1)).toBe(0);
    expect(await textsLeftToday(0)).toBe(0);
  });
});
