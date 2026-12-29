import type { Organisation } from "./organisations";

// What an organisation is called in the staff pages' words and the emails
// staff get, which name the organisation whose pages they are.

/** An organisation's address as words give it, without https://: "pauseai.uk". */
export function addressOf(organisation: Organisation): string {
  return new URL(organisation.origin).host;
}

/** An organisation's name as its staff pages say it, its staff title's: "PauseAI". */
export function staffNameOf(organisation: Organisation): string {
  return organisation.staffTitle.name;
}
