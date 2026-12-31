-- Every sign-up for the March to Freeze AI is kept as `march-freeze`. Its row
-- of `forms` for each organisation says what the row of the older name does,
-- so what each person agreed to is the same. The older names, which no form
-- signs anyone up under, then go.
UPDATE form_entries SET form = 'march-freeze'
WHERE (form = 'march-2027-04' AND org_id = 1) OR (form = 'march-2027-02' AND org_id = 2);

DELETE FROM forms WHERE (form = 'march-2027-04' AND org_id = 1) OR (form = 'march-2027-02' AND org_id = 2);
