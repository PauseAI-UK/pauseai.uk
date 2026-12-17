-- A run that went wrong only in ways that pass by themselves, such as a
-- service that didn't answer in time, after which the job was run again a
-- little later: no one is emailed about it, and the health check counts it
-- with the tries after it.
ALTER TABLE import_runs ADD COLUMN tried_again boolean NOT NULL DEFAULT false;
