import { freezeMarchesWritten } from "@/lib/content/freeze-signups";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { march, novemberMarch } from "@/lib/content/pauseai-uk/march";
import { m } from "../../../_components/classes";
import MarchSignupFrame from "../../../_components/MarchSignupFrame";
import FreezeChoice from "../../../_components/FreezeChoice";
import MarchSignups from "../../../_components/MarchSignups";
import { exampleCountries } from "../../../_components/FreezeCityField.examples";
import { exampleCounts } from "../../../_components/FreezeSignupForm.examples";
import SignupRegister from "../../../_components/SignupRegister";
import HeroFilm from "./HeroFilm";
import MarchOver from "./MarchOver";
import { REGISTER } from "./march-words";
import PastHero from "./PastHero";
import SignupFlow from "./SignupFlow";
import SignupTurnout from "./SignupTurnout";

describe("PauseAI UK's own sections of its marches' pages", () => {
  it("has a past march's hero lead to the next march, with how many registered and their faces", async () => {
    const guests = ["Jane Smith", "Sam Jones", "Alex Brown", "Kim Lee"].map((name) => ({ name, avatar: null }));
    const { container } = await render(
      // The sign-up's count around it isn't the past march's, so the hero doesn't show it.
      <MarchSignups signups={99}>
        <PastHero march={novemberMarch} nextMarch={march} registered={1234} guests={guests} />
      </MarchSignups>,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: "March Against AI Extinction" })).toBeVisible();
    await expect.element(page.getByText("What. A. Day.")).toBeVisible();
    // Said twice to be past: above its name, and beside its date.
    await expect.element(page.getByText("Past march")).toBeVisible();
    await expect.element(page.getByText("Took place")).toBeVisible();
    await expect.element(page.getByText("Saturday 21st November, 2026")).toBeVisible();
    await expect.element(page.getByRole("img", { name: "to" })).toBeVisible();
    // The next march's card, with its date and place, is the one link.
    const links = page.getByRole("link").all();
    expect(links).toHaveLength(1);
    await expect.element(links[0]).toHaveAttribute("href", march.path);
    expect(container.querySelector(`.${m("hero-next")}`)!.textContent).toContain(`${march.dateLong} · ${march.city}`);
    expect(page.getByText(/already registered/).query()).toBeNull();
    const going = container.querySelector(`.${m("hero-going")}`)!;
    expect(going.querySelector("strong")!.textContent).toBe("1,234");
    expect(going.querySelectorAll("li")).toHaveLength(3);
  });

  it("draws the record of whichever past march it's handed: its photo, its title, what we said and its film", async () => {
    const record = {
      photo: "/pauseai-uk/images/march-signup/hero-march.jpg",
      title: ["March for", "a Pause"] as [string, string],
      lede: "Thank you.",
      said: ["Thousands of people marched for a pause."],
      turnout: "5,000",
      film: {
        src: "/pauseai-uk/videos/april.mp4",
        poster: "/pauseai-uk/images/april.jpg",
        label: "Film of the April march",
      },
    };
    const { container } = await render(
      <PastHero march={{ ...novemberMarch, name: "March for a Pause", record }} nextMarch={march} />,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: "March for a Pause" })).toBeVisible();
    await expect.element(page.getByText("Thank you.")).toBeVisible();
    await expect.element(page.getByText("Thousands of people marched for a pause.")).toBeVisible();
    expect(page.getByText(/Over 1,000/).query()).toBeNull();
    expect(container.querySelector("video")!.getAttribute("src")).toBe(record.film.src);
    expect(container.querySelector(`.${m("hero-backdrop")} img`)!.getAttribute("src")).toContain(
      encodeURIComponent(record.photo),
    );
  });

  it("says nothing of how many registered for a past march when Luma can't say, and shows no faces", async () => {
    const { container } = await render(<PastHero march={novemberMarch} nextMarch={march} />);
    expect(container.querySelector(`.${m("hero-going")}`)).toBeNull();
    const faceless = await render(<PastHero march={novemberMarch} nextMarch={march} registered={1234} />);
    expect(faceless.container.querySelector(`.${m("hero-going")} ul`)).toBeNull();
  });

  it("stands the film straight and a little larger while it plays, and puts it back when it stops", async () => {
    await page.viewport(1280, 800);
    const { container } = await render(
      <MarchSignupFrame>
        <div style={{ width: 600, padding: 60 }}>
          <HeroFilm film={novemberMarch.record.film} />
        </div>
      </MarchSignupFrame>,
    );
    const film = container.querySelector("video")!;
    const shape = () => getComputedStyle(film).transform;
    // Askew at rest: a rotation is neither none nor a plain scaling.
    const atRest = shape();
    expect(atRest).not.toBe("none");
    // The film itself isn't fetched in a test: its events are what say it plays, pauses and ends.
    film.dispatchEvent(new Event("play"));
    await expect.poll(() => film.className).toContain(m("hero-film-playing"));
    await expect.poll(shape).toBe("matrix(1.06, 0, 0, 1.06, 0, 0)");
    film.dispatchEvent(new Event("pause"));
    await expect.poll(() => film.className).not.toContain(m("hero-film-playing"));
    await expect.poll(shape).toBe(atRest);
    film.dispatchEvent(new Event("play"));
    await expect.poll(() => film.className).toContain(m("hero-film-playing"));
    film.dispatchEvent(new Event("ended"));
    await expect.poll(() => film.className).not.toContain(m("hero-film-playing"));
  });

  it("has a past march's film to play beside its words, over a photo of the day, loading nothing until it's played", async () => {
    await page.viewport(1280, 800);
    const { container } = await render(
      <MarchSignupFrame>
        <PastHero march={novemberMarch} nextMarch={march} />
      </MarchSignupFrame>,
    );
    const film = container.querySelector("video")!;
    expect(film.controls).toBe(true);
    expect(film.preload).toBe("none");
    expect(film.getAttribute("poster")).toBe(novemberMarch.record.film.poster);
    expect(film.getAttribute("src")).toBe(novemberMarch.record.film.src);
    expect(film.getAttribute("aria-label")).toBe(novemberMarch.record.film.label);
    // The film is whole, in its own shape, to the right of the words.
    const frame = film.getBoundingClientRect();
    expect(frame.width / frame.height).toBeCloseTo(16 / 9, 1);
    const words = container.querySelector(`.${m("hero-words")}`)!.getBoundingClientRect();
    expect(frame.left).toBeGreaterThanOrEqual(words.right);
    // The photo is decorative, as tall as the hero, behind the film and out to the hero's right edge.
    const hero = container.querySelector("section")!.getBoundingClientRect();
    const photo = container.querySelector(`.${m("hero-backdrop")} img`)!;
    expect(photo.getAttribute("alt")).toBe("");
    const behind = photo.getBoundingClientRect();
    expect(Math.round(behind.height)).toBe(Math.round(hero.height));
    expect(Math.round(behind.right)).toBe(Math.round(hero.right));
    expect(behind.left).toBeLessThan(frame.left);
    expect(behind.left).toBeGreaterThan(hero.left);
  });

  it("says when the next march is as it's given, on a past march's page", async () => {
    await render(
      <MarchSignupFrame>
        <PastHero
          march={novemberMarch}
          nextMarch={{ ...march, dateIso: "2027-04-10", dateLong: "Saturday 10th April, 2027" }}
        />
      </MarchSignupFrame>,
    );
    const next = page.getByText("Saturday 10th April, 2027");
    await expect.element(next).toBeVisible();
    expect(next.element().getAttribute("datetime")).toBe("2027-04-10");
    expect(page.getByText(march.dateLong).query()).toBeNull();
  });

  it("shows the turnouts, the next march's goal last and circled, on the date it's given", async () => {
    const { container } = await render(<SignupTurnout goal={{ date: "13th March 2027", figure: "5,000" }} />);
    const steps = page.getByRole("listitem").all();
    expect(steps).toHaveLength(4);
    await expect.element(steps[1]).toHaveTextContent("February 2026300Five times bigger");
    expect(steps[2].element().textContent).toMatch(/^21st November 2026/);
    expect(steps[3].element().textContent).toMatch(/^13th March 20275,000/);
    expect(steps[3].element().textContent).toMatch(/Our goal this time$/);
    await expect.element(page.getByText(/this march will be no exception/)).toBeVisible();
    // The goal's figure alone is in a Marker's span.
    expect(container.querySelectorAll(`.${m("turnout-figure")} > span`)).toHaveLength(1);
    expect(steps[3].element().querySelector(`.${m("turnout-figure")} > span`)).not.toBeNull();
  });

  it("ends a past march's turnouts at its own, with no goal", async () => {
    const { container } = await render(<SignupTurnout goal={null} />);
    const steps = page.getByRole("listitem").all();
    expect(steps).toHaveLength(3);
    expect(steps[2].element().textContent).toMatch(/^21st November 2026/);
    expect(page.getByText(/this march will be no exception/).query()).toBeNull();
    expect(page.getByText("Our goal this time").query()).toBeNull();
    expect(container.querySelector(`.${m("turnout-figure")} > span`)).toBeNull();
  });

  it("ends a past march's page with the way to the next march and to joining", async () => {
    await render(<MarchOver />);
    await expect.element(page.getByRole("heading", { level: 2 })).toBeVisible();
    const links = page.getByRole("link").all();
    expect(links).toHaveLength(2);
    await expect.element(links[0]).toHaveAttribute("href", march.path);
    await expect.element(links[1]).toHaveAttribute("href", "/#join");
  });

  it("puts the form in the register band", async () => {
    await render(
      <FreezeChoice own="london">
        <SignupRegister
          form={<SignupFlow marches={freezeMarchesWritten} counts={exampleCounts} countries={exampleCountries} />}
          {...REGISTER}
        />
      </FreezeChoice>,
    );
    await expect.element(page.getByRole("heading", { name: "Register for the march" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Register" })).toBeVisible();
    await expect.element(page.getByText("420 going")).toBeVisible();
    // What to expect, in its order.
    const expectations = page
      .getByRole("listitem")
      .all()
      .map((item) => item.element().textContent);
    expect(expectations[1]).toMatch(/^PauseAI is a big tent/);
    expect(expectations[2]).toMatch(/police/);
    expect(document.getElementById("register")).not.toBeNull();
  });
});
