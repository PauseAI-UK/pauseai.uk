// A few countries and cities as the March to Freeze AI's form is given
// them, for the component gallery and the components' tests: the countries
// with a march or a sign-up of their own and two others, and some of Germany's cities
// as the list of the world's cities has them, with one whose name in
// English differs and one whose region is its own name.
import type { ListedCountry, OfferedCity } from "@/lib/supporters/cities";
import type { FindCities } from "./FreezeCityField";

export const exampleCountries: ListedCountry[] = [
  { code: "FR", name: "France", callingCode: "+33" },
  { code: "DE", name: "Germany", callingCode: "+49" },
  { code: "NO", name: "Norway", callingCode: "+47" },
  { code: "GB", name: "United Kingdom", callingCode: "+44" },
  { code: "US", name: "United States", callingCode: "+1" },
];

export const exampleCities: OfferedCity[] = [
  { id: 2950159, name: "Berlin", english: null, region: "State of Berlin" },
  { id: 2911298, name: "Hamburg", english: null, region: "Hamburg" },
  { id: 2886242, name: "Köln", english: "Cologne", region: "North Rhine-Westphalia" },
  { id: 2950349, name: "Bergisch Gladbach", english: null, region: "North Rhine-Westphalia" },
  { id: 2950096, name: "Bernau bei Berlin", english: null, region: "Brandenburg" },
];

/** A stand-in for the site: Germany's example cities with what's typed in their name, their own or in English, and none of any other country's. */
export const findExampleCities: FindCities = async (country, typed) =>
  country === "DE"
    ? exampleCities.filter((city) =>
        [city.name, city.english].some((name) => name?.toLowerCase().includes(typed.toLowerCase())),
      )
    : [];
