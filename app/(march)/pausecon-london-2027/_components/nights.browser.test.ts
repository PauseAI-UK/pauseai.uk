import { afterEach, describe, expect, it, vi } from "vitest";
import { sendPauseConNights } from "./nights";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sendPauseConNights", () => {
  it("posts the form to PauseCon's nights endpoint and gives back its answer", async () => {
    const fetch = vi.spyOn(window, "fetch").mockResolvedValue(Response.json({ ok: false, reason: "sent" }));
    expect(await sendPauseConNights({ token: "tok" })).toEqual({ ok: false, reason: "sent" });
    expect(fetch).toHaveBeenCalledWith("/api/pausecon-london-2027/nights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"token":"tok"}',
    });
  });
});
