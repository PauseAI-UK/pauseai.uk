-- Every ask has a date: an event's day, or a letter's, as its form has
-- needed one to be saved.

ALTER TABLE asks ALTER COLUMN date SET NOT NULL;
