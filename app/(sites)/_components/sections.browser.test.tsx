import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { march, novemberMarch } from "@/lib/content/pauseai-uk/march";
import { freezeLaw, freezeMarch, freezePress, freezeStaircasePhotos } from "@/lib/content/safeai-us/march";
import { CASE, DAY, DEMAND, HERO, PHOTOS } from "../pauseai-uk/(march)/_components/march-words";
import { m } from "./classes";
import MarchSignupFrame from "./MarchSignupFrame";
import MarchSignups from "./MarchSignups";
import SignupCase from "./SignupCase";
import SignupDay from "./SignupDay";
import SignupDemand from "./SignupDemand";
import SignupHero from "./SignupHero";
import SignupPhotos from "./SignupPhotos";
import SignupRegister from "./SignupRegister";

describe("m", () => {
  it("gives the stylesheet's own names for its classes", () => {
    expect(m("btn btn-light").split(" ")).toHaveLength(2);
    expect(m("btn")).toMatch(/btn/);
  });

  it("throws on a class the stylesheet hasn't got", () => {
    expect(() => m("no-such-class")).toThrow('march.module.css has no class "no-such-class"');
  });
});

describe("the sign-up's sections", () => {
  it("sets the headings in the site's heaviest weight, in the frame", async () => {
    await render(
      <MarchSignupFrame>
        <SignupCase {...CASE} />
      </MarchSignupFrame>,
    );
    const heading = page.getByRole("heading", { name: /Why we.re marching/ }).element();
    expect(getComputedStyle(heading).fontWeight).toBe("900");
    expect(heading.closest(`.${m("frame")}`)).not.toBeNull();
  });

  it("has the hero's buttons go to the form and the day's details", async () => {
    await render(<SignupHero march={march} {...HERO} />);
    await expect.element(page.getByRole("heading", { level: 1, name: "March Against AI Extinction" })).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Register now" })).toHaveAttribute("href", "#register");
    await expect.element(page.getByRole("link", { name: "See all details" })).toHaveAttribute("href", "#on-the-day");
    await expect.element(page.getByText(march.dateLong)).toBeVisible();
    // Its route isn't settled, so the hero shows none.
    expect(page.getByRole("img", { name: "to" }).query()).toBeNull();
    // Nothing around it says how many have registered, so it says nothing.
    expect(page.getByText(/already registered/).query()).toBeNull();
  });

  it("shows a march's route in the hero once it has one", async () => {
    await render(<SignupHero march={novemberMarch} {...HERO} />);
    await expect.element(page.getByText("Saturday 21st November, 2026")).toBeVisible();
    await expect.element(page.getByRole("img", { name: "to" })).toBeVisible();
    await expect.element(page.getByText(/All Souls' Place/)).toBeVisible();
  });

  it("says how many have registered under the buttons, with the first three faces", async () => {
    const guests = ["Jane Smith", "Sam Jones", "Alex Brown", "Kim Lee"].map((name) => ({ name, avatar: null }));
    const { container } = await render(
      <MarchSignups signups={1234}>
        <SignupHero march={march} guests={guests} {...HERO} />
      </MarchSignups>,
    );
    await expect.element(page.getByText("Join 1,234+ people already registered")).toBeVisible();
    expect(container.querySelectorAll(`.${m("hero-going")} li`)).toHaveLength(3);
  });

  it("shows no faces when Luma features no one", async () => {
    const { container } = await render(
      <MarchSignups signups={1234}>
        <SignupHero march={march} {...HERO} />
      </MarchSignups>,
    );
    await expect.element(page.getByText("Join 1,234+ people already registered")).toBeVisible();
    expect(container.querySelector(`.${m("hero-going")} ul`)).toBeNull();
  });

  it("marks the July incident's turn", async () => {
    await render(<SignupCase {...CASE} />);
    await expect.element(page.getByText("The models knew they were cheating")).toBeVisible();
  });

  it("heads a past march's case in the past", async () => {
    await render(<SignupCase past {...CASE} />);
    expect(page.getByRole("heading", { name: /Why we.re marching/ }).query()).toBeNull();
    await expect.element(page.getByRole("heading", { level: 2, name: "Why we marched" })).toBeVisible();
    await expect.element(page.getByText("The models knew they were cheating")).toBeVisible();
  });

  it("says what we want: a treaty, legislation, and the demand", async () => {
    await render(<SignupDemand {...DEMAND} />);
    await expect.element(page.getByRole("region", { name: "What we want" })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "See the full proposal" }))
      .toHaveAttribute("href", "https://pauseai.info/proposal");
    await expect.element(page.getByRole("heading", { name: "Frontier AI legislation" })).toBeVisible();
    await expect.element(page.getByText(/^We call on the Prime Minister/)).toBeVisible();
  });

  it("hides the staircase's photos from screen readers, and links to the press", async () => {
    const { container } = await render(<SignupPhotos {...PHOTOS} />);
    expect(container.querySelectorAll(`.${m("staircase-photo")}`)).toHaveLength(8);
    // The photos are hidden, so the images left are the press's logos.
    expect(page.getByRole("img").all()).toHaveLength(7);
    expect(page.getByRole("link").all()).toHaveLength(7);
    await expect.element(page.getByRole("img", { name: "WIRED" })).toBeVisible();
    await expect
      .element(page.getByRole("region", { name: /newspapers around the world cover our demonstrations/ }))
      .toBeVisible();
  });

  it("shows a march's own ready-made photos as they are, AVIF first, each fetched as it nears the window", async () => {
    const { container } = await render(<SignupPhotos photos={freezeStaircasePhotos} press={freezePress} />);
    const pictures = [...container.querySelectorAll(`.${m("staircase-photo")} picture`)];
    expect(pictures).toHaveLength(8);
    const [first] = freezeStaircasePhotos.flat();
    expect(pictures[0].querySelector("source")!.getAttribute("srcset")).toBe(first.avif);
    const image = pictures[0].querySelector("img")!;
    expect([image.getAttribute("src"), image.getAttribute("srcset"), image.getAttribute("loading")]).toEqual([
      first.src,
      first.webp,
      "lazy",
    ]);
  });

  it("says when, and no route until it's settled, where See all details goes", async () => {
    const { container } = await render(<SignupDay march={march} {...DAY} />);
    expect(container.querySelector("#on-the-day")).not.toBeNull();
    await expect.element(page.getByText(march.dateLong)).toBeVisible();
    expect(page.getByText("From").query()).toBeNull();
    // The line saying the route is to come, after when.
    expect(container.querySelectorAll(`.${m("route")} p`)).toHaveLength(2);
    await expect
      .element(page.getByRole("link", { name: "hello@pauseai.uk" }))
      .toHaveAttribute("href", "mailto:hello@pauseai.uk");
  });

  it("maps the route's start and end", async () => {
    const { container } = await render(<SignupDay march={novemberMarch} {...DAY} />);
    // When, from and to, and nothing about a route to come.
    expect(container.querySelectorAll(`.${m("route")} p`)).toHaveLength(3);
    expect(container.querySelector("#on-the-day")).not.toBeNull();
    await expect
      .element(page.getByRole("link", { name: "All Souls' Place" }))
      .toHaveAttribute("href", expect.stringContaining("All%20Souls'%20Place%2C%20London%20W1B%203DA"));
    await expect.element(page.getByRole("link", { name: "Downing Street" })).toHaveAttribute("target", "_blank");
    await expect
      .element(page.getByRole("link", { name: "hello@pauseai.uk" }))
      .toHaveAttribute("href", "mailto:hello@pauseai.uk");
  });
});

