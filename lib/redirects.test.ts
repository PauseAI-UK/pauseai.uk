import { describe, expect, it } from "vitest";
import { campaigns } from "@/lib/content/pauseai-uk/email-your-mp";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { PAUSEAI_UK_FILES, STAFF_IMAGES } from "@/lib/site-hosts";
import { redirectFor, redirectsOf } from "./redirects";

/** Where `path` goes at PauseAI UK's address, or `organisation`'s: its location, and whether for good. */
const at = (path: string, search = "", organisation = PAUSEAI_UK_ORGANISATION) =>
  redirectFor(redirectsOf(organisation), path, search);

/** Where `path` goes for good, at PauseAI UK's address or `organisation`'s, or undefined. */
const goes = (path: string, organisation = PAUSEAI_UK_ORGANISATION) => {
  const redirect = at(path, "", organisation);
  return redirect?.permanent ? redirect.location : redirect && `for now: ${redirect.location}`;
};

describe("redirectFor", () => {
  it("matches a path whole, a segment by :name, none or more by :name* and one or more by :name+", () => {
    const redirects = [
      { source: "/a", destination: "/b", permanent: true },
      { source: "/one/:slug", destination: "/uno/:slug", permanent: true },
      { source: "/any/:path*", destination: "/all/:path*", permanent: true },
      { source: "/some/:path+", destination: "/most/:path+", permanent: true },
    ];
    const to = (path: string) => redirectFor(redirects, path)?.location;
    expect(to("/a")).toBe("/b");
    expect(to("/a/b")).toBeUndefined();
    expect(to("/ab")).toBeUndefined();
    expect(to("/one/x")).toBe("/uno/x");
    expect(to("/one/x/y")).toBeUndefined();
    expect(to("/any")).toBe("/all");
    expect(to("/any/x/y")).toBe("/all/x/y");
    expect(to("/anything")).toBeUndefined();
    expect(to("/some")).toBeUndefined();
    expect(to("/some/x/y")).toBe("/most/x/y");
  });

  it("keeps the request's query, after the destination's own, which it doesn't override", () => {
    const redirects = [{ source: "/a", destination: "/b?type=one", permanent: false }];
    expect(redirectFor(redirects, "/a", "?utm_source=flyer")).toEqual({
      location: "/b?type=one&utm_source=flyer",
      permanent: false,
    });
    expect(redirectFor(redirects, "/a", "?type=two")?.location).toBe("/b?type=one");
    expect(redirectFor([{ source: "/a", destination: "/b", permanent: true }], "/a", "")?.location).toBe("/b");
  });

  it("takes the first that matches, and none when none does", () => {
    const redirects = [
      { source: "/a/:path*", destination: "/first", permanent: true },
      { source: "/a/b", destination: "/second", permanent: true },
    ];
    expect(redirectFor(redirects, "/a/b")?.location).toBe("/first");
    expect(redirectFor(redirects, "/c")).toBeUndefined();
  });
});

