import { expect, it } from "vitest";
import { numberOf } from "./whatsapp-payloads.server";

it("gives a number as WhatsApp gives it in our international format", () => {
  expect(numberOf("447700900123")).toBe("+447700900123");
  expect(numberOf("+44 7700 900123")).toBe("+447700900123");
});
