import { afterEach, describe, expect, it, vi } from "vitest";
import { sendPauseConSignUp } from "./sign-up";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sendPauseConSignUp", () => {
  it("posts the form to PauseCon's endpoint and gives back its answer", async () => {
    const fetch = vi.spyOn(window, "fetch").mockResolvedValue(Response.json({ ok: false, reason: "already" }));
    expect(await sendPauseConSignUp({ name: "Ali Khan" })).toEqual({ ok: false, reason: "already" });
    expect(fetch).toHaveBeenCalledWith("/api/pausecon-london-2027/sign-up", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"name":"Ali Khan"}',
    });
  });

  it("throws when the server errs, as there's no answer to give", async () => {
    vi.spyOn(window, "fetch").mockResolvedValue(new Response("Internal Server Error", { status: 500 }));
    await expect(sendPauseConSignUp({})).rejects.toThrow("/api/pausecon-london-2027/sign-up answered 500");
  });
});
