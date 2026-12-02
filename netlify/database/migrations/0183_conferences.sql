-- A conference: a named group of our Luma events that people sign up for
-- together, such as PauseCon's days. `slug` is in its pages' addresses and
-- never changes. `nights` are the nights people can ask to stay, none for a
-- conference that offers no beds. `created_by` is a staff address, kept as
-- text, as a mailing's is, so removing the account leaves the conference.
CREATE TABLE conferences (
  id bigserial PRIMARY KEY,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (name <> ''),
  nights date[] NOT NULL DEFAULT '{}',
  created_by text NOT NULL CHECK (created_by = lower(created_by)),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- One row says one Luma event belongs to one conference. Everything else
-- about the event is its row of luma_events.
CREATE TABLE conference_events (
  conference_id bigint NOT NULL REFERENCES conferences ON DELETE CASCADE,
  luma_event_id text NOT NULL REFERENCES luma_events ON DELETE CASCADE,
  PRIMARY KEY (conference_id, luma_event_id)
);

-- Staff watch a conference, as they do a mailing or a campaign.
ALTER TABLE watchers ADD COLUMN conference_id bigint REFERENCES conferences ON DELETE CASCADE;
ALTER TABLE watchers DROP CONSTRAINT watchers_check;
ALTER TABLE watchers ADD CONSTRAINT watchers_check CHECK (num_nonnulls(mailing_id, campaign_slug, conference_id) = 1);
ALTER TABLE watchers DROP CONSTRAINT watchers_mailing_id_campaign_slug_email_key;
ALTER TABLE watchers ADD CONSTRAINT watchers_watched_email_key UNIQUE NULLS NOT DISTINCT (mailing_id, campaign_slug, conference_id, email);
CREATE INDEX watchers_conference ON watchers (conference_id) WHERE conference_id IS NOT NULL;
