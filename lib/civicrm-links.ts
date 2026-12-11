// Global's CiviCRM, which holds the UK chapter's contacts: the site that
// staff open in a browser, and the pages in it the staff pages link to.

/** CiviCRM's home page, which its API is under too. */
export const CIVICRM_HOME = "https://crm.pauseai.info/";

/** A contact's page in CiviCRM, by its contact ID. */
export function civicrmContactHref(contactId: number): string {
  return `${CIVICRM_HOME}civicrm/contact/view?reset=1&cid=${contactId}`;
}
