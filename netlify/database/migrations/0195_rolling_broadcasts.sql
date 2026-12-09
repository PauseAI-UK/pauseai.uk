-- A rolling broadcast keeps adding people: each person its filter finds
-- gets it once, `after_days` days after the time `after_what` names (when
-- they signed up for one of its events, or when we first saw them), until
-- `ends_at`, or with none, till staff stop it. One that goes once has none
-- of the three. A rolling one has no time of its own while it's a draft, so
-- its end is kept as a time, not as minutes after its time
-- (finish_minutes), which it never has.
ALTER TABLE mailings
  ADD COLUMN after_days integer CHECK (after_days >= 0),
  ADD COLUMN after_what text CHECK (after_what IN ('event-signup', 'first-seen')),
  ADD COLUMN ends_at timestamptz,
  ADD CONSTRAINT mailings_rolling CHECK ((after_days IS NULL) = (after_what IS NULL)),
  ADD CONSTRAINT mailings_rolling_supporters CHECK (after_days IS NULL OR audience = 'supporters'),
  ADD CONSTRAINT mailings_ends_rolling CHECK (ends_at IS NULL OR after_days IS NOT NULL),
  ADD CONSTRAINT mailings_rolling_no_finish CHECK (after_days IS NULL OR finish_minutes IS NULL);
