import { afterEach, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { cambridgeLetter } from "@/lib/content/pauseai-uk/open-letters/cambridge";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import { spamCheckCopy } from "@/lib/content/spam-check";
import { takeReported } from "@/tests/browser/reported";
import type { SigningAsked, SigningDone } from "@/lib/open-letters/open-letters";
import ConfirmSignature from "./ConfirmSignature";
import Crowd from "./Crowd";
import { showCrowd } from "./draw-crowd.client";
import type { CrowdPlan } from "./crowd-plan";
import { drawStudent, LOOKS, POSES } from "./figures.client";
import { exampleSignatures } from "./OpenLetter.examples";
import OpenLetterPage, { Signatories } from "./OpenLetterPage";
import SignForm from "./SignForm";

/** Turnstile's script, standing in for Cloudflare's: each widget hands over a token at once. */
function fakeTurnstile() {
  const render = vi.fn((_: HTMLElement, options: Record<string, unknown>) => {
    (options.callback as (token: string) => void)("token");
    return "widget";
  });
  vi.stubGlobal("turnstile", { render, remove: vi.fn() });
  return render;
}

const lessMotion = (reduce: boolean) =>
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: reduce, media: query }) as MediaQueryList);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Whether anything is drawn on `canvas`. */
const drawnOn = (canvas: HTMLCanvasElement) =>
  canvas
    .getContext("2d")!
    .getImageData(0, 0, canvas.width, canvas.height)
    .data.some((part) => part > 0);

it("draws every look, walking and standing, facing each way", () => {
  for (const look of Object.values(LOOKS).flat()) {
    for (const [walk, angle] of [...POSES.map((pose) => [null, pose] as const), [0.2, 0] as const, [0.7, 2] as const]) {
      const canvas = document.createElement("canvas");
      canvas.width = 120;
      canvas.height = 168;
      const c = canvas.getContext("2d")!;
      c.translate(60, 137);
      drawStudent(c, look, walk, angle);
      expect(drawnOn(canvas)).toBe(true);
    }
  }
});

it("shows whose signature a student is, if they chose to be named", async () => {
  lessMotion(true);
  const { container } = await render(
    <div style={{ width: 800 }}>
      <Crowd name="cambridge" spells={cambridgeLetter.spells} signatures={exampleSignatures} />
    </div>,
  );
  await vi.waitFor(() => expect(container.querySelector("[data-arrived=true]")).not.toBeNull());
  const canvas = container.querySelector("canvas")!;
  expect(drawnOn(canvas)).toBe(true);
  // Every place in the crowd's box, a few pixels apart, as a finger would tap it. React answers a tap before the next.
  const said = new Set<string>();
  const box = canvas.getBoundingClientRect();
  const tap = async (x: number, y: number, type = "pointerdown", pointerType = "touch") => {
    const at = { clientX: box.left + x, clientY: box.top + y, pointerType, bubbles: true };
    canvas.dispatchEvent(new PointerEvent(type, at));
    await Promise.resolve();
  };
  for (let y = 0; y < box.height; y += 12) {
    for (let x = 0; x < box.width; x += 12) {
      await tap(x, y);
      const tip = container.querySelector<HTMLElement>("p[data-side]");
      if (tip) said.add(tip.textContent);
    }
  }
  expect([...said].sort()).toEqual(["Jane SmithNewnham", "Sam Jones"].sort());
  // A finger lifted leaves the card up; a mouse gone takes it away.
  const found = [...container.querySelectorAll("p[data-side]")].length;
  await tap(0, 0, "pointerout");
  expect(container.querySelectorAll("p[data-side]")).toHaveLength(found);
  await tap(0, 0, "pointerout", "mouse");
  expect(container.querySelector("p[data-side]")).toBeNull();
});

