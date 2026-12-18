-- The March to Freeze AI's form signs someone up for no march from a
-- country no organisation here works in: they give their city, and tick a
-- box to be emailed. It's a form entry of Safe AI Alliance US's,
-- `march-interest-city`, apart from `march-interest`, whose box there is
-- for texts and whose email is a yes whatever the box says. A yes on this
-- one is to email alone, and without it the email given is no yes.
INSERT INTO forms (form, yes_email, yes_text, number_gives_event_texts, stop_always_wins, email_gives_newsletter, org_id) VALUES
  ('march-interest-city', true, false, false, false, false, 2);
