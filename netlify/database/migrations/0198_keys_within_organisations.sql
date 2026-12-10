-- Keys within an organisation (plans/organisations.md, "What else changes").
--
-- A key on an outside service's id or a typed value, such as a Luma user's
-- id, an opted-out address or a campaign's slug, is unique within an
-- organisation: two organisations can each have Jane's Luma id, or a
-- campaign called "march". A key on the site's own ids, given out once
-- across every organisation, stays as it is.
--
-- Every foreign key covers the organisation as well as the row it points
-- at, so a row can't point at another organisation's: a message at another's
-- broadcast, say. Each row a foreign key points at is unique with its
-- organisation, by a key of its own where it wasn't already. Two stay as
-- they are: those to staff accounts, which belong to no organisation, and a
-- notification's to its error, which may be no organisation's.
--
-- A foreign key that empties itself when the row it points at goes
-- (ON DELETE SET NULL) empties the row's own column alone, not its
-- organisation.
--
-- The organisation is each key's last column. Every query's policy asks for
-- the organisation's rows, and an index that starts with it would look to
-- Postgres like a fine way to find them, before it has counted a table's
-- rows: one starting with the key's own value is the one wanted.

-- The foreign keys go first, as they rest on the keys that change.
ALTER TABLE politicians DROP CONSTRAINT politicians_notable_person_fkey;
ALTER TABLE letters DROP CONSTRAINT letters_notable_person_id_fkey;
ALTER TABLE letter_events DROP CONSTRAINT letter_events_letter_id_fkey;
ALTER TABLE email_sends DROP CONSTRAINT email_sends_broadcast_message_id_fkey;
ALTER TABLE email_sends DROP CONSTRAINT email_sends_letter_id_fkey;
ALTER TABLE email_blocks DROP CONSTRAINT email_blocks_problem_id_fkey;
ALTER TABLE opt_outs DROP CONSTRAINT opt_outs_message_id_fkey;
ALTER TABLE luma_guests DROP CONSTRAINT luma_guests_event_id_fkey;
ALTER TABLE luma_guests DROP CONSTRAINT luma_guests_user_id_fkey;
ALTER TABLE supporter_links DROP CONSTRAINT supporter_links_civicrm_contact_id_fkey;
ALTER TABLE supporter_links DROP CONSTRAINT supporter_links_form_entry_id_fkey;
ALTER TABLE supporter_links DROP CONSTRAINT supporter_links_luma_user_id_fkey;
ALTER TABLE supporter_links DROP CONSTRAINT supporter_links_supporter_id_fkey;
ALTER TABLE campaigns DROP CONSTRAINT campaigns_ask_fkey;
ALTER TABLE ask_statuses DROP CONSTRAINT ask_statuses_ask_ask_kind_fkey;
ALTER TABLE ask_statuses DROP CONSTRAINT ask_statuses_ask_kind_status_fkey;
ALTER TABLE ask_statuses DROP CONSTRAINT ask_statuses_notable_person_id_fkey;
ALTER TABLE letters_from_supporters DROP CONSTRAINT letters_from_supporters_campaign_fkey;
ALTER TABLE letters_from_supporters DROP CONSTRAINT letters_from_supporters_campaign_letter_id_campaign_fkey;
ALTER TABLE letters_from_supporters DROP CONSTRAINT letters_from_supporters_entry_id_fkey;
ALTER TABLE letters_from_supporters DROP CONSTRAINT letters_from_supporters_letter_fkey;
ALTER TABLE letters_from_supporters DROP CONSTRAINT letters_from_supporters_proxy_id_fkey;
ALTER TABLE mailings DROP CONSTRAINT mailings_ask_fkey;
ALTER TABLE mailings DROP CONSTRAINT mailings_template_id_fkey;
ALTER TABLE letters_from_pauseai DROP CONSTRAINT letters_from_pauseai_id_kind_fkey;
ALTER TABLE letters_from_pauseai DROP CONSTRAINT letters_from_pauseai_mailing_id_fkey;
ALTER TABLE form_entries DROP CONSTRAINT form_entries_form_fkey;
ALTER TABLE form_entry_luma DROP CONSTRAINT form_entry_luma_entry_id_fkey;
ALTER TABLE mailing_attachments DROP CONSTRAINT mailing_attachments_mailing_id_fkey;
ALTER TABLE broadcast_messages DROP CONSTRAINT broadcast_messages_mailing_id_fkey;
ALTER TABLE broadcast_messages DROP CONSTRAINT broadcast_messages_supporter_id_fkey;
ALTER TABLE broadcast_message_events DROP CONSTRAINT broadcast_message_events_answer_id_fkey;
ALTER TABLE broadcast_message_events DROP CONSTRAINT broadcast_message_events_message_id_fkey;
ALTER TABLE supporter_merges DROP CONSTRAINT supporter_merges_into_id_fkey;
ALTER TABLE letter_replies DROP CONSTRAINT letter_replies_letter_id_fkey;
ALTER TABLE notes DROP CONSTRAINT notes_notable_person_id_fkey;
ALTER TABLE notes DROP CONSTRAINT notes_supporter_id_fkey;
ALTER TABLE event_owners DROP CONSTRAINT event_owners_event_id_fkey;
ALTER TABLE event_docs DROP CONSTRAINT event_docs_event_id_fkey;
ALTER TABLE luma_event_hosts DROP CONSTRAINT luma_event_hosts_event_id_fkey;
ALTER TABLE luma_event_hosts DROP CONSTRAINT luma_event_hosts_user_id_fkey;
ALTER TABLE proxies DROP CONSTRAINT proxies_notable_person_id_fkey;
ALTER TABLE letter_relays DROP CONSTRAINT letter_relays_letter_id_fkey;
ALTER TABLE letter_relays DROP CONSTRAINT letter_relays_reply_id_fkey;
ALTER TABLE politician_domains DROP CONSTRAINT politician_domains_notable_person_id_fkey;
ALTER TABLE one_off_thread_people DROP CONSTRAINT one_off_thread_people_notable_person_id_fkey;
ALTER TABLE one_off_thread_people DROP CONSTRAINT one_off_thread_people_thread_id_fkey;
ALTER TABLE one_off_messages DROP CONSTRAINT one_off_messages_thread_id_fkey;
ALTER TABLE signup_uploads DROP CONSTRAINT signup_uploads_event_id_fkey;
ALTER TABLE signup_upload_entries DROP CONSTRAINT signup_upload_entries_entry_id_fkey;
ALTER TABLE signup_upload_entries DROP CONSTRAINT signup_upload_entries_upload_id_fkey;
ALTER TABLE politician_addresses DROP CONSTRAINT politician_addresses_notable_person_id_fkey;
ALTER TABLE civicrm_updates DROP CONSTRAINT civicrm_updates_choice_id_fkey;
ALTER TABLE civicrm_updates DROP CONSTRAINT civicrm_updates_opt_out_id_fkey;
ALTER TABLE broadcast_replies DROP CONSTRAINT broadcast_replies_message_id_fkey;
ALTER TABLE broadcast_answers DROP CONSTRAINT broadcast_answers_reply_id_fkey;
ALTER TABLE whatsapp_unreachable DROP CONSTRAINT whatsapp_unreachable_message_id_fkey;
ALTER TABLE letter_answers DROP CONSTRAINT letter_answers_kept_id_fkey;
ALTER TABLE letter_answers DROP CONSTRAINT letter_answers_reply_id_fkey;
ALTER TABLE whatsapp_templates DROP CONSTRAINT whatsapp_templates_conditional_variant_id_fkey;
ALTER TABLE whatsapp_templates DROP CONSTRAINT whatsapp_templates_default_variant_id_fkey;
ALTER TABLE broadcast_headers DROP CONSTRAINT broadcast_headers_mailing_id_fkey;
ALTER TABLE broadcast_headers DROP CONSTRAINT broadcast_headers_picture_id_fkey;
ALTER TABLE press_coverage DROP CONSTRAINT press_coverage_outlet_id_fkey;
ALTER TABLE press_finds DROP CONSTRAINT press_finds_coverage_id_fkey;
ALTER TABLE press_sources DROP CONSTRAINT press_sources_outlet_id_fkey;
ALTER TABLE campaign_letters DROP CONSTRAINT campaign_letters_campaign_fkey;
ALTER TABLE waiting_room DROP CONSTRAINT waiting_room_entry_id_fkey;
ALTER TABLE waiting_room_messages DROP CONSTRAINT waiting_room_messages_person_id_fkey;
ALTER TABLE watchers DROP CONSTRAINT watchers_campaign_slug_fkey;
ALTER TABLE watchers DROP CONSTRAINT watchers_conference_id_fkey;
ALTER TABLE watchers DROP CONSTRAINT watchers_mailing_id_fkey;
ALTER TABLE notifications DROP CONSTRAINT notifications_blocked_address_fkey;
ALTER TABLE notifications DROP CONSTRAINT notifications_campaign_slug_fkey;
ALTER TABLE notifications DROP CONSTRAINT notifications_conference_id_fkey;
ALTER TABLE notifications DROP CONSTRAINT notifications_luma_event_id_fkey;
ALTER TABLE notifications DROP CONSTRAINT notifications_mailing_id_fkey;
ALTER TABLE notifications DROP CONSTRAINT notifications_template_id_fkey;
ALTER TABLE notification_sends DROP CONSTRAINT notification_sends_notification_id_fkey;
ALTER TABLE conference_events DROP CONSTRAINT conference_events_conference_id_fkey;
ALTER TABLE conference_events DROP CONSTRAINT conference_events_luma_event_id_fkey;
ALTER TABLE conference_signups DROP CONSTRAINT conference_signups_conference_id_fkey;
ALTER TABLE conference_signups DROP CONSTRAINT conference_signups_entry_id_fkey;

