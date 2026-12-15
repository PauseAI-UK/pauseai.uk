-- Who sends each mailing and broadcast: its provider (PROVIDERS, lib/providers.ts).
-- A text goes by WhatsApp; an email by Postmark or by a Gmail, as send_by
-- said; a mailing to politicians always by the sender's own Gmail.
ALTER TABLE mailings ADD COLUMN provider text;

UPDATE mailings SET provider = CASE
  WHEN channel = 'text' THEN 'whatsapp'
  WHEN audience = 'politicians' THEN 'gmail'
  ELSE send_by
END;

-- The site deployed before this writes channel and send_by but no provider,
-- in an insert or in an update that moves a draft to the other channel, while
-- this runs ahead of its publish. So a row whose statement leaves provider as
-- it was takes it from those two, as the update above did. The site after
-- this writes provider itself, with send_by in step, so the two agree. A
-- later migration drops send_by and this trigger once no site writes it.
CREATE OR REPLACE FUNCTION mailings_provider_from_send_by() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.provider IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.provider IS DISTINCT FROM OLD.provider THEN
    RETURN NEW;
  END IF;
  NEW.provider := CASE
    WHEN NEW.channel = 'text' THEN 'whatsapp'
    WHEN NEW.audience = 'politicians' THEN 'gmail'
    ELSE NEW.send_by
  END;
  RETURN NEW;
END
$$;

CREATE OR REPLACE TRIGGER mailings_provider_from_send_by
  BEFORE INSERT OR UPDATE OF channel, send_by ON mailings
  FOR EACH ROW EXECUTE FUNCTION mailings_provider_from_send_by();

ALTER TABLE mailings
  ALTER COLUMN provider SET NOT NULL,
  ADD CONSTRAINT mailings_provider_check CHECK (provider IN ('postmark', 'gmail', 'whatsapp')),
  ADD CONSTRAINT mailings_provider_channel CHECK (
    (channel = 'email' AND provider IN ('postmark', 'gmail')) OR (channel = 'text' AND provider = 'whatsapp')
  ),
  ADD CONSTRAINT mailings_politicians_by_gmail CHECK (audience = 'supporters' OR provider = 'gmail');
