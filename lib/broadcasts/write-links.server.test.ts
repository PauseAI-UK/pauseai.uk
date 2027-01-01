import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { firstProvider, type Channel } from "@/lib/providers";
import { beforeEach, expect, it, vi } from "vitest";
import { addRow, describeWithDatabase, importFromLuma, useTestDatabase } from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import { sql } from "@/tests/build";
import { testSite } from "@/tests/site";
import { addFollower } from "@/tests/broadcast-fixtures";
import { hashOf } from "@/lib/supporters/preference-links.server";
import { GET } from "@/app/(sites)/pauseai-uk/(site)/write/[token]/[slug]/route";
import { HAS_MP } from "./broadcasts";
import { createCampaign } from "@/lib/campaigns/made-campaigns.server";
import { withWriteLinks, writeLinkPath } from "./write-links.server";

beforeEach(() => vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk"));

/** Where M1 1AE is, as postcodes.io placed it: a postcode places someone only once it's placed. */
const placeM1 = () =>
  addRow("postcode_places", {
    postcode: "M11AE",
    latitude: 53.4794,
    longitude: -2.2353,
    place: "Manchester",
    region: "england",
  });

/**
 * A copy of a broadcast to `supporter`, named `name` as sending kept it, sent
 * `daysAgo` to `address` by `channel`: its link's token.
 */
async function copyTo(
  supporter: number | null,
  name: string | null,
  { daysAgo = 1, address = "jane@example.com", channel = "email" as Channel } = {},
): Promise<string> {
  const { id } = await addRow("mailings", {
    provider: firstProvider(PAUSEAI_UK_ORGANISATION, channel)!,
    title: "",
    topic: "newsletter",
    channel,
    filter: {},
    body: {},
    created_by: "staff@pauseai.uk",
  });
  await addRow("broadcast_messages", {
    mailing_id: id,
    supporter_id: supporter,
    address: supporter ? address : null,
    merge_values: supporter ? { name, values: {}, meets: [] } : null,
    link_token_hash: hashOf(`tok-${id}`),
    sent_at: sql(`now() - make_interval(days => ${daysAgo})`),
  });
  return `tok-${id}`;
}

it("gives someone with an MP a link to write to them in each campaign the words link to, by their copy's token", async () => {
  const site = await testSite();
  const merge = { name: "Jane Smith", values: { mpName: "Lucy Powell" }, meets: [HAS_MP] };
  const fields = ["firstName", "mpName", "mpLink:support-sobel-bill", "mpLink:made-by-staff"];
  expect(withWriteLinks(site, merge, "tok-1", fields)).toEqual({
    name: "Jane Smith",
    values: {
      mpName: "Lucy Powell",
      "mpLink:support-sobel-bill": "https://pauseai.uk/write/tok-1/support-sobel-bill",
      "mpLink:made-by-staff": "https://pauseai.uk/write/tok-1/made-by-staff",
    },
    meets: [HAS_MP],
  });
  // Someone with no MP is never sent one.
  const without = { values: {}, meets: [] };
  expect(withWriteLinks(site, without, "tok-1", fields)).toBe(without);
});

describeWithDatabase("where a link to write to their MP goes", () => {
  useTestDatabase();

  it("opens the campaign with the name and postcode of the supporter whose copy it's in, after its #", async () => {
    await placeM1();
    const jane = await addFollower("usr-1", "jane@example.com", "Jane Smith", { postcode: "M1 1AE" });
    const token = await copyTo(jane, "Jane Smith");
    expect(await writeLinkPath(token, "support-sobel-bill")).toBe(
      "/campaigns/support-sobel-bill#name=Jane+Smith&postcode=M1+1AE&email=jane%40example.com",
    );
  });

  it("fills in the first line of their address too, the latest they gave with the postcode that places them", async () => {
    await placeM1();
    const jane = await addFollower("usr-1", "jane@example.com", "Jane Smith", {
      postcode: "M1 1AE",
      addressFirstLine: "1 Example Street",
    });
    const token = await copyTo(jane, "Jane Smith");
    expect(await writeLinkPath(token, "support-sobel-bill")).toBe(
      "/campaigns/support-sobel-bill#name=Jane+Smith&address=1+Example+Street&postcode=M1+1AE&email=jane%40example.com",
    );
    // A letter she wrote since, from the same postcode typed another way, gives the newer first line; and two
    // given at once, the first of them in order, so every read gives the same.
    const letter = async (address: string, postcode: string, at: string) => {
      const entry = await addRow("form_entries", {
        created_at: at,
        email: "jane@example.com",
        address_first_line: address,
        postcode,
        contact_consent: true,
      });
      await addRow("supporter_links", {
        supporter_id: jane,
        form_entry_id: entry.id,
        matched_value: "jane@example.com",
      });
    };
    await letter("2 New Road", "m11ae", "2026-09-25T10:00:00Z");
    await letter("2 Newer Road", "m1 1ae", "2026-09-25T10:00:00Z");
    expect(await writeLinkPath(token, "support-sobel-bill")).toBe(
      "/campaigns/support-sobel-bill#name=Jane+Smith&address=2+New+Road&postcode=M1+1AE&email=jane%40example.com",
    );
  });

  it("fills in the email an email's copy went to, and for a text's, the newest we saw from them", async () => {
    await placeM1();
    const jane = await addFollower("usr-1", "jane@example.com", "Jane Smith", { postcode: "M1 1AE" });
    expect(
      await writeLinkPath(await copyTo(jane, "Jane Smith", { address: "jane.work@example.com" }), "support-sobel-bill"),
    ).toBe("/campaigns/support-sobel-bill#name=Jane+Smith&postcode=M1+1AE&email=jane.work%40example.com");
    const byText = { address: "+447700900123", channel: "text" as const };
    expect(await writeLinkPath(await copyTo(jane, "Jane Smith", byText), "support-sobel-bill")).toBe(
      "/campaigns/support-sobel-bill#name=Jane+Smith&postcode=M1+1AE&email=jane%40example.com",
    );
  });

  it("leaves out a first line she gave with another postcode, as an address she's left", async () => {
    // The import places both postcodes, as postcodes.io does.
    const jane = await addFollower("usr-1", "jane@example.com", "Jane Smith", {
      postcode: "M1 1AE",
      addressFirstLine: "1 Example Street",
    });
    // Since, she registered for another event, giving a postcode in Leeds and no address with it.
    const later = lumaGuest(
      "evt-2",
      { name: "Jane Smith", email: "jane@example.com", user: "usr-1" },
      "2026-09-28T10:00:00Z",
    );
    await importFromLuma({
      events: [
        lumaEvent("evt-2", "evt-2", "2026-10-08T18:00:00Z", null, {
          guests: [{ ...later, registration_answers: [{ label: "What's your postcode?", value: "LS1 1AA" }] }],
        }),
      ],
    });
    expect(await writeLinkPath(await copyTo(jane, "Jane Smith"), "support-sobel-bill")).toBe(
      "/campaigns/support-sobel-bill#name=Jane+Smith&postcode=LS1+1AA&email=jane%40example.com",
    );
  });

  it("fills in what it knows: no postcode or address for someone placed by an event, no name for someone with none", async () => {
    const sam = await addFollower("usr-2", "sam@example.com", "Sam", { addressFirstLine: "3 Other Road" });
    const toSam = { address: "sam@example.com" };
    expect(await writeLinkPath(await copyTo(sam, "Sam", toSam), "support-sobel-bill")).toBe(
      "/campaigns/support-sobel-bill#name=Sam&email=sam%40example.com",
    );
    expect(await writeLinkPath(await copyTo(sam, null, toSam), "support-sobel-bill")).toBe(
      "/campaigns/support-sobel-bill#email=sam%40example.com",
    );
  });

  it("opens the campaign with nothing filled in for an unknown token, an old copy or an erased supporter", async () => {
    await placeM1();
    const jane = await addFollower("usr-1", "jane@example.com", "Jane Smith", { postcode: "M1 1AE" });
    expect(await writeLinkPath("nobody's", "support-sobel-bill")).toBe("/campaigns/support-sobel-bill");
    expect(await writeLinkPath(await copyTo(jane, "Jane Smith", { daysAgo: 40 }), "support-sobel-bill")).toBe(
      "/campaigns/support-sobel-bill",
    );
    expect(await writeLinkPath(await copyTo(null, null), "support-sobel-bill")).toBe("/campaigns/support-sobel-bill");
  });

  it("goes to the campaigns' own page for a campaign with no page now", async () => {
    expect(await writeLinkPath("nobody's", "an-old-campaign")).toBe("/campaigns");
    expect(await writeLinkPath("nobody's", "pauseai-info-liability")).toBe("/campaigns");
  });

  it("opens a campaign staff made, at its page", async () => {
    const sam = await addFollower("usr-2", "sam@example.com", "Sam");
    const slug = "stop-the-race";
    await createCampaign(slug, { title: "Stop the race", ask: null }, "jo@pauseai.uk");
    expect(await writeLinkPath(await copyTo(sam, "Sam", { address: "sam@example.com" }), slug)).toBe(
      "/campaigns/stop-the-race#name=Sam&email=sam%40example.com",
    );
  });

  it("is a redirect, by its route", async () => {
    await placeM1();
    const jane = await addFollower("usr-1", "jane@example.com", "Jane Smith", { postcode: "M1 1AE" });
    const token = await copyTo(jane, "Jane Smith");
    const response = await GET(new Request(`https://pauseai.uk/write/${token}/support-sobel-bill`), {
      params: Promise.resolve({ token, slug: "support-sobel-bill" }),
    });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "https://pauseai.uk/campaigns/support-sobel-bill#name=Jane+Smith&postcode=M1+1AE&email=jane%40example.com",
    );
  });
});
