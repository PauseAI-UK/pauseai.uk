import { expect, it } from "vitest";
import { EDM_ANSWER } from "@/lib/server/fixtures/politician-lists";
import { edmSigners } from "./edm";

it("reads each signer's ID, name and day, leaving out those who withdrew", () => {
  expect(edmSigners(EDM_ANSWER)).toEqual([
    { id: 90002, name: "Polly Placeholder", date: "2026-11-09" },
    { id: 90003, name: "Mo Example", date: "2026-11-11" },
  ]);
});