describe("PauseAI UK's redirects", () => {
  it("keep old story links, the campaigns-v2 links, PauseCon London 2027's, the Glasgow group's old path, the demonstrations' old /protests paths and London's 2027 march's old address working", () => {
    expect(goes("/stories")).toBe("/people");
    expect(goes("/stories/jane-smith")).toBe("/people/jane-smith");
    expect(goes("/campaigns-v2")).toBe(`/campaigns/${campaigns[0].slug}`);
    expect(goes("/campaigns-v2/a/write")).toBe("/campaigns/a/write");
    expect(goes("/pausecon-london-2027/sign-up")).toBe("/pausecon-uk-2027/sign-up");
    expect(goes("/api/pausecon-london-2027/register")).toBe("/api/pausecon-uk-2027/register");
    expect(goes("/glasgow")).toBe("/scotland");
    expect(goes("/protests/london")).toBe("/demonstrations/london");
    expect(at("/demonstrations/march-against-ai-extinction-apr-27", "?utm_source=flyer")).toEqual({
      location: "/demonstrations/march-to-freeze-ai-mar-27?utm_source=flyer",
      permanent: true,
    });
  });

  it("send some addresses on for now, as where they go can change", () => {
    expect(goes("/demonstrations")).toBe("for now: /track-record");
    expect(goes("/protests")).toBe("for now: /track-record");
    expect(goes("/campaigns")).toBe(`for now: /campaigns/${campaigns[0].slug}`);
    expect(at("/march", "?utm_source=flyer")).toEqual({
      location: "/demonstrations/march-to-freeze-ai-mar-27?utm_source=flyer",
      permanent: false,
    });
    expect(goes("/march-against-ai-extinction")).toBe("for now: /demonstrations/march-to-freeze-ai-mar-27");
  });

  it("send the staff pages' folders with no page of their own to the page above", () => {
    expect(goes("/staff/supporters/campaigns/letters")).toBe("/staff/supporters/campaigns");
    expect(goes("/staff/politicians/correspondence/one-off")).toBe("/staff/politicians/correspondence?type=one-off");
  });

  it("mend a crawled address joined onto itself, with its slashes as the crawler sent them or as one", () => {
    expect(goes("/global-ai-sentiment-2026https://pauseai.uk/global-ai-sentiment-2026")).toBe(
      "/global-ai-sentiment-2026",
    );
    expect(goes("/global-ai-sentiment-2026https:/pauseai.uk/global-ai-sentiment-2026")).toBe(
      "/global-ai-sentiment-2026",
    );
  });

  it("send a file's address from before each organisation had a folder to the same file in its folder", () => {
    expect(goes("/images/logos/Pause-Symbol.svg")).toBe("/pauseai-uk/images/logos/Pause-Symbol.svg");
    expect(goes("/images/local-groups/oxford/PauseAI%20Oxford.png")).toBe(
      "/pauseai-uk/images/local-groups/oxford/PauseAI%20Oxford.png",
    );
    expect(goes("/pdfs/Frontier-AI-Open-Letter.pdf")).toBe("/pauseai-uk/pdfs/Frontier-AI-Open-Letter.pdf");
    expect(goes("/pdfs/Donor%20Prospectus.pdf")).toBe("/pauseai-uk/pdfs/Donor-Prospectus.pdf");
    expect(goes("/videos/march.mp4")).toBe("/pauseai-uk/videos/march.mp4");
    expect(goes("/data/map.topo.json")).toBe("/pauseai-uk/data/map.topo.json");
    expect(goes("/favicon/favicon.svg")).toBe("/pauseai-uk/images/favicon/favicon.svg");
    // A folder whose name only starts as the staff pages' did is PauseAI UK's.
    expect(goes("/images/staffing/rota.png")).toBe("/pauseai-uk/images/staffing/rota.png");
  });

  it("leave a page or file where it is now alone", () => {
    for (const path of ["/", "/people", "/donate", `${PAUSEAI_UK_FILES}/images/logo.svg`, `${STAFF_IMAGES}/luma.png`]) {
      expect(goes(path)).toBeUndefined();
    }
  });
});

describe("every organisation's redirects", () => {
  it("send the staff pages' pictures from their old addresses, at each organisation's address", () => {
    for (const organisation of [PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION]) {
      expect(goes("/images/staff/luma.png", organisation)).toBe(`${STAFF_IMAGES}/luma.png`);
      expect(goes("/staff/supporters/campaigns/letters", organisation)).toBe("/staff/supporters/campaigns");
    }
  });

  it("are all March to Freeze AI has: none of PauseAI UK's own", () => {
    for (const path of ["/stories", "/march", "/images/logos/Pause-Symbol.svg", "/pdfs/Donor%20Prospectus.pdf"]) {
      expect(goes(path, ALLIANCE_ORGANISATION)).toBeUndefined();
    }
  });
});
