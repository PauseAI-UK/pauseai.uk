-- What sends a mailing is its provider alone (mailings.provider, 0212):
-- send_by, which it replaced, and the trigger that filled provider from it,
-- go.
DROP TRIGGER mailings_provider_from_send_by ON mailings;
DROP FUNCTION mailings_provider_from_send_by();
ALTER TABLE mailings DROP COLUMN send_by;
