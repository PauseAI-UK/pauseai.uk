-- A form entry's first line is `address_first_line` alone (0187). Any the
-- old column has that the new one lacks is copied across first.
UPDATE form_entries SET address_first_line = address WHERE address_first_line IS NULL AND address IS NOT NULL;
ALTER TABLE form_entries DROP COLUMN address;
