-- The March to Freeze AI's form signs someone up for no march, "somewhere
-- else", to be told of one near them: a form entry, `march-interest`, of the
-- organisation their country's people are. What a yes on it means is what a
-- yes on that organisation's march's sign-up means, as it asks the same.
-- PauseAI UK's box is a yes to Updates by email and text, and a number given
-- is a yes to texts about events. Safe AI Alliance US's box is for texts
-- alone, and an email given is a yes to its newsletter.
INSERT INTO forms (form, yes_email, yes_text, number_gives_event_texts, stop_always_wins, email_gives_newsletter, org_id) VALUES
  ('march-interest', true, true, true, false, false, 1),
  ('march-interest', false, true, false, false, true, 2);
