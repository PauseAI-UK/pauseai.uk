-- An upload has no town of its own: each of its people's entries has the
-- town their row gave (docs/domain-concepts.md, "Form entries").
ALTER TABLE signup_uploads DROP COLUMN town;
