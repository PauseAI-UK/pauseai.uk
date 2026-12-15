// Each politician's page on their body's own site, from the ID their body
// gives them, where staff follow their details to the source.

import { houseDefinition, type Body, type House } from "@/lib/politician-houses";
import { BODY_DEFINITIONS } from "./bodies";

/** The body whose list a house's members come from, if any. */
export function bodyOf(house: House): Body | undefined {
  return houseDefinition(house).body ?? undefined;
}

/**
 * Their page on their body's site, as the body's definition makes it
 * (`profile` in ./body-definition.ts): undefined for someone their body's
 * list hasn't been matched to, or in no body.
 */
export function officialProfile(politician: {
  house: House;
  officialId: number | null;
  name: string;
}): string | undefined {
  const { house, officialId, name } = politician;
  const body = bodyOf(house);
  return officialId === null || !body ? undefined : BODY_DEFINITIONS[body].profile({ officialId, name });
}
