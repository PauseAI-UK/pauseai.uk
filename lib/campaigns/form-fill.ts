// A link that opens a campaign's form filled in: the writer's name, postcode
// and first line of their address, after the page's #, which browsers never
// send on, so they stay out of logs. A broadcast's link to write to their MP
// leads to one (lib/broadcasts/write-links.server.ts), and so does PauseCon's
// page after signing up for its lobby. The form reads it, then takes it off
// the page's address (EmailYourMpTool).

/** What a campaign's form is opened with: each as it'll be shown in the form, empty when not known. */
export type FormFill = { name: string; postcode: string; address: string };

/** The address of the campaign's page at `path`, with `fill` after its #, leaving out what's empty. */
export function filledFormPath(path: string, fill: Partial<FormFill>): string {
  const after = new URLSearchParams(Object.entries(fill).filter(([, value]) => value)).toString();
  return after ? `${path}#${after}` : path;
}

/** What `hash`, a page's address after and including its #, opens the form with; undefined for none of it. */
export function formFillIn(hash: string): FormFill | undefined {
  const given = new URLSearchParams(hash.slice(1));
  const fill = {
    name: given.get("name") ?? "",
    postcode: given.get("postcode") ?? "",
    address: given.get("address") ?? "",
  };
  return fill.name || fill.postcode || fill.address ? fill : undefined;
}
