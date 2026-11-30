-- An ask doesn't record who asks it.

ALTER TABLE asks DROP COLUMN asked_by;
