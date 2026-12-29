import { expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { PEOPLE, THEYWORKFORYOU, THEYWORKFORYOU_PEOPLE, WIKIDATA_QUERY } from "@/lib/politicians/wikidata";
import { wikidataAnswer, wikidataJson } from "./wikidata.server";

it("gives TheyWorkForYou's people data", async () => {
  expect(await wikidataJson(THEYWORKFORYOU_PEOPLE, THEYWORKFORYOU)).toHaveProperty("persons");
});

it("sends the query service a query, as a form, saying who we are", async () => {
  const asked: { query: string | null; agent: string | null; type: string | null }[] = [];
  server.use(
    http.post(WIKIDATA_QUERY, async ({ request }) => {
      asked.push({
        query: new URLSearchParams(await request.text()).get("query"),
        agent: request.headers.get("user-agent"),
        type: request.headers.get("content-type"),
      });
      return HttpResponse.json({ results: { bindings: [] } });
    }),
  );
  expect(await wikidataAnswer(WIKIDATA_QUERY, PEOPLE, "SELECT ?id WHERE {}")).toEqual({ results: { bindings: [] } });
  expect(asked).toEqual([
    {
      query: "SELECT ?id WHERE {}",
      agent: "PauseAI UK (https://pauseai.uk)",
      type: "application/x-www-form-urlencoded",
    },
  ]);
});

it("fails when either refuses", async () => {
  server.use(
    http.get(THEYWORKFORYOU_PEOPLE, () => new HttpResponse(null, { status: 500 })),
    http.post(WIKIDATA_QUERY, () => new HttpResponse(null, { status: 500 })),
  );
  await expect(wikidataJson(THEYWORKFORYOU_PEOPLE, THEYWORKFORYOU)).rejects.toThrow("Wikidata answered 500");
  await expect(wikidataAnswer(WIKIDATA_QUERY, PEOPLE, "SELECT ?id WHERE {}")).rejects.toThrow("Wikidata answered 500");
});
