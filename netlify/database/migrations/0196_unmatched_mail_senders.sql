-- Mail in a shared mailbox that matched no politician keeps its sender's
-- address and its subject, for its notification's strip and email to list,
-- until staff dismiss the notification, when both are cleared and only the
-- Gmail ID stays, so that it's reported once.
ALTER TABLE unmatched_mail
  ADD COLUMN sender text,
  ADD COLUMN subject text;
