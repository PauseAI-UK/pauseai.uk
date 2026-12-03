import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { getEventHostsAndQuestions } from "./luma-event.server";

const GET = "https://public-api.luma.com/v1/events/get";

describe("getEventHostsAndQuestions", () => {
  beforeEach(() => vi.stubEnv("LUMA_API_KEY", "k"));
  afterEach(() => vi.unstubAllEnvs());

  it("asks for the event and gives its hosts, a name empty where Luma has none, skipping one without an ID or email", async () => {
    let asked: string | null = null;
    server.use(
      http.get(GET, ({ request }) => {
        asked = new URL(request.url).searchParams.get("event_id");
        return HttpResponse.json(
          {
            hosts: [
              { id: "usr-1", email: "jane.smith@example.com", name: "Jane Smith", first_name: "Jane" },
              { id: "usr-2", email: "john.smith@example.com", name: null },
              { id: "usr-3", email: null, name: "No Email" },
              { email: "no.id@example.com", name: "No ID" },
              null,
            ],
          },
          { headers: { "x-ratelimit-remaining": "120" } },
        );
      }),
    );
    expect(await getEventHostsAndQuestions("evt-1")).toEqual({
      entries: [
        { userId: "usr-1", email: "jane.smith@example.com", name: "Jane Smith" },
        { userId: "usr-2", email: "john.smith@example.com", name: "" },
      ],
      questions: [],
      remaining: 120,
    });
    expect(asked).toBe("evt-1");
  });

  it("gives the labels of the questions it asks, in Luma's order, skipping one with no label", async () => {
    server.use(
      http.get(GET, () =>
        HttpResponse.json({
          registration_questions: [
            { id: "q-1", label: " What's your postcode? ", question_type: "text" },
            { id: "q-2", label: "First line of your address" },
            { id: "q-3", label: " " },
            { id: "q-4" },
            { id: "q-5", label: 5 },
            null,
          ],
        }),
      ),
    );
    expect((await getEventHostsAndQuestions("evt-1")).questions).toEqual([
      "What's your postcode?",
      "First line of your address",
    ]);
  });

  it("gives none when Luma lists none, and throws as Luma's other calls do", async () => {
    server.use(http.get(GET, () => HttpResponse.json({ registration_questions: null })));
    expect(await getEventHostsAndQuestions("evt-1")).toEqual({ entries: [], questions: [], remaining: undefined });
    server.use(http.get(GET, () => new HttpResponse(null, { status: 429 })));
    await expect(getEventHostsAndQuestions("evt-1")).rejects.toMatchObject({ kind: "rate-limited" });
  });
});
