// A small map of the country an organisation works in, drawn as a line: its
// outline, from Natural Earth (public domain, naturalearthdata.com), and
// where a place falls on it. The UK's is from its 1:10m map, the file the
// local groups' map draws; the US's from its 1:50m one, in d3-geo's Albers
// USA projection, which sets Alaska and Hawaii beside the mainland. Each is
// worked out once, when first asked for.
import { geoAlbersUsa, geoMercator, geoPath, type GeoProjection } from "d3-geo";
import { feature } from "topojson-client";
import type { FeatureCollection, Geometry } from "geojson";
import type { Topology } from "topojson-specification";
import type { Country } from "@/lib/organisations";
import ukTopology from "@/public/pauseai-uk/data/uk-local-groups-map.topo.json";
import usTopology from "@/public/shared/data/us-outline.topo.json";

/** A country's map: its size, in its own units, the shape of the country; its outline as an SVG path; and where a place is on it. */
export type CountryMap = {
  width: number;
  height: number;
  outline: string;
  /** Where a place is on the map, or undefined if it's off it. */
  point: (latitude: number, longitude: number) => { x: number; y: number } | undefined;
};

/** Each country's outline and projection, and the map's size: as tall as the UK is for its width, as wide as the US. */
const SOURCES: Record<Country, { topology: unknown; projection: () => GeoProjection; width: number; height: number }> =
  {
    GB: { topology: ukTopology, projection: geoMercator, width: 60, height: 100 },
    US: { topology: usTopology, projection: geoAlbersUsa, width: 100, height: 62 },
  };

const drawn = new Map<Country, CountryMap>();

/** The map of `country`. */
export function countryMap(country: Country): CountryMap {
  const found = drawn.get(country);
  if (found) return found;
  const { topology, projection: project, width, height } = SOURCES[country];
  const shape = topology as Topology;
  const outline = feature(shape, shape.objects[Object.keys(shape.objects)[0]]) as FeatureCollection<Geometry>;
  const projection = project().fitExtent(
    [
      [1, 1],
      [width - 1, height - 1],
    ],
    outline,
  );
  const map: CountryMap = {
    width,
    height,
    outline: geoPath(projection)(outline)!,
    point(latitude, longitude) {
      const [x, y] = projection([longitude, latitude]) ?? [NaN, NaN];
      return x >= 0 && x <= width && y >= 0 && y <= height ? { x, y } : undefined;
    },
  };
  drawn.set(country, map);
  return map;
}
