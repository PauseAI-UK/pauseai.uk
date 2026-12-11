-- The March for an AI Treaty's sign-up form, AI Treaty Now's first form, and
-- the job that loads a country's postal codes for the form to check a ZIP
-- code against.

-- What a yes on the form means: its tick box sits by the phone number and is
-- for texts alone, as the US asks no tick before an email. A number given
-- without the tick is no yes to anything.
INSERT INTO forms (form, yes_email, yes_text, number_gives_event_texts, stop_always_wins, org_id) VALUES
  ('march-2027-02', false, true, false, false, 2);

-- "Import postal codes" is a job.
ALTER TABLE import_runs DROP CONSTRAINT import_runs_job_check;
ALTER TABLE import_runs ADD CONSTRAINT import_runs_job_check
  CHECK (job IN ('import-parliament', 'import-scottish-parliament', 'import-senedd',
    'import-ni-assembly', 'import-controlai', 'import-controlai-statement', 'import-edm', 'import-luma',
    'read-gmail', 'send-mailings', 'tidy-logs', 'import-civicrm', 'import-press', 'import-postal-codes'));
