import { BODIES, type Body } from "@/lib/politician-houses";
import type { PoliticianImportJob } from "@/lib/import-runs";
import type { BodyDefinition } from "./body-definition";
import { NiAssembly } from "./ni-assembly";
import { Parliament } from "./parliament";
import { ScottishParliament } from "./scottish-parliament";
import { Senedd } from "./senedd";

// Each body's definition (./body-definition.ts), by its name: what reads a
// body's list, links to its page for a member, or asks Wikidata of its
// members takes it from here.

export const BODY_DEFINITIONS: Record<Body, BodyDefinition> = {
  parliament: new Parliament(),
  "scottish-parliament": new ScottishParliament(),
  senedd: new Senedd(),
  "ni-assembly": new NiAssembly(),
};

/** The body whose import a job is, or undefined for any other job. */
export function bodyOfJob(job: string): Body | undefined {
  return BODIES.find((body) => BODY_DEFINITIONS[body].job === job);
}

/** Every body's import's job. */
export const BODY_JOBS: readonly PoliticianImportJob[] = BODIES.map((body) => BODY_DEFINITIONS[body].job);
