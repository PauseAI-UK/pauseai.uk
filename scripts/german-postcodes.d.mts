export type Wahlkreis = { name: string; land: string };
export function readWahlkreise(text: string): Record<string, Wahlkreis>;
export function readMunicipalities(text: string): Map<string, Set<number>>;
export function postcodeWahlkreise(streets: string, municipalities: Map<string, Set<number>>): Map<string, number[]>;
