-- The March to Freeze AI's sign-ups are one form, `march-freeze`, whichever
-- city they're for, with a row for each organisation that keeps them. What a
-- yes on it means is what it means on the form each organisation's sign-ups
-- have been kept as: PauseAI UK's `march-2027-04` and March to Freeze AI's
-- `march-2027-02`. Those keep their rows, for the sign-ups under them.
INSERT INTO forms (form, yes_email, yes_text, number_gives_event_texts, stop_always_wins, email_gives_newsletter, org_id) VALUES
  ('march-freeze', true, true, true, false, false, 1),
  ('march-freeze', false, true, false, false, true, 2);