-- Keys on outside ids and typed values, now within an organisation.
ALTER TABLE politicians DROP CONSTRAINT politicians_test_postcode_key, ADD CONSTRAINT politicians_test_postcode_key UNIQUE (test_postcode, org_id);
ALTER TABLE email_blocks DROP CONSTRAINT email_blocks_pkey, ADD CONSTRAINT email_blocks_pkey PRIMARY KEY (address, org_id);
ALTER TABLE opt_outs DROP CONSTRAINT opt_outs_source_source_ref_key, ADD CONSTRAINT opt_outs_source_source_ref_key UNIQUE (source, source_ref, org_id);
ALTER TABLE luma_events DROP CONSTRAINT luma_events_pkey, ADD CONSTRAINT luma_events_pkey PRIMARY KEY (id, org_id);
ALTER TABLE luma_people DROP CONSTRAINT luma_people_pkey, ADD CONSTRAINT luma_people_pkey PRIMARY KEY (user_id, org_id);
ALTER TABLE luma_guests DROP CONSTRAINT luma_guests_pkey, ADD CONSTRAINT luma_guests_pkey PRIMARY KEY (id, org_id);
ALTER TABLE luma_erased DROP CONSTRAINT luma_erased_pkey, ADD CONSTRAINT luma_erased_pkey PRIMARY KEY (user_id, org_id);
ALTER TABLE luma_import_state DROP CONSTRAINT luma_import_state_pkey, ADD CONSTRAINT luma_import_state_pkey PRIMARY KEY (list, org_id);
ALTER TABLE supporter_links DROP CONSTRAINT supporter_links_civicrm_contact_id_key, ADD CONSTRAINT supporter_links_civicrm_contact_id_key UNIQUE (civicrm_contact_id, org_id);
ALTER TABLE supporter_links DROP CONSTRAINT supporter_links_luma_user_id_key, ADD CONSTRAINT supporter_links_luma_user_id_key UNIQUE (luma_user_id, org_id);
ALTER TABLE notable_people DROP CONSTRAINT notable_people_airtable_id_key, ADD CONSTRAINT notable_people_airtable_id_key UNIQUE (airtable_id, org_id);
ALTER TABLE ask_kind_statuses DROP CONSTRAINT ask_kind_statuses_pkey, ADD CONSTRAINT ask_kind_statuses_pkey PRIMARY KEY (kind, status, org_id);
ALTER TABLE asks DROP CONSTRAINT asks_pkey, ADD CONSTRAINT asks_pkey PRIMARY KEY (slug, org_id);
ALTER TABLE asks DROP CONSTRAINT asks_slug_kind_key, ADD CONSTRAINT asks_slug_kind_key UNIQUE (slug, kind, org_id);
ALTER TABLE campaigns DROP CONSTRAINT campaigns_pkey, ADD CONSTRAINT campaigns_pkey PRIMARY KEY (slug, org_id);
ALTER TABLE letters_from_supporters DROP CONSTRAINT letters_from_supporters_airtable_id_key, ADD CONSTRAINT letters_from_supporters_airtable_id_key UNIQUE (airtable_id, org_id);
ALTER TABLE mailings DROP CONSTRAINT mailings_airtable_field_key, ADD CONSTRAINT mailings_airtable_field_key UNIQUE (airtable_field, org_id);
ALTER TABLE mailings DROP CONSTRAINT mailings_old_letters_key_key, ADD CONSTRAINT mailings_old_letters_key_key UNIQUE (old_letters_key, org_id);
ALTER TABLE letters_from_pauseai DROP CONSTRAINT letters_from_pauseai_airtable_id_key, ADD CONSTRAINT letters_from_pauseai_airtable_id_key UNIQUE (airtable_id, org_id);
ALTER TABLE postcode_places DROP CONSTRAINT postcode_places_pkey, ADD CONSTRAINT postcode_places_pkey PRIMARY KEY (postcode, org_id);
ALTER TABLE named_places DROP CONSTRAINT named_places_pkey, ADD CONSTRAINT named_places_pkey PRIMARY KEY (name, org_id);
ALTER TABLE broadcast_messages DROP CONSTRAINT broadcast_messages_provider_message_id_key, ADD CONSTRAINT broadcast_messages_provider_message_id_key UNIQUE (provider_message_id, org_id);
ALTER TABLE broadcast_messages DROP CONSTRAINT broadcast_messages_rfc_message_id_key, ADD CONSTRAINT broadcast_messages_rfc_message_id_key UNIQUE (rfc_message_id, org_id);
ALTER TABLE letter_replies DROP CONSTRAINT letter_replies_account_gmail_message_id_key, ADD CONSTRAINT letter_replies_account_gmail_message_id_key UNIQUE (account, gmail_message_id, org_id);
ALTER TABLE event_owners DROP CONSTRAINT event_owners_pkey, ADD CONSTRAINT event_owners_pkey PRIMARY KEY (event_id, org_id);
ALTER TABLE event_docs DROP CONSTRAINT event_docs_pkey, ADD CONSTRAINT event_docs_pkey PRIMARY KEY (event_id, org_id);
ALTER TABLE luma_event_hosts DROP CONSTRAINT luma_event_hosts_pkey, ADD CONSTRAINT luma_event_hosts_pkey PRIMARY KEY (event_id, user_id, org_id);
ALTER TABLE proxies DROP CONSTRAINT proxies_supporter_email_key, ADD CONSTRAINT proxies_supporter_email_key UNIQUE (supporter_email, org_id);
ALTER TABLE proxies DROP CONSTRAINT proxies_tag_key, ADD CONSTRAINT proxies_tag_key UNIQUE (tag, org_id);
ALTER TABLE politician_domains DROP CONSTRAINT politician_domains_pkey, ADD CONSTRAINT politician_domains_pkey PRIMARY KEY (domain, org_id);
ALTER TABLE one_off_messages DROP CONSTRAINT one_off_messages_account_gmail_message_id_key, ADD CONSTRAINT one_off_messages_account_gmail_message_id_key UNIQUE (account, gmail_message_id, org_id);
ALTER TABLE unmatched_mail DROP CONSTRAINT unmatched_mail_pkey, ADD CONSTRAINT unmatched_mail_pkey PRIMARY KEY (account, gmail_message_id, org_id);
ALTER TABLE staff_nav_seen DROP CONSTRAINT staff_nav_seen_pkey, ADD CONSTRAINT staff_nav_seen_pkey PRIMARY KEY (email, page, org_id);
ALTER TABLE job_presses DROP CONSTRAINT job_presses_pkey, ADD CONSTRAINT job_presses_pkey PRIMARY KEY (job, org_id);
ALTER TABLE one_off_erased DROP CONSTRAINT one_off_erased_pkey, ADD CONSTRAINT one_off_erased_pkey PRIMARY KEY (account, gmail_message_id, org_id);
ALTER TABLE whatsapp_template_variants DROP CONSTRAINT whatsapp_template_variants_meta_id_key, ADD CONSTRAINT whatsapp_template_variants_meta_id_key UNIQUE (meta_id, org_id);
ALTER TABLE whatsapp_template_variants DROP CONSTRAINT whatsapp_template_variants_meta_name_key, ADD CONSTRAINT whatsapp_template_variants_meta_name_key UNIQUE (meta_name, org_id);
ALTER TABLE civicrm_contacts DROP CONSTRAINT civicrm_contacts_pkey, ADD CONSTRAINT civicrm_contacts_pkey PRIMARY KEY (contact_id, org_id);
ALTER TABLE civicrm_erased DROP CONSTRAINT civicrm_erased_pkey, ADD CONSTRAINT civicrm_erased_pkey PRIMARY KEY (contact_id, org_id);
-- An error kept under no organisation is one row too.
ALTER TABLE errors_seen DROP CONSTRAINT errors_seen_key_key, ADD CONSTRAINT errors_seen_key_key UNIQUE NULLS NOT DISTINCT (key, org_id);
ALTER TABLE broadcast_replies DROP CONSTRAINT broadcast_replies_gmail_message_id_key, ADD CONSTRAINT broadcast_replies_gmail_message_id_key UNIQUE (gmail_message_id, org_id);
ALTER TABLE broadcast_replies DROP CONSTRAINT broadcast_replies_provider_message_id_key, ADD CONSTRAINT broadcast_replies_provider_message_id_key UNIQUE (provider_message_id, org_id);
ALTER TABLE broadcast_answers DROP CONSTRAINT broadcast_answers_draft_id_key, ADD CONSTRAINT broadcast_answers_draft_id_key UNIQUE (draft_id, org_id);
ALTER TABLE whatsapp_unreachable DROP CONSTRAINT whatsapp_unreachable_pkey, ADD CONSTRAINT whatsapp_unreachable_pkey PRIMARY KEY (number, org_id);
ALTER TABLE whatsapp_erased DROP CONSTRAINT whatsapp_erased_pkey, ADD CONSTRAINT whatsapp_erased_pkey PRIMARY KEY (number_hash, org_id);
ALTER TABLE letter_answers DROP CONSTRAINT letter_answers_draft_id_key, ADD CONSTRAINT letter_answers_draft_id_key UNIQUE (draft_id, org_id);
ALTER TABLE press_outlets DROP CONSTRAINT press_outlets_name_key, ADD CONSTRAINT press_outlets_name_key UNIQUE (name, org_id);
ALTER TABLE press_finds DROP CONSTRAINT press_finds_google_link_key, ADD CONSTRAINT press_finds_google_link_key UNIQUE (google_link, org_id);
ALTER TABLE press_search DROP CONSTRAINT press_search_pkey, ADD CONSTRAINT press_search_pkey PRIMARY KEY (one, org_id);
ALTER TABLE press_sources DROP CONSTRAINT press_sources_pkey, ADD CONSTRAINT press_sources_pkey PRIMARY KEY (site, org_id);
ALTER TABLE waiting_room DROP CONSTRAINT waiting_room_number_key, ADD CONSTRAINT waiting_room_number_key UNIQUE (number, org_id);
ALTER TABLE waiting_room_messages DROP CONSTRAINT waiting_room_messages_provider_message_id_key, ADD CONSTRAINT waiting_room_messages_provider_message_id_key UNIQUE (provider_message_id, org_id);
ALTER TABLE watchers DROP CONSTRAINT watchers_watched_email_key, ADD CONSTRAINT watchers_watched_email_key UNIQUE NULLS NOT DISTINCT (mailing_id, campaign_slug, conference_id, email, org_id);
ALTER TABLE forms DROP CONSTRAINT forms_pkey, ADD CONSTRAINT forms_pkey PRIMARY KEY (form, org_id);
ALTER TABLE deals_with DROP CONSTRAINT deals_with_pkey, ADD CONSTRAINT deals_with_pkey PRIMARY KEY (email, part, org_id);
ALTER TABLE not_emailed DROP CONSTRAINT not_emailed_pkey, ADD CONSTRAINT not_emailed_pkey PRIMARY KEY (email, part, org_id);
ALTER TABLE conferences DROP CONSTRAINT conferences_slug_key, ADD CONSTRAINT conferences_slug_key UNIQUE (slug, org_id);
DROP INDEX politicians_official_id_key;
CREATE UNIQUE INDEX politicians_official_id_key ON politicians ((
CASE
    WHEN (house = ANY (ARRAY['commons'::text, 'lords'::text])) THEN 'parliament'::text
    ELSE house
END), official_id, org_id) WHERE (official_id IS NOT NULL);
DROP INDEX email_problems_gmail;
CREATE UNIQUE INDEX email_problems_gmail ON email_problems (gmail_message_id, address, org_id) WHERE (gmail_message_id IS NOT NULL);
DROP INDEX opt_outs_open;
CREATE UNIQUE INDEX opt_outs_open ON opt_outs (way, address, list, org_id) WHERE (resubscribed_at IS NULL);
DROP INDEX one_off_messages_rfc;
CREATE UNIQUE INDEX one_off_messages_rfc ON one_off_messages (rfc_message_id, org_id) WHERE (rfc_message_id IS NOT NULL);
DROP INDEX broadcast_answers_gmail_message;
CREATE UNIQUE INDEX broadcast_answers_gmail_message ON broadcast_answers (gmail_message_id, org_id) WHERE (gmail_message_id IS NOT NULL);
DROP INDEX campaign_letters_one_draft;
CREATE UNIQUE INDEX campaign_letters_one_draft ON campaign_letters (campaign, org_id) WHERE (published_at IS NULL);
DROP INDEX notifications_open;
CREATE UNIQUE INDEX notifications_open ON notifications (kind, blocked_address, mailing_id, luma_event_id, gmail_account, template_id, error_id, campaign_slug, conference_id, ((facts ->> 'job'::text)), org_id) NULLS NOT DISTINCT WHERE (ended_at IS NULL);

