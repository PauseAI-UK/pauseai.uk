-- Each event's own time zone, as Luma names it (America/Los_Angeles), which
-- the staff pages show its times in. Luma gives it with every event, and the
-- Luma import's next full pass fills it in for those already kept. Null
-- until then, when its times are in the organisation's zone.
ALTER TABLE luma_events ADD COLUMN time_zone text CHECK (time_zone <> '');
