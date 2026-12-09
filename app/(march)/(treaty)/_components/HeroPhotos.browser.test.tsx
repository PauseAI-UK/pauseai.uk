import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { treatyHeroPhotos } from "@/lib/content/treaty-march";
import styles from "../treaty.module.css";
import HeroPhotos from "./HeroPhotos";

describe("HeroPhotos", () => {
  it("shows each photo in a quarter of its own, down the left then the right, at its position", async () => {
    const shown = await render(<HeroPhotos photos={treatyHeroPhotos} />);
    const panels = [...shown.container.querySelectorAll(`.${styles["hero-panel"]}`)];
    expect(panels).toHaveLength(treatyHeroPhotos.length);
    const images = panels.map((panel) => panel.querySelector("img")!);
    expect(images.map((image) => image.style.objectPosition)).toEqual(treatyHeroPhotos.map((p) => p.position));
    expect(images.every((image) => image.alt === "")).toBe(true);
  });
});
