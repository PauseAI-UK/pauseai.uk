import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { m } from "../../../../_components/classes";
import MarchSignupFrame from "../../../../_components/MarchSignupFrame";
import PauseConAbout, { PauseConExpect } from "./PauseConAbout";
import PauseConBar from "./PauseConBar";
import PauseConHero from "./PauseConHero";
import PauseConLogistics, { PauseConHowTo } from "./PauseConLogistics";
import PauseConPhotos from "./PauseConPhotos";
import PauseConProgramme from "./PauseConProgramme";
import PauseConSpeakers, { PauseConQuestions } from "./PauseConSpeakers";
import SignUpButton from "./SignUpButton";

const SIGN_UP = "/pausecon-uk-2027/sign-up";

describe("PauseCon's page", () => {
  it("opens with its name, when and where, the button to the form, and the four days", async () => {
    const { container } = await render(
      <MarchSignupFrame>
        <PauseConHero />
      </MarchSignupFrame>,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: "PauseCon UK 2027" })).toBeVisible();
    await expect.element(page.getByText("27 February to 2 March 2027")).toBeVisible();
    // Beside it, a quieter button to the programme, further down the page.
    await expect.element(page.getByRole("link", { name: /See the programme/ })).toHaveAttribute("href", "#programme");
    // The button is under the opening's words, with what it starts, and again at the end of the days.
    const buttons = page.getByRole("link", { name: "Sign up here" }).all();
    expect(buttons).toHaveLength(2);
    for (const button of buttons) await expect.element(button).toHaveAttribute("href", SIGN_UP);
    await expect.element(page.getByText(/Choose the days you’re coming/)).toBeVisible();
    // The days are to read: the buttons are the way to the form.
    expect(page.getByRole("list", { name: "The four days" }).getByRole("link").all()).toHaveLength(0);
    // Each date's events, with their times; Sunday's day and its evening panel under the one date.
    const events = (date: string) =>
      page
        .getByRole("list", { name: date })
        .getByRole("listitem")
        .all()
        .map((event) => event.element().textContent);
    expect(events("Saturday 27 February")).toEqual(["Training and Canvassing10am to 5pm"]);
    expect(events("Sunday 28 February")).toEqual(["Talks and Workshops10am to 5pm", "Special Guest Panel7pm to 9pm"]);
    expect(events("Monday 1 March")).toEqual(["Talks and Poster Competition10am to 5pm"]);
    expect(events("Tuesday 2 March")).toEqual(["Parliament Lobby11am to 5pm"]);
    // The hall's photo is placed by its own shape.
    const photo = container.querySelector<HTMLElement>(`.${m("hero-photo")}`)!;
    expect(photo.style.getPropertyValue("--hero-photo-ratio")).toBe("2400 / 1600");
    expect(photo.style.getPropertyValue("--hero-photo-focus")).toBe("50%");
  });

  it("says what PauseCon is, who it's for and what to expect", async () => {
    await render(
      <>
        <PauseConAbout />
        <PauseConExpect />
      </>,
    );
    for (const name of ["What is PauseCon?", "Who is PauseCon for?", "What to expect"])
      await expect.element(page.getByRole("heading", { level: 2, name })).toBeVisible();
    expect(page.getByRole("heading", { level: 3 }).all()).toHaveLength(6);
    // Each piece has a photo over it, which its heading says for those who can't see it.
    const photos = [...document.querySelectorAll("img")];
    expect(photos).toHaveLength(6);
    expect(photos.every((photo) => photo.alt === "")).toBe(true);
    expect(photos[5].getAttribute("src")).toContain("london-2026-parliament-chandeliers");
  });

  it("has a strip of three photos of people at past PauseCons, there for the look of the page", async () => {
    const { container } = await render(<PauseConPhotos />);
    const photos = [...container.querySelectorAll("img")];
    expect(photos).toHaveLength(3);
    expect(photos.every((photo) => photo.alt === "")).toBe(true);
    expect(photos[0].getAttribute("src")).toContain("london-2025-group-talking");
  });

  it("gives the logistics, with London alone for where, and how to sign up", async () => {
    await render(
      <>
        <PauseConLogistics />
        <PauseConHowTo />
      </>,
    );
    // A row each, its name beside its words.
    const names = [...document.querySelectorAll("dt")].map((name) => name.textContent);
    expect(names).toEqual([
      "Dates",
      "Location",
      "Accommodation",
      "Cost",
      "Food",
      "Travel",
      "Access",
      "Photography",
      "Code of conduct",
    ]);
    expect(document.querySelector("dt")!.nextElementSibling!.tagName).toBe("DD");
    await expect.element(page.getByText("London.", { exact: true })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "code of conduct" }))
      .toHaveAttribute("href", "https://pauseai.info/code-of-conduct");
    // The march is our own sign-up page for it.
    await expect
      .element(page.getByRole("link", { name: "PauseAI march on Saturday 13 March 2027" }))
      .toHaveAttribute("href", "/demonstrations/march-to-freeze-ai-mar-27");
    await expect.element(page.getByRole("link", { name: "Sign up here" })).toHaveAttribute("href", SIGN_UP);
  });

  it("has a row of the programme for each day, with nothing to download or press", async () => {
    await render(<PauseConProgramme />);
    const rows = page.getByRole("list").getByRole("listitem").all();
    expect(rows).toHaveLength(5);
    expect(rows[4].element().textContent).toMatch(/Parliament Lobby.*green-card system/);
    expect(document.querySelector("img")!.getAttribute("src")).toContain("london-2026-group-cheering");
    // No button of its own: the bar that follows the page down has it in reach here.
    expect(page.getByRole("link").all()).toHaveLength(0);
  });

  it("lists the past speakers, each with a photo and what they are, and where to send questions", async () => {
    await render(
      <>
        <PauseConSpeakers />
        <PauseConQuestions />
      </>,
    );
    const speakers = page.getByRole("list").getByRole("listitem").all();
    expect(speakers).toHaveLength(15);
    expect(speakers[0].element().textContent).toBe(
      "Stuart RussellProfessor of Computer Science, UC BerkeleyBrussels 2026, London 2026",
    );
    expect(speakers[0].element().querySelector("img")!.getAttribute("src")).toContain("stuart-russell.jpg");
    // One spoke at PauseFest, and one has no event named after what they are.
    expect(speakers[1].element().textContent).toMatch(/^Tim Gowers.*Fields MedallistPauseFest 2026$/);
    expect(speakers[4].element().textContent).toBe("Dame Anneliese Dodds MPFormer Shadow ChancellorOxford panel, 2026");
    expect(speakers[5].element().querySelectorAll("p")).toHaveLength(2);
    expect(speakers[5].element().textContent).toMatch(/^Shami Chakrabarti.*Liberty/);
    expect(document.querySelectorAll("li img")).toHaveLength(15);
    await expect
      .element(page.getByRole("link", { name: "hello@pauseai.uk" }))
      .toHaveAttribute("href", "mailto:hello@pauseai.uk");
  });

  it("has the button to the form on its own, and smaller for the bar", async () => {
    const { container } = await render(
      <>
        <SignUpButton />
        <SignUpButton small />
      </>,
    );
    const [button, small] = [...container.querySelectorAll("a")];
    expect(button.getAttribute("href")).toBe(SIGN_UP);
    expect(small.getAttribute("href")).toBe(SIGN_UP);
    expect(small.className).toContain(m("btn-small"));
    expect(button.className).not.toContain(m("btn-small"));
  });

  it("brings a bar with the button into reach once the opening has scrolled away, and not before", async () => {
    // What the page tells the bar of where its mark is, as the browser would on a scroll.
    let tell: (entries: object[]) => void = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      // The page's links watch for themselves coming into view too: the bar's is the one watching a plain mark.
      class {
        constructor(private callback: (entries: object[]) => void) {}
        observe(element: Element) {
          if (element.tagName === "DIV") tell = this.callback;
        }
        unobserve() {}
        disconnect = disconnect;
      },
    );
    const { container, unmount } = await render(<PauseConBar />);
    const bar = container.querySelector<HTMLElement>("[data-showing]")!;
    const showing = () => bar.dataset.showing;
    expect(showing()).toBe("false");
    expect(bar.inert).toBe(true);
    // The mark has gone up out of the window: the opening has scrolled away.
    tell([{ isIntersecting: false }]);
    await expect.poll(showing).toBe("true");
    expect(bar.inert).toBe(false);
    expect(bar.textContent).toBe("PauseCon UK 202727 February to 2 March 2027Sign up here");
    // Back in the window, or below it: the opening's own button is there, or is yet to come.
    tell([{ isIntersecting: true }]);
    await expect.poll(showing).toBe("false");
    await unmount();
    expect(disconnect).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("shows the bar after a jump straight past the opening, as the link to the programme makes", async () => {
    const { container } = await render(
      <>
        <div style={{ height: 3000 }} />
        <PauseConBar />
        <div style={{ height: 6000 }} />
      </>,
    );
    const bar = container.querySelector<HTMLElement>("[data-showing]")!;
    const showing = () => bar.dataset.showing;
    expect(showing()).toBe("false");
    // The opening's end is never in the window: below it, then above it.
    // On a loaded machine the browser can take seconds to say what has scrolled past.
    window.scrollTo({ top: 5000, behavior: "instant" });
    await expect.poll(showing, { timeout: 20_000 }).toBe("true");
    window.scrollTo({ top: 0, behavior: "instant" });
    await expect.poll(showing, { timeout: 20_000 }).toBe("false");
  });

  it("shows the bar when told to, as the gallery does", async () => {
    const { container } = await render(<PauseConBar shown />);
    expect(container.querySelector<HTMLElement>("[data-showing]")!.dataset.showing).toBe("true");
  });
});
