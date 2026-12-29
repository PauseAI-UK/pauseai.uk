import { describe, expect, it } from "vitest";
import { postcodeWahlkreise, readMunicipalities, readWahlkreise } from "./german-postcodes.mjs";

const NAMES = [
  "\uFEFF# (c) Der Bundeswahlleiterin, Wiesbaden 2024;;;;",
  "WKR_NR;WKR_NAME;LAND_NR;LAND_NAME;LAND_ABK",
  "001;Flensburg – Schleswig ;01;Schleswig-Holstein;SH",
  "092;Köln I;05;Nordrhein-Westfalen;NW",
  "",
].join("\r\n");

/** A municipality's row in the official list: its Wahlkreis, then the parts of its key. */
const row = (wahlkreis: string, land: string, region: string, district: string, association: string, own: string) =>
  `${wahlkreis};A name;${land};${region};${district};${association};${own};A Land;;A district;;A town;;;;12345;`;

const MUNICIPALITIES = readMunicipalities(
  [
    "Wahlkreis-Nr;Wahlkreis-Bez;RGS_Land;RGS_RegBez;RGS_Kreis;RGS_GemVerband;RGS_Gemeinde",
    row("001", "01", "0", "59", "0000", "045"),
    row("002", "01", "0", "54", "5417", "001"),
    row("092", "05", "3", "15", "0000", "000"),
    row("093", "05", "3", "15", "0000", "000"),
  ].join("\n"),
);

const HEADINGS = "Name,PostalCode,Locality,RegionalKey,Borough,Suburb";
const postcodes = (...streets: string[]) => [...postcodeWahlkreise([HEADINGS, ...streets].join("\n"), MUNICIPALITIES)];

describe("the Wahlkreise", () => {
  it("each have a name and a Land, by number", () => {
    expect(readWahlkreise(NAMES)).toEqual({
      1: { name: "Flensburg – Schleswig", land: "SH" },
      92: { name: "Köln I", land: "NW" },
    });
  });
});

describe("a postcode's Wahlkreise", () => {
  it("is its municipality's one, whatever association of municipalities that's in", () => {
    expect(postcodes("Hafenstr.,24376,Kappeln,01059045,,", "Deichweg,25899,Niebüll,01054001,,")).toEqual([
      ["24376", [1]],
      ["25899", [2]],
    ]);
  });

  it("is one of each municipality it reaches into, once each, in order", () => {
    expect(
      postcodes(
        "Am Rand,24999,Niebüll,01054001,,",
        "Hauptstr.,24999,Kappeln,01059045,,",
        "Ring,24999,Kappeln,01059045,,",
      ),
    ).toEqual([["24999", [1, 2]]]);
  });

  it("is every one of a city that has several", () => {
    expect(postcodes("Domstr.,50668,Köln,05315000,Innenstadt,Altstadt-Nord")).toEqual([["50668", [92, 93]]]);
  });

  it("keeps the first zero, and puts the postcodes in order", () => {
    expect(postcodes("B,24376,Kappeln,01059045,,", "A,01067,Kappeln,01059045,,")).toEqual([
      ["01067", [1]],
      ["24376", [1]],
    ]);
  });

  it("is found past a comma in quotes, in the street's name or the town's", () => {
    expect(postcodes('"Weg 3, Nord",24376,"Kappeln, Stadt",01059045,,')).toEqual([["24376", [1]]]);
  });

  it("is none for a street in a municipality the official list hasn't", () => {
    expect(postcodes("Waldweg,99999,Nirgendwo,16999999,,")).toEqual([]);
  });
});