-- Each row a foreign key points at, unique with its organisation.
ALTER TABLE notable_people ADD CONSTRAINT notable_people_id_kind_org_id_key UNIQUE (id, kind, org_id);
ALTER TABLE notable_people ADD CONSTRAINT notable_people_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE letters ADD CONSTRAINT letters_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE broadcast_messages ADD CONSTRAINT broadcast_messages_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE email_problems ADD CONSTRAINT email_problems_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE form_entries ADD CONSTRAINT form_entries_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE supporters ADD CONSTRAINT supporters_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE campaign_letters ADD CONSTRAINT campaign_letters_id_campaign_org_id_key UNIQUE (id, campaign, org_id);
ALTER TABLE letters ADD CONSTRAINT letters_id_kind_org_id_key UNIQUE (id, kind, org_id);
ALTER TABLE proxies ADD CONSTRAINT proxies_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE whatsapp_templates ADD CONSTRAINT whatsapp_templates_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE mailings ADD CONSTRAINT mailings_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE broadcast_answers ADD CONSTRAINT broadcast_answers_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE letter_replies ADD CONSTRAINT letter_replies_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE one_off_threads ADD CONSTRAINT one_off_threads_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE signup_uploads ADD CONSTRAINT signup_uploads_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE preference_choices ADD CONSTRAINT preference_choices_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE opt_outs ADD CONSTRAINT opt_outs_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE broadcast_replies ADD CONSTRAINT broadcast_replies_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE whatsapp_template_variants ADD CONSTRAINT whatsapp_template_variants_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE text_pictures ADD CONSTRAINT text_pictures_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE press_outlets ADD CONSTRAINT press_outlets_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE press_coverage ADD CONSTRAINT press_coverage_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE waiting_room ADD CONSTRAINT waiting_room_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE conferences ADD CONSTRAINT conferences_id_org_id_key UNIQUE (id, org_id);
ALTER TABLE notifications ADD CONSTRAINT notifications_id_org_id_key UNIQUE (id, org_id);

