-- The March to Freeze AI's form signs someone up for no march from a
-- country no organisation here works in: they give their city, to get
-- Safe AI Alliance US's updates, and to be told of a march near them. It's
-- a form entry of Safe AI Alliance US's, `march-interest-city`, apart from
-- `march-interest`, whose box there is for texts. This one has no box:
-- the email given is the yes to its newsletter, as the form says by its
-- button.
INSERT INTO forms (form, yes_email, yes_text, number_gives_event_texts, stop_always_wins, email_gives_newsletter, org_id) VALUES
  ('march-interest-city', false, false, false, false, true, 2);
