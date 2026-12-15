import { SUPPORTER_BADGES } from "@/lib/supporters/supporters";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { listFilters } from "./staff-list-filters";
import { SUPPORTER_FILTERS } from "@/lib/supporters/list-filters";
import { defineStaffList } from "./staff-lists";
import { supportersCopy } from "@/lib/supporters/copy";

const LIST = defineStaffList({
  path: "/staff/things",
  params: { colour: "many", size: "one", tag: "many" },
});

describe("listFilters", () => {
  it("names each filter by its parameter, in their order, one the URL gives more than once repeating", () => {
    const filters = listFilters(LIST, ({ tags }: { tags: string[] }) => ({
      size: { label: "Size", options: [] },
      colour: { label: "Colour", options: [] },
      tag: { label: "Tag", options: tags.map((value) => ({ value, label: value })) },
    }));
    expect(filters({ tags: ["red"] })).toEqual([
      { name: "size", label: "Size", options: [] },
      { name: "colour", label: "Colour", options: [], repeat: true },
      { name: "tag", label: "Tag", options: [{ value: "red", label: "red" }], repeat: true },
    ]);
    // Only the list's own parameters are filters.
    // @ts-expect-error: the list has no "shape"
    listFilters(LIST, () => ({ shape: { label: "Shape", options: [] } }));
  });
});

describe("SUPPORTER_FILTERS", () => {
  const near = (found?: Parameters<typeof SUPPORTER_FILTERS>[0]["found"], text = "Leeds") =>
    SUPPORTER_FILTERS({
      badges: SUPPORTER_BADGES,
      events: [],
      campaigns: [],
      mps: [],
      organisation: PAUSEAI_UK_ORGANISATION,
      near: text,
      found,
    }).find((filter) => filter.name === "near")!.options;
  const copy = supportersCopy.supporters.filters;

  it("says the Near filter's place as found, as typed before it's looked up, or that it couldn't be found", () => {
    expect(near({ place: "Leeds, West Yorkshire", latitude: 53.8, longitude: -1.5, region: "england" })).toEqual([
      { value: "Leeds", label: "Leeds, West Yorkshire" },
    ]);
    expect(near()).toEqual([{ value: "Leeds", label: "Leeds" }]);
    expect(near(null)).toEqual([{ value: "Leeds", label: copy.notFound("Leeds") }]);
    expect(near("failed")).toEqual([{ value: "Leeds", label: copy.failed("Leeds") }]);
    expect(near(undefined, "")).toEqual([]);
  });

  it("puts each list of the Consent filter under its way, with its channel's icon when it's given one", () => {
    const contact = (channelIcon?: (channel: string) => string) =>
      SUPPORTER_FILTERS({
        badges: SUPPORTER_BADGES,
        events: [],
        campaigns: [],
        mps: [],
        organisation: PAUSEAI_UK_ORGANISATION,
        near: "",
        channelIcon,
      }).find((filter) => filter.name === "contact")!;
    const { ways, wayChips } = copy;
    expect(contact().options[0].group).toEqual({ label: ways.email, icon: undefined, chip: wayChips.email });
    expect(contact((channel) => `icon of ${channel}`).options.map((option) => option.group)).toEqual([
      ...[1, 2, 3].map(() => ({ label: ways.email, icon: "icon of email", chip: wayChips.email })),
      ...[1, 2, 3].map(() => ({ label: ways.text, icon: "icon of text", chip: wayChips.text })),
      { label: ways.call, icon: "icon of call", chip: wayChips.call },
    ]);
    // Each list a value of a yes to each of its topics, one at a time, a chip for each way, and a "?" given it.
    expect(contact().options.map((option) => option.value)).toContain("text:newsletter:yes text:events:yes");
    expect(contact().repeat).toBe(true);
    expect(contact().oneAtATime).toBe(true);
    const helped = SUPPORTER_FILTERS({
      badges: SUPPORTER_BADGES,
      events: [],
      campaigns: [],
      mps: [],
      organisation: PAUSEAI_UK_ORGANISATION,
      near: "",
      listHelp: (list) => `? ${list}`,
    });
    expect(helped.find((f) => f.name === "contact")!.options.map((option) => option.help)).toContain("? updates-luma");
  });
});
