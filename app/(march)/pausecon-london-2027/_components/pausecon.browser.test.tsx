import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { m } from "../../_components/classes";
import MarchSignupFrame from "../../_components/MarchSignupFrame";
import PauseConAbout, { PauseConExpect } from "./PauseConAbout";
import PauseConHero from "./PauseConHero";
import PauseConLogistics, { PauseConHowTo } from "./PauseConLogistics";
import PauseConPhotos from "./PauseConPhotos";
import PauseConProgramme from "./PauseConProgramme";
import PauseConSpeakers, { PauseConQuestions } from "./PauseConSpeakers";
import SignUpButton from "./SignUpButton";

const SIGN_UP = "/pausecon-london-2027/sign-up";

describe("PauseCon's page", () => {
  it("opens with its name, when and where, the button to the form, and the five days", async () => {
    const { container } = await render(
      <MarchSignupFrame>
        <PauseConHero />
      </MarchSignupFrame>,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: "PauseCon London 2027" })).toBeVisible();
    await expect.element(page.getByText("27 February to 2 March 2027")).toBeVisible();
    // The button is under the opening's words, with what it starts, and again at the end of the days.
    const buttons = page.getByRole("link", { name: "Sign up here" }).all();
    expect(buttons).toHaveLength(2);
    for (const button of buttons) await expect.element(button).toHaveAttribute("href", SIGN_UP);
    await expect.element(page.getByText(/Choose the days you’re coming/)).toBeVisible();
    // Each day leads to the form with that day ticked.
    const links = page.getByRole("list", { name: "The five days" }).getByRole("link").all();
    expect(links.map((link) => link.element().getAttribute("href"))).toEqual(
      ["saturday", "sunday", "panel", "monday", "lobby"].map((day) => `${SIGN_UP}?day=${day}`),
    );
    const days = page.getByRole("list", { name: "The five days" }).getByRole("listitem").all();
    expect(days.map((day) => day.element().textContent)).toEqual([
      "Saturday 27 FebruaryTraining and canvassing",
      "Sunday 28 FebruaryTalks and workshops",
      "Sunday 28 February, eveningHeadline panel",
      "Monday 1 MarchTalks and poster competition",
      "Tuesday 2 March, 11am to 5pmLobby of Parliament",
    ]);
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
    expect(photos[5].getAttribute("src")).toContain("london-2026-parliament-room");
  });

  it("has a strip of three photos of the last protest, each said in words", async () => {
    await render(<PauseConPhotos />);
    const photos = page.getByRole("img").all();
    expect(photos).toHaveLength(3);
    for (const photo of photos) expect(photo.element().getAttribute("alt")).toMatch(/PauseAI/);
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
      .element(page.getByRole("link", { name: "PauseAI march on Saturday 10 April 2027" }))
      .toHaveAttribute("href", "/demonstrations/march-against-ai-extinction-apr-27");
    await expect.element(page.getByRole("link", { name: "Sign up here" })).toHaveAttribute("href", SIGN_UP);
  });

  it("has a row of the programme for each day, with no programme to download", async () => {
    await render(<PauseConProgramme />);
    const rows = page.getByRole("list").getByRole("listitem").all();
    expect(rows).toHaveLength(5);
    expect(rows[4].element().textContent).toMatch(/Lobby of Parliament.*green-card system/);
    await expect.element(page.getByRole("img", { name: /Everyone at PauseCon London.*cheering/ })).toBeVisible();
    expect(page.getByRole("link").all()).toHaveLength(1);
  });

  it("lists the past speakers, each with a photo and what they are, and where to send questions", async () => {
    await render(
      <>
        <PauseConSpeakers />
        <PauseConQuestions />
      </>,
    );
    const speakers = page.getByRole("list").getByRole("listitem").all();
    expect(speakers).toHaveLength(13);
    expect(speakers[0].element().textContent).toBe(
      "Stuart RussellProfessor of Computer Science, UC BerkeleyBrussels 2026, London 2026",
    );
    expect(speakers[0].element().querySelector("img")!.getAttribute("src")).toContain("stuart-russell.jpg");
    // One spoke at PauseFest, and one has no event named after what they are.
    expect(speakers[1].element().textContent).toMatch(/^Tim Gowers.*Fields MedallistPauseFest 2026$/);
    expect(speakers[4].element().querySelectorAll("p")).toHaveLength(2);
    expect(speakers[4].element().textContent).toMatch(/^Shami Chakrabarti.*Liberty/);
    expect(document.querySelectorAll("li img")).toHaveLength(13);
    await expect
      .element(page.getByRole("link", { name: "hello@pauseai.uk" }))
      .toHaveAttribute("href", "mailto:hello@pauseai.uk");
  });

  it("has the button to the form on its own", async () => {
    await render(<SignUpButton />);
    await expect.element(page.getByRole("link", { name: "Sign up here" })).toHaveAttribute("href", SIGN_UP);
  });
});
