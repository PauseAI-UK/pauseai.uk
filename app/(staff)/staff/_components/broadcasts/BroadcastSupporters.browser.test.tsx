import { staffHref } from "@/lib/staff-links";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { supportersSearch } from "@/lib/supporters/list-search";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { ChoosingBroadcastFrame, BroadcastSupporters } from "./BroadcastSupporters";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import {
  BroadcastSupportersExample,
  ChoosingBroadcastFrameExample,
  EmailGoingExample,
} from "./BroadcastSupporters.gallery.client";

const copy = broadcastsCopy.broadcastPages;
const nothing = async () => ({ ok: true as const });

const button = (name: string | RegExp) => page.getByRole("button", { name });

describe("the supporters list", () => {
  const yes = supportersSearch({ contact: "email:newsletter:yes", near: "LS1" });
  const none = supportersSearch({ near: "LS1" });

  it("starts a broadcast to those found with a Consent filter answered yes, keeping who they are", async () => {
    await render(<BroadcastSupporters search={yes} total={430} action={nothing} />);
    await expect.element(button(copy.broadcastButton(430))).toBeVisible();
    expect(document.querySelector<HTMLInputElement>('input[name="contact"]')!.value).toBe("email:newsletter:yes");
    expect(document.querySelector<HTMLInputElement>('input[name="near"]')!.value).toBe("LS1");
  });

  it("sends who they are to its action, and says so under the button if that breaks", async () => {
    const sent: FormData[] = [];
    const action = vi.fn(async (form: FormData) => {
      sent.push(form);
      return { ok: true as const };
    });
    await render(<BroadcastSupporters search={yes} total={430} action={action} />);
    await button(copy.broadcastButton(430)).click();
    await expect
      .poll(() => sent.map((form) => [form.get("contact"), form.get("near")]))
      .toEqual([["email:newsletter:yes", "LS1"]]);
    expect(page.getByRole("alert").query()).toBeNull();
    action.mockRejectedValueOnce(Object.assign(new Error("The server threw."), { digest: "1" }));
    await button(copy.broadcastButton(430)).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(staffVocabulary.notDone);
  });

  it("isn't there without a Consent filter answered yes", async () => {
    await render(
      <div data-testid="here">
        <BroadcastSupporters search={none} total={1} action={nothing} />
      </div>,
    );
    await expect.element(page.getByTestId("here")).toBeEmptyDOMElement();
  });

  it("on an event's page, starts an event message to those going, with no Consent filter, saying its channel", async () => {
    await render(
      <BroadcastSupporters search={supportersSearch({ event: "evt-1" })} total={212} action={nothing} going="email" />,
    );
    await expect.element(button(copy.emailGoing(212))).toBeVisible();
    expect(document.querySelector<HTMLInputElement>('input[name="event"]')!.value).toBe("evt-1");
    expect(document.querySelector<HTMLInputElement>('input[name="going"]')!.value).toBe("email");
  });

  it("isn't there while choosing for a draft", async () => {
    const choosing = {
      id: 3,
      title: "Events",
      channel: "email" as const,
      topics: ["newsletter" as const],
      blank: false,
    };
    await render(
      <div data-testid="here">
        <BroadcastSupporters search={yes} total={430} action={nothing} choosing={choosing} />
      </div>,
    );
    await expect.element(page.getByTestId("here")).toBeEmptyDOMElement();
  });

  describe("choosing who a draft goes to", () => {
    const choosing = {
      id: 3,
      title: "Events",
      channel: "email" as const,
      topics: ["newsletter" as const],
      blank: false,
    };

    it("is only the page when it isn't", async () => {
      await render(
        <ChoosingBroadcastFrame search={yes} total={430} keep={nothing}>
          <p>The list</p>
        </ChoosingBroadcastFrame>,
      );
      await expect.element(page.getByText("The list")).toBeVisible();
      await expect.element(page.getByRole("region")).not.toBeInTheDocument();
    });

    it("says to choose the events from the Event filter, for an event message with none yet", async () => {
      await render(
        <ChoosingBroadcastFrame
          choosing={{ ...choosing, topics: [] }}
          needsEvents
          search={yes}
          total={430}
          keep={nothing}
        >
          <p>The list</p>
        </ChoosingBroadcastFrame>,
      );
      // On a phone the strip shows only its first line, so there, not seen.
      await expect.element(page.getByText(copy.choosingEvents)).toBeInTheDocument();
      await expect.element(page.getByText(copy.choosingHow)).not.toBeInTheDocument();
    });

    it("names the draft, with Cancel, and keeps the filters from the bar", async () => {
      await render(
        <ChoosingBroadcastFrame choosing={choosing} search={yes} total={430} keep={nothing}>
          <p>The list</p>
        </ChoosingBroadcastFrame>,
      );
      await expect.element(page.getByText(copy.choosing("Events"))).toBeVisible();
      await expect.element(page.getByText(copy.choosingNew)).not.toBeInTheDocument();
      await expect
        .element(page.getByRole("link", { name: copy.choosingCancel }))
        .toHaveAttribute("href", staffHref.broadcast(3));
      await expect.element(page.getByText(copy.choosingCount(430))).toBeVisible();
      await expect.element(button(copy.useThese(430))).toBeVisible();
    });

    it("keeps the filters for the draft it's choosing for", async () => {
      const kept: [number, FormDataEntryValue | null][] = [];
      await render(
        <ChoosingBroadcastFrame
          choosing={choosing}
          search={yes}
          total={430}
          keep={async (id, form) => {
            kept.push([id, form.get("near")]);
            return { ok: true };
          }}
        >
          <p>The list</p>
        </ChoosingBroadcastFrame>,
      );
      await button(copy.useThese(430)).click();
      await expect.poll(() => kept).toEqual([[3, "LS1"]]);
    });

    it("says it's choosing for a new one, for a draft with nothing written yet", async () => {
      await render(
        <ChoosingBroadcastFrame choosing={{ ...choosing, blank: true }} search={yes} total={430} keep={nothing}>
          <p>The list</p>
        </ChoosingBroadcastFrame>,
      );
      await expect.element(page.getByText(copy.choosingNew)).toBeVisible();
      await expect.element(page.getByText(copy.choosing("Events"))).not.toBeInTheDocument();
    });
  });
});

describe("BroadcastSupporters' examples in the gallery", () => {
  it("draws the button, and the list choosing who a draft goes to", async () => {
    await render(
      <>
        <BroadcastSupportersExample />
        <EmailGoingExample />
        <ChoosingBroadcastFrameExample />
      </>,
    );
    await expect.element(button(copy.broadcastButton(430))).toBeVisible();
    await expect.element(page.getByRole("region", { name: copy.choosingLabel })).toBeVisible();
  });
});
