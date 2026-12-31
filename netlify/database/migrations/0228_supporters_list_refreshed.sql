-- The supporters list keeps the names of the forms each person filled in, as
-- they were when it was last worked out. It's worked out again here, so nobody
-- is listed under a name that's gone, which the Activities filter and a
-- broadcast to those who signed up for a march wouldn't find them by.
SELECT refresh_supporters_list();