describe("the sections with another site's march's words", () => {
  it("names the march in the hero, in two parts, the second marked", async () => {
    await render(<SignupHero march={freezeMarch} {...HERO} title={["March to", "Freeze AI"]} />);
    await expect.element(page.getByRole("heading", { level: 1, name: "March to Freeze AI" })).toBeVisible();
    expect(page.getByText("Freeze AI").element().className).toBe(m("hero-title-hit"));
    await expect.element(page.getByText("San Francisco")).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Register now" })).toHaveAttribute("href", "#register");
    await expect.element(page.getByRole("link", { name: "See all details" })).toHaveAttribute("href", "#on-the-day");
  });

  it("leaves the place out of the hero, and takes a page's own actions in place of its buttons", async () => {
    const shown = await render(
      <SignupHero
        march={freezeMarch}
        {...HERO}
        title={["March to", "Freeze AI"]}
        place={false}
        actions={<a href="#register">Its own way to the form</a>}
      />,
    );
    expect(shown.container.querySelectorAll(`.${m("hero-fact")}`)).toHaveLength(1);
    expect(page.getByText("San Francisco").query()).toBeNull();
    await expect.element(page.getByRole("link", { name: "Its own way to the form" })).toBeVisible();
    expect(page.getByRole("link", { name: "Register now" }).query()).toBeNull();
    expect(page.getByRole("link", { name: "See all details" }).query()).toBeNull();
  });

  it("puts its own photos behind the hero, in place of the London march's", async () => {
    const shown = await render(
      <SignupHero march={freezeMarch} {...HERO} title={["March to", "Freeze AI"]} photo={<i data-photos />} />,
    );
    expect(shown.container.querySelector("[data-photos]")).not.toBeNull();
    expect(shown.container.querySelector(`.${m("hero-photo")}`)).toBeNull();
  });

  it("starts its lead with its own believers", async () => {
    await render(<SignupCase believers="Millions of people across America" />);
    await expect.element(page.getByText(/Millions of people across America believe/)).toBeVisible();
  });

  it("asks for its own law beside the treaty, without the proposal's link or a call", async () => {
    await render(<SignupDemand law={freezeLaw} call={null} proposal={false} />);
    await expect.element(page.getByRole("heading", { name: freezeLaw.heading })).toBeVisible();
    expect(page.getByRole("heading", { name: "Frontier AI legislation" }).query()).toBeNull();
    expect(page.getByText(/Prime Minister/).query()).toBeNull();
    expect(page.getByText("See the full proposal").query()).toBeNull();
  });

  it("says its own way to get involved", async () => {
    await render(<SignupDay march={freezeMarch} involved={<p>Email the organisers.</p>} />);
    await expect.element(page.getByText("Email the organisers.")).toBeVisible();
    expect(page.getByText(/tabling and flyering/).query()).toBeNull();
  });

  it("puts its own form in the register band", async () => {
    await render(<SignupRegister form={<p>Its own form</p>} movement="We are" />);
    await expect.element(page.getByText("Its own form")).toBeVisible();
    expect(page.getByRole("button", { name: "Register" }).query()).toBeNull();
    await expect.element(page.getByText(/We are a big tent movement/)).toBeVisible();
  });
});
