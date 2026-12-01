-- Who watches a broadcast, mailing or campaign: the staff told of what
-- happens to it. A broadcast is a mailing to supporters, so `mailing_id`
-- holds both. `why` is what started their watching, as its page says it.

CREATE TABLE watchers (
  mailing_id bigint REFERENCES mailings ON DELETE CASCADE,
  campaign_slug text REFERENCES campaigns ON DELETE CASCADE,
  email text NOT NULL REFERENCES staff_accounts (email) ON DELETE CASCADE CHECK (email = lower(email)),
  why text NOT NULL CHECK (why IN ('created', 'submitted', 'scheduled', 'answered', 'published', 'pressed watch')),
  since timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(mailing_id, campaign_slug) = 1),
  UNIQUE NULLS NOT DISTINCT (mailing_id, campaign_slug, email)
);

-- Each campaign's watchers, and a staff account's watching, for deleting it with them.
CREATE INDEX watchers_campaign ON watchers (campaign_slug) WHERE campaign_slug IS NOT NULL;
CREATE INDEX watchers_email ON watchers (email);

-- Everyone already told of a broadcast or mailing watches it: whoever made
-- it, whoever submitted its text's template, and whoever last scheduled
-- it, each by the first of those that applies. A campaign is watched by
-- whoever made it and whoever last published its letter. Anyone who's no
-- longer staff is left out.
INSERT INTO watchers (mailing_id, email, why, since)
SELECT m.id, m.created_by, 'created', m.created_at
FROM mailings m JOIN staff_accounts s ON s.email = m.created_by
ON CONFLICT DO NOTHING;

INSERT INTO watchers (mailing_id, email, why, since)
SELECT m.id, v.created_by, 'submitted', v.created_at
FROM mailings m
  JOIN whatsapp_templates t ON t.id = m.template_id
  JOIN whatsapp_template_variants v ON v.id IN (t.default_variant_id, t.conditional_variant_id)
  JOIN staff_accounts s ON s.email = v.created_by
ON CONFLICT DO NOTHING;

INSERT INTO watchers (mailing_id, email, why, since)
SELECT DISTINCT ON (m.id) m.id, a.actor, 'scheduled', a.at
FROM audit_log a
  JOIN mailings m ON m.id = (a.details ->> 'id')::bigint
  JOIN staff_accounts s ON s.email = a.actor
WHERE a.action IN ('schedule broadcast', 'schedule mailing')
ORDER BY m.id, a.id DESC
ON CONFLICT DO NOTHING;

INSERT INTO watchers (campaign_slug, email, why, since)
SELECT c.slug, c.created_by, 'created', c.created_at
FROM campaigns c JOIN staff_accounts s ON s.email = c.created_by
ON CONFLICT DO NOTHING;

INSERT INTO watchers (campaign_slug, email, why, since)
SELECT DISTINCT ON (l.campaign) l.campaign, l.published_by, 'published', l.published_at
FROM campaign_letters l JOIN staff_accounts s ON s.email = l.published_by
ORDER BY l.campaign, l.published_at DESC
ON CONFLICT DO NOTHING;
