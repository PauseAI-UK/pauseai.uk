-- AI Treaty Now imports paper sign-up forms on Import sign-ups, as PauseAI UK
-- does. The page offers an organisation the kinds of upload whose form it has
-- a row of `forms` for. Signing a paper form has no box: it's a yes to email
-- and texts, as PauseAI UK's is, and AI Treaty Now's form says so.
INSERT INTO forms (form, yes_email, yes_text, number_gives_event_texts, stop_always_wins, org_id) VALUES
  ('paper-signup', true, true, false, false, 2);
