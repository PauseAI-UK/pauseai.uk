import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { treatyHeroPhotos } from "@/lib/content/ai-treaty-now/march";
import { HERO_WIDTHS, readyPhoto } from "@/lib/content/ai-treaty-now/photos";
import styles from "../treaty.module.css";
import HeroPhotos, { HERO_FADE_SCRIPT } from "./HeroPhotos";

describe("HeroPhotos", () => {
  it("shows each photo in a quarter of its own, down the left then the right, at its position", async () => {
    const shown = await render(<HeroPhotos photos={treatyHeroPhotos} />);
    const panels = [...shown.container.querySelectorAll(`.${styles["hero-panel"]}`)];
    expect(panels).toHaveLength(treatyHeroPhotos.length);
    const images = panels.map((panel) => panel.querySelector("img")!);
    expect(images.map((image) => image.style.objectPosition)).toEqual(treatyHeroPhotos.map((p) => p.position));
    expect(images.every((image) => image.alt === "")).toBe(true);
  });

  it("shows each from its ready-made copies, AVIF first, over its preview, fetched first thing", async () => {
    const shown = await render(<HeroPhotos photos={treatyHeroPhotos} />);
    const [first] = treatyHeroPhotos;
    const ready = readyPhoto(first.src, HERO_WIDTHS);
    const picture = shown.container.querySelector("picture")!;
    expect(picture.querySelector("source")!.getAttribute("srcset")).toBe(ready.avif);
    const image = picture.querySelector("img")!;
    expect([image.getAttribute("src"), image.getAttribute("srcset"), image.getAttribute("fetchpriority")]).toEqual([
      ready.src,
      ready.webp,
      "high",
    ]);
    expect(picture.style.backgroundImage).toContain("data:image/webp;base64,");
    expect(picture.style.backgroundPosition).toBe(first.position);
  });

  it("fades each photo in as it loads, once however often its script runs", () => {
    const image = document.createElement("img");
    const hero = document.createElement("div");
    hero.setAttribute("data-hero-photos", "");
    hero.append(image);
    document.body.append(hero);
    const elsewhere = document.body.appendChild(document.createElement("img"));
    const animate = vi.spyOn(Element.prototype, "animate").mockReturnValue({} as Animation);
    new Function(HERO_FADE_SCRIPT)();
    new Function(HERO_FADE_SCRIPT)();
    image.dispatchEvent(new Event("load"));
    elsewhere.dispatchEvent(new Event("load"));
    hero.dispatchEvent(new Event("load"));
    expect(animate.mock.contexts).toEqual([image]);
    animate.mockRestore();
    hero.remove();
    elsewhere.remove();
  });
});
