import { BASE, expect, story, test } from "./fixtures";
import type { Section } from "./report/frames";

export const section: Section = { name: "Redirects", part: "Tools and checks", order: 20 };

// Every redirect in next.config.ts exists because a link that other people
// control was already broken once: story permalinks shared before the /stories
// → /people rename, a backlink with a space in the PDF filename, a crawled URL
// that concatenated the destination onto itself. Nothing else asserts they
// still resolve, and the matching is subtle enough (percent-encoding, escaped
// colons, Next collapsing repeated slashes) that a framework upgrade could
// quietly change it.
//
// These run over HTTP with no browser, so they cost milliseconds and have no
// frames.

const REDIRECTS = [
  {
    name: "the stories section rename",
    from: "/stories",
    to: "/people",
  },
  {
    // A real slug, so the follow-through check below lands on a real page
    // rather than a 404 that would pass the redirect but fail the user.
    name: "a shared story permalink",
    from: "/stories/harry-turnbull",
    to: "/people/harry-turnbull",
  },
  {
    name: "a backlink with a space in the PDF filename",
    from: "/pdfs/Donor%20Prospectus.pdf",
    to: "/pauseai-uk/pdfs/Donor-Prospectus.pdf",
  },
  {
    name: "a crawled URL with the destination concatenated onto itself",
    from: "/global-ai-sentiment-2026https:/pauseai.uk/global-ai-sentiment-2026",
    to: "/global-ai-sentiment-2026",
  },
  {
    name: "a picture's address from before PauseAI UK's pictures had a folder",
    from: "/images/logos/Pause-Symbol.svg",
    to: "/pauseai-uk/images/logos/Pause-Symbol.svg",
  },
  {
    name: "a picture that was in no folder at all",
    from: "/images/bristol-launch.webp",
    to: "/pauseai-uk/images/bristol-launch.webp",
  },
  {
    name: "a picture whose name has a space",
    from: "/images/local-groups/oxford/PauseAI%20Oxford.png",
    to: "/pauseai-uk/images/local-groups/oxford/PauseAI%20Oxford.png",
  },
  {
    name: "a document's address from before PauseAI UK's documents had a folder",
    from: "/pdfs/Frontier-AI-Open-Letter.pdf",
    to: "/pauseai-uk/pdfs/Frontier-AI-Open-Letter.pdf",
  },
  {
    name: "the November march's film, likewise",
    from: "/videos/march-against-ai-extinction-nov-26.mp4",
    to: "/pauseai-uk/videos/march-against-ai-extinction-nov-26.mp4",
  },
  {
    name: "the local groups' map, likewise",
    from: "/data/uk-local-groups-map.topo.json",
    to: "/pauseai-uk/data/uk-local-groups-map.topo.json",
  },
  {
    name: "PauseAI UK's icon, now among its pictures",
    from: "/favicon/favicon.svg",
    to: "/pauseai-uk/images/favicon/favicon.svg",
  },
  {
    name: "one of AI Treaty Now's pictures, from before each organisation had one folder",
    from: "/images/ai-treaty-now/logo/AI-Treaty-Now-Mark.svg",
    to: "/ai-treaty-now/images/logo/AI-Treaty-Now-Mark.svg",
  },
  {
    name: "one of the staff pages' pictures, likewise",
    from: "/images/staff/luma.png",
    to: "/shared/images/luma.png",
  },
  {
    name: "the Glasgow local group's old path, since it became the Scotland local group",
    from: "/glasgow",
    to: "/scotland",
  },
  {
    name: "the November 2026 march's page under its old /protests path",
    from: "/protests/march-against-ai-extinction-nov-26",
    to: "/demonstrations/march-against-ai-extinction-nov-26",
  },
  {
    // Temporary: there's no list of demonstrations yet, so it goes to the track record, which tells of them.
    name: "the demonstrations section, to the track record",
    from: "/demonstrations",
    to: "/track-record",
    permanent: false,
  },
  {
    // Temporary, as /demonstrations is.
    name: "the old protests section, to the track record",
    from: "/protests",
    to: "/track-record",
    permanent: false,
  },
  {
    // Temporary: the first campaign in priority order can change.
    name: "the campaigns section, to the first campaign",
    from: "/campaigns",
    to: "/campaigns/regulate-letter-pm",
    permanent: false,
  },
  {
    name: "the march's short link, to its page",
    from: "/march",
    to: "/demonstrations/march-against-ai-extinction-apr-27",
    permanent: false,
  },
  {
    name: "the march's name as a link, to its page",
    from: "/march-against-ai-extinction",
    to: "/demonstrations/march-against-ai-extinction-apr-27",
    permanent: false,
  },
];

for (const { name, from, to, permanent = true } of REDIRECTS) {
  test(`${name}: ${from}`, async ({ request }) => {
    const res = await request.get(`${BASE}${from}`, { maxRedirects: 0 });

    expect(res.status(), `${from} should be a ${permanent ? "permanent" : "temporary"} redirect`).toBe(
      permanent ? 308 : 307,
    );
    expect(res.headers()["location"]).toBe(to);
  });
}

test("The march's short link, with a source", async ({ request }) => {
  story("A /march link that says where it was shared still says so when it reaches the march page.");
  const res = await request.get(`${BASE}/march?utm_source=in`, { maxRedirects: 0 });
  expect(res.headers()["location"]).toBe("/demonstrations/march-against-ai-extinction-apr-27?utm_source=in");
});

test("The march's old link, with a source", async ({ request }) => {
  story(
    "A link to the November 2026 march under /protests that says where it was shared still says so under /demonstrations.",
  );
  const res = await request.get(`${BASE}/protests/march-against-ai-extinction-nov-26?utm_source=in`, {
    maxRedirects: 0,
  });
  expect(res.headers()["location"]).toBe("/demonstrations/march-against-ai-extinction-nov-26?utm_source=in");
});

test("A resized picture, asked for at its old address", async ({ request }) => {
  story("A page loaded before PauseAI UK's pictures had a folder still gets each picture it asks for, resized.");
  const res = await request.get(
    `${BASE}/_next/image?url=${encodeURIComponent("/images/bristol-launch.webp")}&w=640&q=75`,
  );
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/^image\//);
});

test("Every redirect, followed through", async ({ request }) => {
  story("Each redirect, followed to the end, opens a page that's there, not a missing page.");
  // A redirect pointing at a 404 is no better than the broken link it
  // replaced, so follow each one to the end.
  for (const { from, to } of REDIRECTS) {
    const res = await request.get(`${BASE}${from}`);
    expect(res.status(), `${from} → ${to} does not resolve`).toBe(200);
  }
});
