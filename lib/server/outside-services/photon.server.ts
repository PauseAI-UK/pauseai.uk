import "server-only";
import { z } from "zod";
import { OutsideBinding } from "./outside-binding.server";
import { photonFake } from "@/lib/server/fixtures/fakes/places";

// Photon (https://photon.komoot.io), komoot's free geocoder built on
// OpenStreetMap, which needs no key and copes with typos: the places that
// match some words, and the address at a point. Its public server makes no
// promises, so a caller carries on without it (lib/broadcasts/places.server.ts).

class Photon extends OutsideBinding {
  readonly service = "photon";
  readonly hosts = ["photon.komoot.io"];
  readonly fake = photonFake;
  readonly keyFrom = null;
}

const photon = new Photon();

/** A place Photon knows: its OpenStreetMap name, its address written as a UK one is, and its point. */
export type PhotonPlace = { name: string; address: string; latitude: number; longitude: number };

/** What Photon knows of a point: the name of what's there, if it has one, and its address. */
export type PhotonPoint = { name?: string; address: string };

/** A feature's properties, as far as we read them (https://github.com/komoot/photon). */
const PROPERTIES = z.object({
  // Photon gives only what OpenStreetMap has of a place, so any of these can be missing.
  name: z.string().optional(),
  housenumber: z.string().optional(),
  street: z.string().optional(),
  locality: z.string().optional(),
  district: z.string().optional(),
  city: z.string().optional(),
  postcode: z.string().optional(),
  country: z.string().optional(),
  countrycode: z.string().optional(),
});
type Properties = z.infer<typeof PROPERTIES>;

/** What Photon answers: the places it found, each with its point, longitude first. */
const FOUND = z.object({
  features: z.array(
    z.object({ geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }), properties: PROPERTIES }),
  ),
});
type Feature = z.infer<typeof FOUND>["features"][number];

/** How many matches a search gives. */
const MATCHES = 8;

/**
 * Where searches look: a box round the UK, Northern Ireland and the
 * islands with it, west, south, east, north, so "Victoria Park" finds only
 * ours, as a text's place is somewhere its supporters can go. Within it,
 * they lean towards the middle of Great Britain.
 */
const UK = { bbox: "-8.7,49.8,1.8,60.9", lat: "54", lon: "-2.5", zoom: "6" };

/**
 * A feature's address as a UK one is written: its street, with its number,
 * the part of town, then the town and postcode, and the country only if
 * it's not ours. Empty where Photon gives none of these.
 */
function addressOf(p: Properties): string {
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  const town = [p.city, p.postcode].filter(Boolean).join(" ");
  const country = p.countrycode === "GB" ? undefined : p.country;
  return [street, p.locality ?? p.district, town, country].filter(Boolean).join(", ");
}

/**
 * Photon's features, from its answer, or a failure for one that isn't ok.
 * Its public server is often busy for a moment, which the binding asks
 * again after, as long as someone waiting on the page can wait.
 */
async function features(url: string): Promise<Feature[]> {
  const res = await photon.ask(url, {
    asked: new URL(url).pathname,
    headers: { accept: "application/json" },
  });
  return (await photon.json(res, FOUND, new URL(url).pathname)).features;
}

/**
 * The places that match some words, best first, those without a name left
 * out, as there's nothing to call them, and each name and address given once,
 * as OpenStreetMap can have one place as several features.
 */
export async function searchPhoton(words: string): Promise<PhotonPlace[]> {
  const query = new URLSearchParams({ q: words, limit: String(MATCHES), lang: "en", ...UK });
  const found = await features(`https://photon.komoot.io/api/?${query}`);
  const places = found.flatMap(({ geometry, properties }) =>
    properties.name
      ? [
          {
            name: properties.name,
            address: addressOf(properties),
            latitude: geometry.coordinates[1],
            longitude: geometry.coordinates[0],
          },
        ]
      : [],
  );
  return places.filter(
    (place, i) => places.findIndex((other) => other.name === place.name && other.address === place.address) === i,
  );
}

/** What's at a point, as Photon's reverse search finds it, or null where it knows nothing there. */
export async function photonAt(latitude: number, longitude: number): Promise<PhotonPoint | null> {
  const query = new URLSearchParams({ lat: String(latitude), lon: String(longitude), limit: "1", lang: "en" });
  const [feature] = await features(`https://photon.komoot.io/reverse?${query}`);
  if (!feature) return null;
  const { name } = feature.properties;
  return { ...(name && { name }), address: addressOf(feature.properties) };
}