it("puts a student's card on the side with room for it", async () => {
  lessMotion(true);
  const count = 64;
  const named = Array.from({ length: count }, (_, i) => ({ number: i + 1, name: `Student ${i + 1}`, college: null }));
  const { container } = await render(
    <div style={{ width: 800 }}>
      <Crowd name="cambridge" spells={cambridgeLetter.spells} signatures={{ count, named }} />
    </div>,
  );
  await vi.waitFor(() => expect(container.querySelector("[data-arrived=true]")).not.toBeNull());
  const canvas = container.querySelector("canvas")!;
  const box = canvas.getBoundingClientRect();
  // The sides of the cards of everyone in a part of the box, tapped a few pixels apart.
  const sidesFrom = async (from: number, to: number) => {
    const sides = new Set<string>();
    for (let y = 0; y < box.height; y += 12) {
      for (let x = from; x < to; x += 12) {
        const at = { clientX: box.left + x, clientY: box.top + y, bubbles: true };
        canvas.dispatchEvent(new PointerEvent("pointerdown", at));
        await Promise.resolve();
        const tip = container.querySelector<HTMLElement>("p[data-side]");
        if (tip) sides.add(tip.dataset.side!);
      }
    }
    return [...sides];
  };
  expect(await sidesFrom(0, box.width * 0.4)).toEqual(["right"]);
  expect(await sidesFrom(box.width * 0.6, box.width)).toEqual(["left"]);
});

it("shows a student's card in dark words, over the dark band's white ones", async () => {
  lessMotion(true);
  const signatures = { count: 1, named: [{ number: 1, name: "Jane Smith", college: "Newnham" }] };
  const { container } = await render(<OpenLetterPage name="cambridge" signatures={signatures} ask={vi.fn()} />);
  await vi.waitFor(() => expect(container.querySelector("[data-arrived=true]")).not.toBeNull());
  const canvas = container.querySelector("canvas")!;
  const box = canvas.getBoundingClientRect();
  let tip: HTMLElement | null = null;
  for (let y = 0; y < box.height && !tip; y += 12) {
    for (let x = 0; x < box.width && !tip; x += 12) {
      const at = { clientX: box.left + x, clientY: box.top + y, bubbles: true };
      canvas.dispatchEvent(new PointerEvent("pointerdown", at));
      await Promise.resolve();
      tip = container.querySelector<HTMLElement>("p[data-side]");
    }
  }
  const { color, backgroundColor } = getComputedStyle(tip!);
  expect(color).not.toBe(backgroundColor);
});

it("walks the crowd in, saying whose they are only once they've arrived", async () => {
  lessMotion(false);
  const { container } = await render(
    <Crowd name="cambridge" spells={cambridgeLetter.spells} signatures={exampleSignatures} />,
  );
  const canvas = container.querySelector("canvas")!;
  await vi.waitFor(() => expect(drawnOn(canvas)).toBe(true));
  expect(container.querySelector("[data-arrived=false]")).not.toBeNull();
  canvas.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
  expect(container.querySelector("p[data-side]")).toBeNull();
  await vi.waitFor(() => expect(container.querySelector("[data-arrived=true]")).not.toBeNull(), 10_000);
});

it("leaves the crowd in place when the window changes size", async () => {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display: block; width: 400px; height: 200px";
  document.body.append(canvas);
  const arrived = vi.fn<(plan: CrowdPlan | null) => void>();
  const stop = showCrowd(canvas, { words: ["HI"], looks: LOOKS.cambridge, count: 1, still: false, arrived });
  await vi.waitFor(() => expect(arrived).toHaveBeenLastCalledWith(expect.anything()), 10_000);
  arrived.mockClear();
  // A clock that says no time has passed can't send them walking again.
  vi.spyOn(performance, "now").mockReturnValue(0);
  canvas.style.width = "300px";
  await vi.waitFor(() => expect(arrived).toHaveBeenCalledTimes(2));
  expect(arrived.mock.calls.map(([plan]) => plan !== null)).toEqual([false, true]);
  stop();
  canvas.remove();
});

it("draws nothing on a canvas with no size, nor once it's stopped", async () => {
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  canvas.style.display = "none";
  const arrived = vi.fn<(plan: CrowdPlan | null) => void>();
  const options = { words: ["HI"], looks: LOOKS.cambridge, count: 1, still: true, arrived };
  const stop = showCrowd(canvas, options);
  await document.fonts.ready;
  await new Promise((done) => setTimeout(done, 100));
  stop();
  canvas.style.display = "block";
  // Stopped before its font has loaded.
  showCrowd(canvas, options)();
  await new Promise((done) => setTimeout(done, 100));
  expect(arrived).not.toHaveBeenCalled();
  canvas.remove();
});

