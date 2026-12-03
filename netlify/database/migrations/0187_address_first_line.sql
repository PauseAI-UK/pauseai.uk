-- The first line of a person's address, which an MP's office wants from a
-- constituent who writes to it, as one more thing the site knows of a
-- supporter, from each source that has it.
--
-- A form entry's is `address_first_line`, as `address` elsewhere here is an
-- email address. The code running before this deploy still writes
-- `address`, so that column stays for now, and an entry written while the
-- deploy runs has its first line there alone.
ALTER TABLE form_entries ADD COLUMN address_first_line text;
UPDATE form_entries SET address_first_line = address WHERE address IS NOT NULL;

-- A guest's answer to an event's question whose label contains "First line
-- of your address", as typed, beside their postcode answer.
ALTER TABLE luma_guests ADD COLUMN address_first_line text;

-- The questions an event asks those who register, each as Luma labels it, in
-- Luma's order; null until the import has read them.
ALTER TABLE luma_events ADD COLUMN questions text[];

-- Each source's contact details, with the first line where the source has
-- one. CiviCRM gives none.
CREATE OR REPLACE VIEW supporter_contact_luma AS
 SELECT g.user_id AS source_id,
    g.registered_at AS at,
    g.phone,
    g.postcode,
    e.latitude,
    e.longitude,
    (e.location ->> 'city') AS city,
    g.address_first_line
   FROM (luma_guests g
     JOIN luma_events e ON ((e.id = g.event_id)));

CREATE OR REPLACE VIEW supporter_contact_form AS
 SELECT id AS source_id,
    created_at AS at,
    phone,
    postcode,
    NULL::double precision AS latitude,
    NULL::double precision AS longitude,
    city,
    address_first_line
   FROM form_entries f;

CREATE OR REPLACE VIEW supporter_contact_civicrm AS
 SELECT contact_id AS source_id,
    civicrm_joined_at(joined_date, first_seen_at) AS at,
    phone,
    postal_code AS postcode,
    NULL::double precision AS latitude,
    NULL::double precision AS longitude,
    city,
    NULL::text AS address_first_line
   FROM civicrm_contacts c
  WHERE (gone_at IS NULL);

CREATE OR REPLACE VIEW supporter_contact AS
 SELECT k.supporter_id,
    'luma'::text AS source,
    c.at,
    c.phone,
    c.postcode,
    c.latitude,
    c.longitude,
    c.city,
    c.address_first_line
   FROM (supporter_contact_luma c
     JOIN supporter_links k ON ((k.luma_user_id = c.source_id)))
UNION ALL
 SELECT k.supporter_id,
    f.form AS source,
    c.at,
    c.phone,
    c.postcode,
    c.latitude,
    c.longitude,
    c.city,
    c.address_first_line
   FROM ((supporter_contact_form c
     JOIN supporter_links k ON ((k.form_entry_id = c.source_id)))
     JOIN form_entries f ON ((f.id = c.source_id)))
UNION ALL
 SELECT k.supporter_id,
    'civicrm'::text AS source,
    c.at,
    c.phone,
    c.postcode,
    c.latitude,
    c.longitude,
    c.city,
    c.address_first_line
   FROM (supporter_contact_civicrm c
     JOIN supporter_links k ON ((k.civicrm_contact_id = c.source_id)));
