// Where the March to Freeze AI's form's routes are, from whichever march's
// page it's on: each sign-up's, and the one that offers a country's cities.
import { getJson, postJson } from "@/lib/ask-server";
import type { FreezeSignupId } from "@/lib/events/freeze-signups";
import type { PageCity } from "@/lib/events/march-places";
import type { MarchRegisterResult } from "@/lib/march-registration";
import type { CitiesOffered, OfferedCity } from "@/lib/supporters/cities";
import { routeBeside } from "./route-beside";

/** Where `route` is for the page of each city's march, at `pathname`: in PauseAI UK's API, or beside March to Freeze AI's page. */
const ROUTES: Record<PageCity, (pathname: string, route: string) => string> = {
  london: (_pathname, route) => `/api/march/${route}`,
  "san-francisco": routeBeside,
};

/** Where sign-up `id` is sent from the page of the march in `own`, at `pathname`: that march's own to `register`, and every other to one under it, by its id. */
export const registerPath = (own: PageCity, pathname: string, id: FreezeSignupId) =>
  ROUTES[own](pathname, id === own ? "register" : `register/${id}`);

/** Where the page of the march in `own`, at `pathname`, asks for the cities of `country` that match `typed`. */
export const citiesPath = (own: PageCity, pathname: string, country: string, typed: string) =>
  `${ROUTES[own](pathname, "cities")}?${new URLSearchParams({ country, q: typed })}`;

/**
 * Sends the form to sign-up `id`'s route, from the page of the march in
 * `own`, and gives back its answer. Throws when there's no answer to give:
 * offline, or the server erred.
 */
export function registerForFreezeMarch(
  own: PageCity,
  id: FreezeSignupId,
  input: unknown,
): Promise<MarchRegisterResult> {
  return postJson(registerPath(own, window.location.pathname, id), input);
}

/**
 * Asks the site for the cities of the country with the code `country` that
 * match what's `typed`, from the page of the march in `own`. Throws as
 * registerForFreezeMarch() does.
 */
export async function findFreezeCities(own: PageCity, country: string, typed: string): Promise<OfferedCity[]> {
  return (await getJson<CitiesOffered>(citiesPath(own, window.location.pathname, country, typed))).cities;
}