it("lists the prominent with their words, and everyone named", async () => {
  const { rerender } = await render(
    <Signatories
      signatures={exampleSignatures}
      contact="cambridge@example.com"
      prominent={[
        { name: "Alex Example", role: "Professor", quote: "Their words." },
        { name: "Robin Example", role: "Fellow", quote: null },
      ]}
    />,
  );
  await expect.element(page.getByText("“Their words.”")).toBeVisible();
  await expect.element(page.getByText("Robin Example")).toBeVisible();
  await expect.element(page.getByText(/^Jane Smith/)).toBeVisible();
  await expect.element(page.getByText(copy.signatories.others(1))).toBeVisible();
  // Everyone named, there are no others; no one named, there's no list.
  const [first] = exampleSignatures.named;
  await rerender(<Signatories signatures={{ count: 1, named: [first] }} contact="a@example.com" prominent={[]} />);
  await expect.element(page.getByText(/^Jane Smith/)).toBeVisible();
  await expect.element(page.getByText(copy.signatories.others(0))).not.toBeInTheDocument();
  await rerender(<Signatories signatures={{ count: 2, named: [] }} contact="a@example.com" prominent={[]} />);
  await expect.element(page.getByRole("list")).not.toBeInTheDocument();
});

it("links to the other universities' letters, marking the one on show", async () => {
  lessMotion(true);
  await render(<OpenLetterPage name="oxford" signatures={exampleSignatures} ask={vi.fn()} />);
  const links = page.getByRole("navigation", { name: copy.switch });
  const cambridge = links.getByRole("link", { name: "Cambridge" });
  await expect.element(cambridge).toHaveAttribute("href", "/cambridge/open-letter");
  await expect.element(cambridge).not.toHaveAttribute("aria-current");
  await expect.element(links.getByRole("link", { name: "Oxford" })).toHaveAttribute("aria-current", "page");
});

it("shows the letter, how many have signed and the form", async () => {
  lessMotion(true);
  await render(<OpenLetterPage name="cambridge" signatures={exampleSignatures} ask={vi.fn()} />);
  await expect.element(page.getByRole("heading", { level: 1 })).toHaveTextContent(copy.title("Cambridge"));
  await expect.element(page.getByText(cambridgeLetter.paragraphs[1])).toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: copy.form.submit })).toBeInTheDocument();
});

const form = (ask: Parameters<typeof SignForm>[0]["ask"], turnstileSiteKey?: string) => (
  <SignForm name="cambridge" letter={cambridgeLetter} ask={ask} turnstileSiteKey={turnstileSiteKey} />
);
const submit = () => page.getByRole("button", { name: copy.form.submit }).click();

it("sends what's filled in, then says to look for the email", async () => {
  const ask = vi.fn(() => Promise.resolve<SigningAsked>({ ok: true, sent: "js123@cam.ac.uk" }));
  await render(form(ask));
  await page.getByLabelText(copy.form.name).fill("Jane Smith");
  await page.getByLabelText(copy.form.email("Cambridge")).fill("js123@cam.ac.uk");
  await userEvent.selectOptions(page.getByRole("combobox", { name: copy.form.college }), "Newnham");
  await userEvent.selectOptions(page.getByRole("combobox", { name: copy.form.role }), "undergraduate");
  await page.getByRole("checkbox", { name: copy.form.showName }).click();
  await page.getByRole("checkbox", { name: copy.form.consent }).click();
  await submit();
  await expect.element(page.getByRole("heading", { name: copy.sent.title })).toHaveFocus();
  expect(ask).toHaveBeenCalledWith("cambridge", {
    name: "Jane Smith",
    email: "js123@cam.ac.uk",
    college: "Newnham",
    role: "undergraduate",
    showName: true,
    consent: true,
    utmSource: "",
    turnstileToken: "",
  });
});

