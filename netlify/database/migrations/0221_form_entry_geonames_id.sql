-- The city someone picked from the list of the world's cities, by the id
-- GeoNames gives it, on a form that asks for one: someone outside the
-- countries whose postal codes place them. The id says the city's country
-- and where it is (data/geonames-cities.json), and its name is kept in
-- `city` too, as a town anyone types is, so the staff pages show it.
ALTER TABLE form_entries ADD COLUMN geonames_id integer;
