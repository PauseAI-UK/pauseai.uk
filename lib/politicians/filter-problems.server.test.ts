import { expect, it } from "vitest";
import { addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { politiciansFilterProblems } from "./filter-problems.server";

describeWithDatabase("politiciansFilterProblems", () => {
  useTestDatabase();

  it("finds nothing wrong with a politicians filter of values the site knows, left out or not", async () => {
    await addTestPolitician({ party: "Labour" });
    expect(
      await politiciansFilterProblems({
        params: {
          q: "anything at all",
          house: "lords",
          status: "any",
          party: ["Labour", "!Labour"],
          flag: "!test",
          nation: "wales",
          email: "yes",
          ask: "frontier-ai-letter",
          answer: "signed",
        },
      }),
    ).toEqual([]);
    expect(await politiciansFilterProblems({ params: { answer: "going" } })).toEqual([]);
    // Any reply, those invited, and those never asked, as the answer's choices have them.
    expect(
      await politiciansFilterProblems({
        params: { ask: "frontier-ai-letter", answer: ["replied", "invited", "never"] },
      }),
    ).toEqual([]);
    // Answers paired with their asks, found or left out.
    expect(
      await politiciansFilterProblems({
        params: {
          ask: ["frontier-ai-letter", "controlai-letter"],
          answer: ["frontier-ai-letter.signed", "!controlai-letter.signed", "controlai-letter.never"],
        },
      }),
    ).toEqual([]);
  });

  it("names each politician ticked who isn't one any more", async () => {
    const polly = await addTestPolitician();
    expect(await politiciansFilterProblems({ params: {}, picked: { ids: [polly, 999999] } })).toEqual([
      "person=999999",
    ]);
  });

  it("names each value of a politicians filter the site doesn't know", async () => {
    expect(
      await politiciansFilterProblems({
        params: {
          house: "moon",
          party: ["Gone Party", "!Old Party"],
          flag: "shiny",
          ask: "frontier-ai-letter",
          answer: "going",
        },
      }),
    ).toEqual(["house=moon", "party=Gone Party", "party=!Old Party", "flag=shiny", "answer=going"]);
    // An answer paired with an ask not chosen, or one its kind doesn't allow.
    expect(
      await politiciansFilterProblems({
        params: { ask: "frontier-ai-letter", answer: ["controlai-letter.signed", "frontier-ai-letter.going"] },
      }),
    ).toEqual(["answer=controlai-letter.signed", "answer=frontier-ai-letter.going"]);
    expect(await politiciansFilterProblems({ params: { ask: "no-such-ask", status: "asleep" } })).toEqual([
      "ask=no-such-ask",
      "status=asleep",
    ]);
  });

  it("knows the windows its date filter offers, and names any other", async () => {
    expect(await politiciansFilterProblems({ params: { agreed: "90" } })).toEqual([]);
    expect(await politiciansFilterProblems({ params: { agreed: "a while" } })).toEqual(["agreed=a while"]);
  });
});