it("says which addresses count, beside the email's label", async () => {
  await render(form(vi.fn()));
  await page.getByRole("button", { name: copy.form.domainsHelp }).click();
  await expect.element(page.getByText(copy.form.domains(cambridgeLetter.domains))).toBeVisible();
  expect(copy.form.domains(cambridgeLetter.domains)).toContain("cam.ac.uk, cantab.net or cantab.ac.uk");
});

it("says what's wrong under each field", async () => {
  const { faults } = copy.form;
  await render(
    form(() =>
      Promise.resolve({
        ok: false,
        reason: "invalid",
        fields: { name: "wrong", email: "wrong", college: "wrong", role: "wrong" },
      }),
    ),
  );
  await submit();
  for (const said of Object.values(faults)) {
    await expect.element(page.getByText(said)).toBeVisible();
  }
  await expect.element(page.getByText(copy.form.failed)).not.toBeInTheDocument();
});

it("asks for a new spam check after a refusal, and says when nothing was sent", async () => {
  const drawn = fakeTurnstile();
  const answers: SigningAsked[] = [
    { ok: false, reason: "spam-failed" },
    { ok: false, reason: "not-sent" },
  ];
  await render(form(() => Promise.resolve(answers.shift()!), "site-key"));
  await vi.waitFor(() => expect(drawn).toHaveBeenCalledTimes(1));
  await submit();
  await expect.element(page.getByText(spamCheckCopy.refused["spam-failed"])).toBeVisible();
  await vi.waitFor(() => expect(drawn).toHaveBeenCalledTimes(2));
  await submit();
  await expect.element(page.getByText(copy.form.failed)).toBeVisible();
});

it("keeps what was typed when the server can't be reached", async () => {
  await render(form(() => Promise.reject(new TypeError("Failed to fetch"))));
  await page.getByLabelText(copy.form.name).fill("Jane Smith");
  await submit();
  await expect.element(page.getByText(copy.form.failed)).toBeVisible();
  await expect.element(page.getByLabelText(copy.form.name)).toHaveValue("Jane Smith");
  expect(takeReported()).toEqual([new TypeError("Failed to fetch")]);
});

const expired = () => Promise.resolve<SigningDone>({ ok: false, reason: "link-expired" });
const confirm = (sign: () => Promise<SigningDone>, works = true) => (
  <ConfirmSignature name="cambridge" letter={cambridgeLetter} token="token" works={works} sign={sign} />
);

it("asks for a press of the button before it confirms a signature", async () => {
  const sign = vi.fn(expired);
  await render(confirm(sign));
  await expect.element(page.getByText(copy.confirm.ask("Cambridge"))).toBeVisible();
  expect(sign).not.toHaveBeenCalled();
  await page.getByRole("button", { name: copy.confirm.button }).click();
  expect(sign).toHaveBeenCalledWith("cambridge", "token");
});

it("thanks someone who has just signed, once", async () => {
  const before = window.location.href;
  window.history.replaceState(null, "", "?signed=1");
  await render(<OpenLetterPage name="cambridge" signatures={exampleSignatures} justSigned ask={vi.fn()} />);
  await expect.element(page.getByText(copy.signedNow)).toBeVisible();
  expect(window.location.search).toBe("");
  window.history.replaceState(null, "", before);
});

it("says when it didn't go through", async () => {
  await render(confirm(() => Promise.reject(new TypeError("Failed to fetch"))));
  await page.getByRole("button", { name: copy.confirm.button }).click();
  await expect.element(page.getByText(copy.form.failed)).toBeVisible();
  expect(takeReported()).toEqual([new TypeError("Failed to fetch")]);
});

it("says a link has run out, whether before the page opened or since", async () => {
  const sign = vi.fn(expired);
  const { rerender } = await render(confirm(sign));
  await page.getByRole("button", { name: copy.confirm.button }).click();
  await expect.element(page.getByRole("heading", { name: copy.expired })).toBeVisible();
  sign.mockClear();
  await rerender(<div key="another">{confirm(sign, false)}</div>);
  await expect.element(page.getByRole("heading", { name: copy.expired })).toBeVisible();
  expect(sign).not.toHaveBeenCalled();
});
