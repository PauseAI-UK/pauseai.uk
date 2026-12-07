-- Someone whose bed at a conference is approved gets a link to the form that
-- asks which nights they'll stay. The link carries a random token, and the
-- sign-up keeps only its hash, as a broadcast's copy keeps its link token's,
-- so the database alone can't open anyone's form.

ALTER TABLE conference_signups ADD COLUMN nights_link_hash text UNIQUE;
