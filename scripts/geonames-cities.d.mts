export type City = {
  id: number;
  name: string;
  ascii: string;
  country: string;
  region: string;
  latitude: string;
  longitude: string;
  population: number;
};
export function readRegions(text: string): Map<string, string>;
export function readCountries(text: string): Map<string, string>;
export function readCities(text: string, regions: Map<string, string>): City[];
export function englishNames(
  lines: AsyncIterable<string> | Iterable<string>,
  cities: City[],
): Promise<Map<number, string>>;
export function cityList(
  cities: City[],
  english: Map<number, string>,
  countries: Map<string, string>,
  asOf: string,
): { source: string; asOf: string; countries: Record<string, string>; cities: Record<string, string> };
