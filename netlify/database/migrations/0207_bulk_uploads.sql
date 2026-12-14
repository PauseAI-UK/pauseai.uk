-- A bulk upload: a list of people from anywhere else, each with an email,
-- imported on Import sign-ups as a file of paper forms is. A yes on it is a
-- yes to email alone. Each organisation that offers it has its row of
-- `forms`, and the page offers an organisation the kinds of upload whose
-- form it has.
INSERT INTO forms (form, yes_email, yes_text, number_gives_event_texts, stop_always_wins, org_id) VALUES
  ('bulk-upload', true, false, false, false, 1),
  ('bulk-upload', true, false, false, false, 2);

-- An upload's kind can be 'bulk', beside 'paper' and 'whatsapp'.
ALTER TABLE signup_uploads DROP CONSTRAINT signup_uploads_kind_check,
  ADD CONSTRAINT signup_uploads_kind_check CHECK (kind IN ('paper', 'whatsapp', 'bulk'));
