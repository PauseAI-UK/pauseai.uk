import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { freezeSite } from "@/lib/content/safeai-us/march";
import FreezeFilm from "./FreezeFilm";

/** Says whether half the film is on screen, as the browser would. */
let onScreen: (isIntersecting: boolean) => void;
const observe = vi.fn();
const disconnect = vi.fn();
let paused: boolean;
const play = vi.fn();
const pause = vi.fn();

const film = () => page.getByLabelText(freezeSite.name).element() as HTMLVideoElement;

describe("FreezeFilm", () => {
  beforeEach(() => {
    paused = true;
    play.mockImplementation(async () => void (paused = false));
    pause.mockImplementation(() => void (paused = true));
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(pause);
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockImplementation(() => paused);
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          onScreen = (isIntersecting) =>
            callback([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver);
        }
        observe = observe;
        disconnect = disconnect;
      },
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("has controls, no sound and its still behind it, and loads nothing of the film before it plays", async () => {
    await render(<FreezeFilm />);
    expect(film().controls).toBe(true);
    expect(film().muted).toBe(true);
    expect(film().preload).toBe("none");
    expect(film().poster).toMatch(/^data:/);
    expect(film().parentElement!.querySelector("img")!.loading).toBe("lazy");
  });

  it("plays once it's on screen, pauses when it's scrolled away, and carries on when it's back", async () => {
    const { unmount } = await render(<FreezeFilm />);
    expect(observe).toHaveBeenCalledWith(film());
    onScreen(false);
    expect(play).not.toHaveBeenCalled();
    onScreen(true);
    expect(play).toHaveBeenCalledTimes(1);
    onScreen(false);
    expect(paused).toBe(true);
    onScreen(true);
    expect(play).toHaveBeenCalledTimes(2);
    await unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it("stays paused once the visitor pauses it", async () => {
    await render(<FreezeFilm />);
    onScreen(true);
    paused = true;
    onScreen(false);
    onScreen(true);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("plays on out of sight once the visitor turns its sound on", async () => {
    await render(<FreezeFilm />);
    onScreen(true);
    film().muted = false;
    onScreen(false);
    expect(pause).not.toHaveBeenCalled();
  });

  it("waits to be played in a browser that won't start a film by itself", async () => {
    play.mockRejectedValue(new DOMException("Not allowed", "NotAllowedError"));
    await render(<FreezeFilm />);
    onScreen(true);
    await expect.poll(() => play.mock.settledResults[0]?.type).toBe("rejected");
    expect(paused).toBe(true);
  });

  it("waits to be played for a visitor who asked for less motion", async () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
    await render(<FreezeFilm />);
    expect(observe).not.toHaveBeenCalled();
  });

  it("waits to be played in a browser with IntersectionObserver turned off", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    await render(<FreezeFilm />);
    expect(film().controls).toBe(true);
    expect(observe).not.toHaveBeenCalled();
  });
});
