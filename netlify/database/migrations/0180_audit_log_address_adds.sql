-- A politician's page shows, beside each address staff added, the note on
-- the audit log's entry that added it (politicianAliases in
-- lib/politicians/aliases.server.ts). An index over those entries alone, by
-- the politician, so the page reads theirs rather than the whole log. The
-- expression is the query's own, cast included, or Postgres can't use it.
CREATE INDEX audit_log_address_adds ON audit_log (((details->>'politicianId')::bigint))
  WHERE action = 'add politician address';
