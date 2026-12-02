-- The categories of notification are the parts of the site: broadcasts,
-- the waiting room, campaigns, mailings, events, press and technical. The
-- code declares which kinds are in each (lib/email/notification-kinds.ts);
-- these constraints hold deals_with and not_emailed to the same list, which
-- a test checks against the code.

ALTER TABLE deals_with DROP CONSTRAINT deals_with_category_check;
ALTER TABLE not_emailed DROP CONSTRAINT not_emailed_category_check;

-- Letters splits into mailings and campaigns, and supporters is the waiting
-- room. Whoever was on All for letters is on All for mailings, and for
-- campaigns if they can open its pages, which need the supporters
-- permission. Whoever asked not to be emailed about letters isn't emailed
-- about either.
INSERT INTO deals_with (email, category)
SELECT d.email, 'mailings' FROM deals_with d WHERE d.category = 'letters'
UNION
SELECT d.email, 'campaigns' FROM deals_with d JOIN staff_accounts a USING (email)
WHERE d.category = 'letters' AND 'supporters' = ANY(a.permissions);
UPDATE deals_with SET category = 'waiting-room' WHERE category = 'supporters';
DELETE FROM deals_with WHERE category = 'letters';

INSERT INTO not_emailed (email, category)
SELECT email, part FROM not_emailed CROSS JOIN (VALUES ('mailings'), ('campaigns')) p (part)
WHERE category = 'letters';
UPDATE not_emailed SET category = 'waiting-room' WHERE category = 'supporters';
DELETE FROM not_emailed WHERE category = 'letters';

ALTER TABLE deals_with ADD CONSTRAINT deals_with_category_check
  CHECK (category IN ('broadcasts', 'waiting-room', 'campaigns', 'mailings', 'events', 'press', 'technical'));
ALTER TABLE not_emailed ADD CONSTRAINT not_emailed_category_check
  CHECK (category IN ('broadcasts', 'waiting-room', 'campaigns', 'mailings', 'events', 'press', 'technical'));

-- So each category still has someone on All: for one with nobody, the
-- admins who can open its pages, or where no admin can, everyone who can.
-- Broadcasts, the waiting room and campaigns need the supporters
-- permission, technical the admin one.
WITH able AS (
  SELECT a.email, c.category, 'admin' = ANY(a.permissions) AS admin
  FROM staff_accounts a
  CROSS JOIN (VALUES ('broadcasts', 'supporters'), ('waiting-room', 'supporters'), ('campaigns', 'supporters'),
    ('mailings', NULL), ('events', NULL), ('press', NULL), ('technical', 'admin')) c (category, needs)
  WHERE (c.needs IS NULL OR c.needs = ANY(a.permissions))
    AND NOT EXISTS (SELECT 1 FROM deals_with d WHERE d.category = c.category)
)
INSERT INTO deals_with (email, category)
SELECT email, category FROM able
WHERE admin OR NOT EXISTS (SELECT 1 FROM able other WHERE other.category = able.category AND other.admin);
