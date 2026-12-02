-- Who deals with each category of notification, and who asked not to be
-- emailed about each. The categories and kinds are declared in code
-- (lib/email/notification-kinds.ts); these constraints hold the database to
-- the same lists, which a test checks against the code.

-- One person dealing with one category: on All for it, on Your account.
-- Set by the person or an admin, and logged in the audit log, as a
-- permission is. Every notification in the category is theirs. The site
-- keeps someone on All for each category (lib/accounts/deals-with.server.ts).
CREATE TABLE deals_with (
  email text NOT NULL REFERENCES staff_accounts (email) ON DELETE CASCADE,
  category text NOT NULL
    CHECK (category IN ('broadcasts', 'supporters', 'letters', 'press', 'events', 'technical')),
  PRIMARY KEY (email, category)
);

-- So each category has someone on All from the start: the admins who can
-- open its pages, or where no admin can, everyone who can. Broadcasts and
-- supporters need the supporters permission, technical the admin one.
WITH able AS (
  SELECT a.email, c.category, 'admin' = ANY(a.permissions) AS admin
  FROM staff_accounts a
  CROSS JOIN (VALUES ('broadcasts', 'supporters'), ('supporters', 'supporters'), ('letters', NULL),
    ('events', NULL), ('press', NULL), ('technical', 'admin')) c (category, needs)
  WHERE c.needs IS NULL OR c.needs = ANY(a.permissions)
)
INSERT INTO deals_with (email, category)
SELECT email, category FROM able
WHERE admin OR NOT EXISTS (SELECT 1 FROM able other WHERE other.category = able.category AND other.admin);

-- One person who asked not to be emailed about one category: what they're
-- notified about in it still counts on the pages, but none of it is emailed
-- to them. Set only by the person. No row means emailed.
CREATE TABLE not_emailed (
  email text NOT NULL REFERENCES staff_accounts (email) ON DELETE CASCADE,
  category text NOT NULL
    CHECK (category IN ('broadcasts', 'supporters', 'letters', 'press', 'events', 'technical')),
  PRIMARY KEY (email, category)
);

ALTER TABLE notifications ADD CONSTRAINT notifications_kind CHECK (kind IN (
  'address-blocked', 'mailing-replies', 'campaign-replies', 'broadcast-replies', 'letters-not-understood',
  'event-untagged', 'template-submitted', 'template-approved', 'template-rejected',
  'template-stopped', 'template-quality', 'broadcast-waiting', 'broadcast-gave-up',
  'whatsapp-alert', 'unmatched-mail', 'error-seen', 'waiting-room', 'press-finds',
  'import-held', 'job-failed', 'job-problems', 'inbox-disconnected', 'gmail-disconnected'
));
