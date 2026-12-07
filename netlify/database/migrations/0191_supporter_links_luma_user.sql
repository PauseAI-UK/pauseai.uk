-- The events list's hosts and the views that link Luma guests and hosts to
-- supporters join supporter_links on its Luma user, so each lookup reads
-- this index rather than the whole table.

CREATE INDEX supporter_links_luma_user ON supporter_links (luma_user_id)
WHERE luma_user_id IS NOT NULL;
