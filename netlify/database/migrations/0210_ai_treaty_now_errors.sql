-- AI Treaty Now has an Errors page (lib/organisations.ts), so an error at its
-- address is its own staff's to hear of. Francis, an admin there, is on All
-- for its Errors, so someone is. A database without his account there, such
-- as a test's, gets no row.
INSERT INTO deals_with (email, part, org_id)
SELECT email, 'admin/errors', 2 FROM staff_permissions
WHERE org_id = 2 AND email = 'francis@pauseai.uk'
ON CONFLICT DO NOTHING;