-- The foreign keys again, over the organisation too.
ALTER TABLE politicians ADD CONSTRAINT politicians_notable_person_fkey FOREIGN KEY (id, kind, org_id) REFERENCES notable_people(id, kind, org_id) ON DELETE CASCADE;
ALTER TABLE letters ADD CONSTRAINT letters_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES notable_people(id, org_id);
ALTER TABLE letter_events ADD CONSTRAINT letter_events_letter_id_fkey FOREIGN KEY (letter_id, org_id) REFERENCES letters(id, org_id) ON DELETE CASCADE;
ALTER TABLE email_sends ADD CONSTRAINT email_sends_broadcast_message_id_fkey FOREIGN KEY (broadcast_message_id, org_id) REFERENCES broadcast_messages(id, org_id) ON DELETE SET NULL (broadcast_message_id);
ALTER TABLE email_sends ADD CONSTRAINT email_sends_letter_id_fkey FOREIGN KEY (letter_id, org_id) REFERENCES letters(id, org_id) ON DELETE SET NULL (letter_id);
ALTER TABLE email_blocks ADD CONSTRAINT email_blocks_problem_id_fkey FOREIGN KEY (problem_id, org_id) REFERENCES email_problems(id, org_id);
ALTER TABLE opt_outs ADD CONSTRAINT opt_outs_message_id_fkey FOREIGN KEY (message_id, org_id) REFERENCES broadcast_messages(id, org_id) ON DELETE SET NULL (message_id);
ALTER TABLE luma_guests ADD CONSTRAINT luma_guests_event_id_fkey FOREIGN KEY (event_id, org_id) REFERENCES luma_events(id, org_id) ON DELETE CASCADE;
ALTER TABLE luma_guests ADD CONSTRAINT luma_guests_user_id_fkey FOREIGN KEY (user_id, org_id) REFERENCES luma_people(user_id, org_id) ON DELETE CASCADE;
ALTER TABLE supporter_links ADD CONSTRAINT supporter_links_civicrm_contact_id_fkey FOREIGN KEY (civicrm_contact_id, org_id) REFERENCES civicrm_contacts(contact_id, org_id) ON DELETE CASCADE;
ALTER TABLE supporter_links ADD CONSTRAINT supporter_links_form_entry_id_fkey FOREIGN KEY (form_entry_id, org_id) REFERENCES form_entries(id, org_id) ON DELETE CASCADE;
ALTER TABLE supporter_links ADD CONSTRAINT supporter_links_luma_user_id_fkey FOREIGN KEY (luma_user_id, org_id) REFERENCES luma_people(user_id, org_id) ON DELETE CASCADE;
ALTER TABLE supporter_links ADD CONSTRAINT supporter_links_supporter_id_fkey FOREIGN KEY (supporter_id, org_id) REFERENCES supporters(id, org_id) ON DELETE CASCADE;
ALTER TABLE campaigns ADD CONSTRAINT campaigns_ask_fkey FOREIGN KEY (ask, org_id) REFERENCES asks(slug, org_id);
ALTER TABLE ask_statuses ADD CONSTRAINT ask_statuses_ask_ask_kind_fkey FOREIGN KEY (ask, ask_kind, org_id) REFERENCES asks(slug, kind, org_id) ON UPDATE CASCADE;
ALTER TABLE ask_statuses ADD CONSTRAINT ask_statuses_ask_kind_status_fkey FOREIGN KEY (ask_kind, status, org_id) REFERENCES ask_kind_statuses(kind, status, org_id);
ALTER TABLE ask_statuses ADD CONSTRAINT ask_statuses_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES notable_people(id, org_id) ON DELETE CASCADE;
ALTER TABLE letters_from_supporters ADD CONSTRAINT letters_from_supporters_campaign_fkey FOREIGN KEY (campaign, org_id) REFERENCES campaigns(slug, org_id);
ALTER TABLE letters_from_supporters ADD CONSTRAINT letters_from_supporters_campaign_letter_id_campaign_fkey FOREIGN KEY (campaign_letter_id, campaign, org_id) REFERENCES campaign_letters(id, campaign, org_id);
ALTER TABLE letters_from_supporters ADD CONSTRAINT letters_from_supporters_entry_id_fkey FOREIGN KEY (entry_id, org_id) REFERENCES form_entries(id, org_id);
ALTER TABLE letters_from_supporters ADD CONSTRAINT letters_from_supporters_letter_fkey FOREIGN KEY (id, kind, org_id) REFERENCES letters(id, kind, org_id) ON DELETE CASCADE;
ALTER TABLE letters_from_supporters ADD CONSTRAINT letters_from_supporters_proxy_id_fkey FOREIGN KEY (proxy_id, org_id) REFERENCES proxies(id, org_id);
ALTER TABLE mailings ADD CONSTRAINT mailings_ask_fkey FOREIGN KEY (ask, org_id) REFERENCES asks(slug, org_id);
ALTER TABLE mailings ADD CONSTRAINT mailings_template_id_fkey FOREIGN KEY (template_id, org_id) REFERENCES whatsapp_templates(id, org_id);
ALTER TABLE letters_from_pauseai ADD CONSTRAINT letters_from_pauseai_id_kind_fkey FOREIGN KEY (id, kind, org_id) REFERENCES letters(id, kind, org_id) ON DELETE CASCADE;
ALTER TABLE letters_from_pauseai ADD CONSTRAINT letters_from_pauseai_mailing_id_fkey FOREIGN KEY (mailing_id, org_id) REFERENCES mailings(id, org_id);
ALTER TABLE form_entries ADD CONSTRAINT form_entries_form_fkey FOREIGN KEY (form, org_id) REFERENCES forms(form, org_id);
ALTER TABLE form_entry_luma ADD CONSTRAINT form_entry_luma_entry_id_fkey FOREIGN KEY (entry_id, org_id) REFERENCES form_entries(id, org_id) ON DELETE CASCADE;
ALTER TABLE mailing_attachments ADD CONSTRAINT mailing_attachments_mailing_id_fkey FOREIGN KEY (mailing_id, org_id) REFERENCES mailings(id, org_id) ON DELETE CASCADE;
ALTER TABLE broadcast_messages ADD CONSTRAINT broadcast_messages_mailing_id_fkey FOREIGN KEY (mailing_id, org_id) REFERENCES mailings(id, org_id) ON DELETE CASCADE;
ALTER TABLE broadcast_messages ADD CONSTRAINT broadcast_messages_supporter_id_fkey FOREIGN KEY (supporter_id, org_id) REFERENCES supporters(id, org_id) ON DELETE SET NULL (supporter_id);
ALTER TABLE broadcast_message_events ADD CONSTRAINT broadcast_message_events_answer_id_fkey FOREIGN KEY (answer_id, org_id) REFERENCES broadcast_answers(id, org_id) ON DELETE CASCADE;
ALTER TABLE broadcast_message_events ADD CONSTRAINT broadcast_message_events_message_id_fkey FOREIGN KEY (message_id, org_id) REFERENCES broadcast_messages(id, org_id) ON DELETE CASCADE;
ALTER TABLE supporter_merges ADD CONSTRAINT supporter_merges_into_id_fkey FOREIGN KEY (into_id, org_id) REFERENCES supporters(id, org_id) ON DELETE CASCADE;
ALTER TABLE letter_replies ADD CONSTRAINT letter_replies_letter_id_fkey FOREIGN KEY (letter_id, org_id) REFERENCES letters(id, org_id) ON DELETE CASCADE;
ALTER TABLE notes ADD CONSTRAINT notes_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES notable_people(id, org_id) ON DELETE CASCADE;
ALTER TABLE notes ADD CONSTRAINT notes_supporter_id_fkey FOREIGN KEY (supporter_id, org_id) REFERENCES supporters(id, org_id) ON DELETE CASCADE;
ALTER TABLE event_owners ADD CONSTRAINT event_owners_event_id_fkey FOREIGN KEY (event_id, org_id) REFERENCES luma_events(id, org_id) ON DELETE CASCADE;
ALTER TABLE event_docs ADD CONSTRAINT event_docs_event_id_fkey FOREIGN KEY (event_id, org_id) REFERENCES luma_events(id, org_id) ON DELETE CASCADE;
ALTER TABLE luma_event_hosts ADD CONSTRAINT luma_event_hosts_event_id_fkey FOREIGN KEY (event_id, org_id) REFERENCES luma_events(id, org_id) ON DELETE CASCADE;
ALTER TABLE luma_event_hosts ADD CONSTRAINT luma_event_hosts_user_id_fkey FOREIGN KEY (user_id, org_id) REFERENCES luma_people(user_id, org_id) ON DELETE CASCADE;
ALTER TABLE proxies ADD CONSTRAINT proxies_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES notable_people(id, org_id) ON DELETE CASCADE;
ALTER TABLE letter_relays ADD CONSTRAINT letter_relays_letter_id_fkey FOREIGN KEY (letter_id, org_id) REFERENCES letters(id, org_id) ON DELETE CASCADE;
ALTER TABLE letter_relays ADD CONSTRAINT letter_relays_reply_id_fkey FOREIGN KEY (reply_id, org_id) REFERENCES letter_replies(id, org_id) ON DELETE CASCADE;
ALTER TABLE politician_domains ADD CONSTRAINT politician_domains_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES notable_people(id, org_id) ON DELETE CASCADE;
ALTER TABLE one_off_thread_people ADD CONSTRAINT one_off_thread_people_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES notable_people(id, org_id) ON DELETE CASCADE;
ALTER TABLE one_off_thread_people ADD CONSTRAINT one_off_thread_people_thread_id_fkey FOREIGN KEY (thread_id, org_id) REFERENCES one_off_threads(id, org_id) ON DELETE CASCADE;
ALTER TABLE one_off_messages ADD CONSTRAINT one_off_messages_thread_id_fkey FOREIGN KEY (thread_id, org_id) REFERENCES one_off_threads(id, org_id) ON DELETE CASCADE;
ALTER TABLE signup_uploads ADD CONSTRAINT signup_uploads_event_id_fkey FOREIGN KEY (event_id, org_id) REFERENCES luma_events(id, org_id) ON DELETE SET NULL (event_id);
ALTER TABLE signup_upload_entries ADD CONSTRAINT signup_upload_entries_entry_id_fkey FOREIGN KEY (entry_id, org_id) REFERENCES form_entries(id, org_id) ON DELETE CASCADE;
ALTER TABLE signup_upload_entries ADD CONSTRAINT signup_upload_entries_upload_id_fkey FOREIGN KEY (upload_id, org_id) REFERENCES signup_uploads(id, org_id) ON DELETE CASCADE;
ALTER TABLE politician_addresses ADD CONSTRAINT politician_addresses_notable_person_id_fkey FOREIGN KEY (notable_person_id, org_id) REFERENCES notable_people(id, org_id) ON DELETE CASCADE;
ALTER TABLE civicrm_updates ADD CONSTRAINT civicrm_updates_choice_id_fkey FOREIGN KEY (choice_id, org_id) REFERENCES preference_choices(id, org_id) ON DELETE CASCADE;
ALTER TABLE civicrm_updates ADD CONSTRAINT civicrm_updates_opt_out_id_fkey FOREIGN KEY (opt_out_id, org_id) REFERENCES opt_outs(id, org_id) ON DELETE CASCADE;
ALTER TABLE broadcast_replies ADD CONSTRAINT broadcast_replies_message_id_fkey FOREIGN KEY (message_id, org_id) REFERENCES broadcast_messages(id, org_id) ON DELETE CASCADE;
ALTER TABLE broadcast_answers ADD CONSTRAINT broadcast_answers_reply_id_fkey FOREIGN KEY (reply_id, org_id) REFERENCES broadcast_replies(id, org_id) ON DELETE CASCADE;
ALTER TABLE whatsapp_unreachable ADD CONSTRAINT whatsapp_unreachable_message_id_fkey FOREIGN KEY (message_id, org_id) REFERENCES broadcast_messages(id, org_id) ON DELETE SET NULL (message_id);
ALTER TABLE letter_answers ADD CONSTRAINT letter_answers_kept_id_fkey FOREIGN KEY (kept_id, org_id) REFERENCES letter_replies(id, org_id) ON DELETE SET NULL (kept_id);
ALTER TABLE letter_answers ADD CONSTRAINT letter_answers_reply_id_fkey FOREIGN KEY (reply_id, org_id) REFERENCES letter_replies(id, org_id) ON DELETE CASCADE;
ALTER TABLE whatsapp_templates ADD CONSTRAINT whatsapp_templates_conditional_variant_id_fkey FOREIGN KEY (conditional_variant_id, org_id) REFERENCES whatsapp_template_variants(id, org_id);
ALTER TABLE whatsapp_templates ADD CONSTRAINT whatsapp_templates_default_variant_id_fkey FOREIGN KEY (default_variant_id, org_id) REFERENCES whatsapp_template_variants(id, org_id);
ALTER TABLE broadcast_headers ADD CONSTRAINT broadcast_headers_mailing_id_fkey FOREIGN KEY (mailing_id, org_id) REFERENCES mailings(id, org_id) ON DELETE CASCADE;
ALTER TABLE broadcast_headers ADD CONSTRAINT broadcast_headers_picture_id_fkey FOREIGN KEY (picture_id, org_id) REFERENCES text_pictures(id, org_id) ON DELETE SET NULL (picture_id);
ALTER TABLE press_coverage ADD CONSTRAINT press_coverage_outlet_id_fkey FOREIGN KEY (outlet_id, org_id) REFERENCES press_outlets(id, org_id) ON DELETE RESTRICT;
ALTER TABLE press_finds ADD CONSTRAINT press_finds_coverage_id_fkey FOREIGN KEY (coverage_id, org_id) REFERENCES press_coverage(id, org_id) ON DELETE RESTRICT;
ALTER TABLE press_sources ADD CONSTRAINT press_sources_outlet_id_fkey FOREIGN KEY (outlet_id, org_id) REFERENCES press_outlets(id, org_id) ON DELETE SET NULL (outlet_id);
ALTER TABLE campaign_letters ADD CONSTRAINT campaign_letters_campaign_fkey FOREIGN KEY (campaign, org_id) REFERENCES campaigns(slug, org_id) ON DELETE CASCADE;
ALTER TABLE waiting_room ADD CONSTRAINT waiting_room_entry_id_fkey FOREIGN KEY (entry_id, org_id) REFERENCES form_entries(id, org_id) ON DELETE SET NULL (entry_id);
ALTER TABLE waiting_room_messages ADD CONSTRAINT waiting_room_messages_person_id_fkey FOREIGN KEY (person_id, org_id) REFERENCES waiting_room(id, org_id) ON DELETE CASCADE;
ALTER TABLE watchers ADD CONSTRAINT watchers_campaign_slug_fkey FOREIGN KEY (campaign_slug, org_id) REFERENCES campaigns(slug, org_id) ON DELETE CASCADE;
ALTER TABLE watchers ADD CONSTRAINT watchers_conference_id_fkey FOREIGN KEY (conference_id, org_id) REFERENCES conferences(id, org_id) ON DELETE CASCADE;
ALTER TABLE watchers ADD CONSTRAINT watchers_mailing_id_fkey FOREIGN KEY (mailing_id, org_id) REFERENCES mailings(id, org_id) ON DELETE CASCADE;
ALTER TABLE notifications ADD CONSTRAINT notifications_blocked_address_fkey FOREIGN KEY (blocked_address, org_id) REFERENCES email_blocks(address, org_id) ON DELETE CASCADE;
ALTER TABLE notifications ADD CONSTRAINT notifications_campaign_slug_fkey FOREIGN KEY (campaign_slug, org_id) REFERENCES campaigns(slug, org_id) ON DELETE CASCADE;
ALTER TABLE notifications ADD CONSTRAINT notifications_conference_id_fkey FOREIGN KEY (conference_id, org_id) REFERENCES conferences(id, org_id) ON DELETE CASCADE;
ALTER TABLE notifications ADD CONSTRAINT notifications_luma_event_id_fkey FOREIGN KEY (luma_event_id, org_id) REFERENCES luma_events(id, org_id) ON DELETE CASCADE;
ALTER TABLE notifications ADD CONSTRAINT notifications_mailing_id_fkey FOREIGN KEY (mailing_id, org_id) REFERENCES mailings(id, org_id) ON DELETE CASCADE;
ALTER TABLE notifications ADD CONSTRAINT notifications_template_id_fkey FOREIGN KEY (template_id, org_id) REFERENCES whatsapp_templates(id, org_id) ON DELETE CASCADE;
ALTER TABLE notification_sends ADD CONSTRAINT notification_sends_notification_id_fkey FOREIGN KEY (notification_id, org_id) REFERENCES notifications(id, org_id) ON DELETE CASCADE;
ALTER TABLE conference_events ADD CONSTRAINT conference_events_conference_id_fkey FOREIGN KEY (conference_id, org_id) REFERENCES conferences(id, org_id) ON DELETE CASCADE;
ALTER TABLE conference_events ADD CONSTRAINT conference_events_luma_event_id_fkey FOREIGN KEY (luma_event_id, org_id) REFERENCES luma_events(id, org_id) ON DELETE CASCADE;
ALTER TABLE conference_signups ADD CONSTRAINT conference_signups_conference_id_fkey FOREIGN KEY (conference_id, org_id) REFERENCES conferences(id, org_id) ON DELETE CASCADE;
ALTER TABLE conference_signups ADD CONSTRAINT conference_signups_entry_id_fkey FOREIGN KEY (entry_id, org_id) REFERENCES form_entries(id, org_id) ON DELETE CASCADE;
