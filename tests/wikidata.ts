import { http, HttpResponse } from "msw";

type Value = { value: string };

/**
 * Wikidata, answering what the site asks of politicians: `people`, each
 * one's gender and surname by an ID, and no one a Sir or Dame. `asked` is
 * told each query for people. Whichever it's asked, it answers that query
 * alone, as Wikidata does.
 */
export function wikidataOf(people: { id: Value; gender: Value; surname?: Value }[], asked?: (query: string) => void) {
  return http.post("https://query.wikidata.org/sparql", async ({ request }) => {
    const query = new URLSearchParams(await request.text()).get("query") ?? "";
    const forPeople = query.includes("wdt:P21");
    if (forPeople) asked?.(query);
    return HttpResponse.json({ results: { bindings: forPeople ? people : [] } });
  });
}
