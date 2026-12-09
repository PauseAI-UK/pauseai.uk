import { describe, expect, it, vi } from "vitest";
import { asText } from "./db-text";

describe("asText", () => {
  it("gives NULL for null and undefined, and the text of strings, numbers, booleans and big integers", () => {
    expect([null, undefined, "a", 1.5, true, false, BigInt(12)].map(asText)).toEqual([
      null,
      null,
      "a",
      "1.5",
      "true",
      "false",
      "12",
    ]);
  });

  it("writes an object as its JSON, and leaves a string of JSON as it is", () => {
    expect(asText({ a: [1, "b"] })).toBe('{"a":[1,"b"]}');
    expect(asText('{"a":1}')).toBe('{"a":1}');
  });

  it("writes bytes in hex", () => {
    expect(asText(Buffer.from([1, 255]))).toBe("\\x01ff");
    expect(asText(new Uint8Array([2, 3]).subarray(1))).toBe("\\x03");
  });

  it("writes a date in this process's time zone, with its offset", () => {
    vi.stubEnv("TZ", "UTC");
    try {
      expect(asText(new Date("2026-12-09T14:05:06.007Z"))).toBe("2026-12-09T14:05:06.007+00:00");
      vi.stubEnv("TZ", "Asia/Kolkata");
      expect(asText(new Date("2026-12-09T14:05:06.007Z"))).toBe("2026-12-09T19:35:06.007+05:30");
      vi.stubEnv("TZ", "America/St_Johns");
      expect(asText(new Date("2026-12-09T14:05:06.007Z"))).toBe("2026-12-09T10:35:06.007-03:30");
      vi.stubEnv("TZ", "UTC");
      expect(asText(new Date("-000099-03-04T00:00:00Z"))).toBe("0100-03-04T00:00:00.000+00:00 BC");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("writes an array as a literal, quoting and escaping each element, nested and with nulls and bytes", () => {
    expect(asText([true, false])).toBe('{"true","false"}');
    expect(asText(['say "hi"', "back\\slash", null, undefined])).toBe('{"say \\"hi\\"","back\\\\slash",NULL,NULL}');
    expect(
      asText([
        [1, 2],
        [3, 4],
      ]),
    ).toBe('{{"1","2"},{"3","4"}}');
    expect(asText([Buffer.from([10])])).toBe("{\\\\x0a}");
    expect(asText([{ a: 1 }])).toBe('{"{\\"a\\":1}"}');
    expect(asText([])).toBe("{}");
  });
});
