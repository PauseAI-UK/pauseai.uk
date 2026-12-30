import { staffHref } from "@/lib/staff-links";
import { expect, it } from "vitest";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { expectRedirect } from "@/tests/next-headers";
import { createConference } from "./records.server";
import { staffConferenceId } from "./staff-address.server";

const review = (id: number) => staffHref.reviewConference(id);

describeWithDatabase("staffConferenceId", () => {
  useTestDatabase();

  it("reads an ID, whether or not there's a conference with it", async () => {
    expect(await staffConferenceId("42", review)).toBe(42);
  });

  it("redirects a slug to the page by the conference's ID", async () => {
    const made = await createConference("pausecon", { name: "PauseCon", nights: [], events: [] }, "jo@pauseai.uk");
    const id = made.saved ? made.id : 0;
    expect(await expectRedirect(() => staffConferenceId("pausecon", review))).toBe(staffHref.reviewConference(id));
  });

  it("is a 404 for a slug no conference has", async () => {
    await expect(staffConferenceId("nothing", review)).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });
});
