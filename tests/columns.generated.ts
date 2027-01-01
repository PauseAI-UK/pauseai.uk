// Each table's columns, as an INSERT takes them, from the schema the
// migrations leave. Generated: don't edit it by hand. `npm run db:schema`
// writes it with schema.sql, and netlify/database/schema.test.ts fails while
// it's out of date. The tests' builders (tests/build.ts) type their rows by it.

/** Each table's columns, as an INSERT takes them: one it may leave out is optional. */
export type Insert = {
  ask_kind_statuses: {
    kind: string;
    status: string;
    org_id?: number;
  };
  ask_statuses: {
    notable_person_id: number;
    ask: string;
    ask_kind: string;
    status: string;
    status_date?: string | Date | null;
    note?: string;
    updated_at?: string | Date;
    updated_by: string;
    org_id?: number;
  };
  asks: {
    slug: string;
    title: string;
    kind: string;
    date: string | Date;
    url?: string | null;
    org_id?: number;
  };
  audit_log: {
    id?: number;
    at?: string | Date;
    actor: string;
    action: string;
    details?: unknown;
    org_id?: number;
  };
  broadcast_answers: {
    id?: number;
    reply_id: number;
    draft_id: string;
    sent_by: string;
    body?: unknown | null;
    status: string;
    created_at?: string | Date;
    sent_at?: string | Date | null;
    gmail_message_id?: string | null;
    rfc_message_id?: string | null;
    from_gmail?: boolean;
    emoji?: string | null;
    removed_at?: string | Date | null;
    org_id?: number;
  };
  broadcast_headers: {
    mailing_id: number;
    variant: string;
    place?: unknown | null;
    picture_id?: string | null;
    org_id?: number;
  };
  broadcast_message_events: {
    id?: number;
    message_id: number;
    at?: string | Date;
    kind: string;
    details?: unknown;
    org_id?: number;
  };
  broadcast_messages: {
    id?: number;
    mailing_id: number;
    supporter_id?: number | null;
    address?: string | null;
    status: string;
    merge_values?: unknown | null;
    skip_reason?: string | null;
    sent_at?: string | Date | null;
    link_token_hash?: string | null;
    rfc_message_id?: string | null;
    topics?: string[];
    sending_since?: string | Date | null;
    not_before?: string | Date | null;
    handed_at?: string | Date | null;
    org_id?: number;
  };
  broadcast_replies: {
    id?: number;
    message_id: number;
    received_at: string | Date;
    from_address: string;
    subject: string;
    account?: string | null;
    gmail_message_id?: string | null;
    gmail_thread_id?: string | null;
    rfc_message_id?: string | null;
    blob_key?: string | null;
    automatic: boolean;
    outcome?: string | null;
    dealt_by?: string | null;
    dealt_at?: string | Date | null;
    provider_message_id?: string | null;
    body?: string | null;
    kind?: string | null;
    reaction_to?: string | null;
    removed_at?: string | Date | null;
    alerted_at?: string | Date | null;
    org_id?: number;
  };
  campaign_letters: {
    id?: number;
    campaign: string;
    subject: string;
    body: unknown;
    version?: number;
    updated_at?: string | Date;
    updated_by?: string | null;
    published_at?: string | Date | null;
    published_by?: string | null;
    org_id?: number;
  };
  campaigns: {
    slug: string;
    title: string;
    ask?: string | null;
    url?: string | null;
    created_by?: string | null;
    created_at?: string | Date | null;
    org_id?: number;
    kind?: string;
  };
  city_places: {
    geonames_id: number;
    name: string;
    country: string;
    latitude: number;
    longitude: number;
    org_id?: number;
  };
  civicrm_contacts: {
    contact_id: number;
    airtable_id?: string | null;
    email: string;
    on_hold: boolean;
    on_hold_since: string | Date;
    no_bulk_email: boolean;
    no_bulk_email_since: string | Date;
    do_not_email: boolean;
    do_not_email_since: string | Date;
    do_not_phone: boolean;
    do_not_phone_since: string | Date;
    do_not_sms: boolean;
    do_not_sms_since: string | Date;
    newsletter: string;
    newsletter_since: string | Date;
    volunteer_updates: string;
    volunteer_updates_since: string | Date;
    first_seen_at?: string | Date;
    gone_at?: string | Date | null;
    first_name?: string | null;
    last_name?: string | null;
    city?: string | null;
    postal_code?: string | null;
    joined_date?: string | Date | null;
    intent?: string | null;
    phone?: string | null;
    org_id?: number;
  };
  civicrm_erased: {
    contact_id: number;
    erased_at?: string | Date;
    org_id?: number;
  };
  civicrm_updates: {
    id?: number;
    opt_out_id?: number | null;
    choice_id?: number | null;
    change: string;
    list?: string | null;
    email?: string | null;
    contact_id?: number | null;
    occurred_at: string | Date;
    source: string;
    wording?: string | null;
    created_at?: string | Date;
    tries?: number;
    tried_at?: string | Date | null;
    status?: string | null;
    reason?: string | null;
    answered_at?: string | Date | null;
    phone?: string | null;
    org_id?: number;
  };
  conference_events: {
    conference_id: number;
    luma_event_id: string;
    org_id?: number;
  };
  conference_signups: {
    id?: number;
    conference_id: number;
    entry_id: number;
    answers?: unknown;
    bed?: string | null;
    bed_decided_by?: string | null;
    bed_decided_at?: string | Date | null;
    nights?: (string | Date)[] | null;
    hotel_confirmed_at?: string | Date | null;
    note?: string | null;
    nights_link_hash?: string | null;
    org_id?: number;
  };
  conferences: {
    id?: number;
    slug: string;
    name: string;
    nights?: (string | Date)[];
    created_by: string;
    created_at?: string | Date;
    org_id?: number;
  };
  deals_with: {
    email: string;
    part: string;
    org_id?: number;
  };
  email_blocks: {
    address: string;
    problem_id: number;
    org_id?: number;
  };
  email_erased: {
    email_hash: string;
    org_id?: number;
  };
  email_problems: {
    id?: number;
    at?: string | Date;
    address: string;
    message_id?: string | null;
    kind: string;
    reason?: string;
    can_reset: boolean;
    details?: unknown;
    gmail_message_id?: string | null;
    org_id?: number;
  };
  email_sends: {
    send_id: number;
    provider: string;
    rfc_message_id?: string | null;
    gmail_thread_id?: string | null;
    subject?: string | null;
    sender?: string | null;
    imported?: boolean;
    org_id?: number;
  };
  errors_seen: {
    id?: number;
    key: string;
    kind: string;
    route: string;
    name: string;
    code?: string | null;
    words: string;
    latest_words: string;
    latest_stack?: string | null;
    latest_browser?: string | null;
    first_seen?: string | Date;
    last_seen?: string | Date;
    count?: number;
    alerted_at?: string | Date | null;
    alerted_count?: number;
    done_at?: string | Date | null;
    done_by?: string | null;
    org_id?: number | null;
  };
  event_docs: {
    event_id: string;
    url: string;
    set_by: string;
    set_at?: string | Date;
    org_id?: number;
  };
  event_owners: {
    event_id: string;
    owner: string;
    assigned_by: string;
    assigned_at?: string | Date;
    org_id?: number;
  };
  form_entries: {
    id?: number;
    form: string;
    created_at?: string | Date;
    name: string;
    email?: string | null;
    phone?: string | null;
    city?: string | null;
    postcode?: string | null;
    contact_consent: boolean;
    utm_source?: string | null;
    bulk_notice_at?: string | Date | null;
    address_first_line?: string | null;
    org_id?: number;
    geonames_id?: number | null;
  };
  form_entry_luma: {
    entry_id: number;
    event_id: string;
    status: string;
    org_id?: number;
  };
  forms: {
    form: string;
    yes_email: boolean;
    yes_text: boolean;
    number_gives_event_texts?: boolean;
    stop_always_wins?: boolean;
    org_id?: number;
    email_gives_newsletter?: boolean;
  };
  gmail_connections: {
    email: string;
    token: Buffer;
    connected_at?: string | Date;
    history_id: string;
    name?: string;
    org_id?: number;
  };
  import_runs: {
    id?: number;
    at?: string | Date;
    job: string;
    started_by?: string | null;
    status: string;
    error?: string | null;
    result?: unknown;
    decided_by?: string | null;
    decided_at?: string | Date | null;
    problems?: unknown;
    failure?: unknown | null;
    org_id?: number;
    tried_again?: boolean;
  };
  job_presses: {
    job: string;
    started_by: string;
    started_at?: string | Date;
    org_id?: number;
  };
  letter_answers: {
    id?: number;
    reply_id: number;
    draft_id: string;
    sent_by: string;
    created_at?: string | Date;
    kept_id?: number | null;
    org_id?: number;
  };
  letter_events: {
    id?: number;
    letter_id: number;
    at?: string | Date;
    status: string;
    details?: unknown;
    org_id?: number;
  };
  letter_relays: {
    id?: number;
    letter_id: number;
    reply_id: number;
    to_supporter: boolean;
    status: string;
    reason?: string | null;
    created_at?: string | Date;
    sent_at?: string | Date | null;
    rfc_message_id?: string | null;
    org_id?: number;
  };
  letter_replies: {
    id?: number;
    letter_id: number;
    account: string;
    gmail_message_id?: string | null;
    gmail_thread_id?: string | null;
    rfc_message_id?: string | null;
    from_address: string;
    from_name?: string;
    subject?: string;
    at: string | Date;
    from_us: boolean;
    blob_key: string;
    size: number;
    from_supporter?: boolean;
    dealt_by?: string | null;
    dealt_at?: string | Date | null;
    org_id?: number;
  };
  letters: {
    id?: number;
    notable_person_id: number;
    status: string;
    created_at?: string | Date;
    sent_at?: string | Date | null;
    replied_at?: string | Date | null;
    kind: string;
    taken_at?: string | Date | null;
    org_id?: number;
  };
  letters_from_pauseai: {
    id: number;
    kind?: string;
    mailing_id: number;
    airtable_id?: string | null;
    personalised?: boolean;
    merge_values?: unknown | null;
    skip_reason?: string | null;
    own_text?: string | null;
    org_id?: number;
  };
  letters_from_supporters: {
    id: number;
    kind?: string;
    campaign: string;
    subject: string;
    postmark_mailbox?: string | null;
    airtable_id?: string | null;
    entry_id: number;
    proxy_id?: number | null;
    letter?: unknown | null;
    draft?: string | null;
    draft_approximate?: boolean | null;
    own_words?: number | null;
    copy_state?: string | null;
    copy_taken_at?: string | Date | null;
    campaign_letter_id?: number | null;
    org_id?: number;
  };
  luma_erased: {
    user_id: string;
    erased_at?: string | Date;
    org_id?: number;
  };
  luma_event_hosts: {
    event_id: string;
    user_id: string;
    added_at?: string | Date | null;
    org_id?: number;
  };
  luma_events: {
    id: string;
    name: string;
    url: string;
    start_at: string | Date;
    access: string;
    latitude?: number | null;
    longitude?: number | null;
    first_seen_at?: string | Date;
    changed_at?: string | Date;
    guests_synced_at?: string | Date | null;
    guests_error?: string | null;
    removed_at?: string | Date | null;
    tags?: string[];
    created_at?: string | Date | null;
    hosts_synced_at?: string | Date | null;
    hosts_error?: string | null;
    location_type?: string | null;
    tags_checked_at?: string | Date | null;
    guests_failure?: unknown | null;
    hosts_failure?: unknown | null;
    visibility?: string;
    require_approval?: boolean;
    location?: unknown | null;
    location_visibility?: string;
    questions?: string[] | null;
    org_id?: number;
    time_zone?: string | null;
  };
  luma_guests: {
    id: string;
    event_id: string;
    user_id: string;
    approval_status: string;
    registered_at: string | Date;
    phone?: string | null;
    postcode?: string | null;
    utm_source?: string | null;
    removed_at?: string | Date | null;
    changed_at?: string | Date;
    address_first_line?: string | null;
    org_id?: number;
  };
  luma_import_state: {
    list: string;
    full_pass_at?: string | Date | null;
    cursor?: string;
    pass_started_at?: string | Date | null;
    org_id?: number;
  };
  luma_people: {
    user_id: string;
    email: string;
    name?: string;
    contact_since?: string | Date | null;
    changed_at?: string | Date;
    contact_seen_at?: string | Date | null;
    org_id?: number;
  };
  mailing_attachments: {
    id?: number;
    mailing_id: number;
    filename: string;
    content_type: string;
    content: Buffer;
    added_at?: string | Date;
    org_id?: number;
  };
  mailings: {
    id?: number;
    title: string;
    ask?: string | null;
    airtable_field?: string | null;
    created_at?: string | Date;
    airtable_sent_between?: string | null;
    audience: string;
    channel: string;
    topic?: string | null;
    filter?: unknown | null;
    subject?: string;
    body?: unknown | null;
    created_by?: string | null;
    sent_from?: string | null;
    from_name?: string | null;
    due_at?: string | Date | null;
    state: string;
    version?: number;
    updated_at?: string | Date;
    opened_at?: string | Date;
    imported_text?: unknown | null;
    imported_text_approximate?: boolean;
    old_letters_key?: string | null;
    also_topics?: string[];
    waiting_since?: string | Date | null;
    wait_reason?: string | null;
    gave_up?: boolean;
    try_failed_at?: string | Date | null;
    failed_in_a_row?: number;
    held_back_since?: string | Date | null;
    held_back_told?: boolean;
    wait_said?: string | null;
    pasted?: unknown | null;
    finish_minutes?: number | null;
    wait_failure?: unknown | null;
    template_id?: number | null;
    to_going?: boolean;
    after_days?: number | null;
    after_what?: string | null;
    ends_at?: string | Date | null;
    org_id?: number;
    provider: string;
  };
  named_places: {
    name: string;
    latitude?: number | null;
    longitude?: number | null;
    place?: string | null;
    region?: string | null;
    looked_up_at?: string | Date;
    org_id?: number;
  };
  not_emailed: {
    email: string;
    part: string;
    org_id?: number;
  };
  notable_people: {
    id?: number;
    kind: string;
    name: string;
    salutation?: string;
    email?: string | null;
    status?: string;
    important_target?: boolean;
    personal_connection?: boolean;
    airtable_id?: string | null;
    created_at?: string | Date;
    updated_at?: string | Date;
    salutation_to_check?: boolean;
    org_id?: number;
  };
  notes: {
    id?: number;
    supporter_id?: number | null;
    notable_person_id?: number | null;
    body: string;
    written_by: string;
    created_at: string | Date;
    edited_at?: string | Date | null;
    org_id?: number;
  };
  notification_sends: {
    notification_id: number;
    channel: string;
    recipient: string;
    sent_at?: string | Date | null;
    org_id?: number;
  };
  notifications: {
    id?: number;
    kind: string;
    blocked_address?: string | null;
    mailing_id?: number | null;
    luma_event_id?: string | null;
    gmail_account?: string | null;
    facts?: unknown;
    opened_at?: string | Date;
    ended_at?: string | Date | null;
    ended_how?: string | null;
    ended_by?: string | null;
    template_id?: number | null;
    error_id?: number | null;
    campaign_slug?: string | null;
    conference_id?: number | null;
    org_id?: number;
  };
  one_off_erased: {
    account: string;
    gmail_message_id: string;
    rfc_sha256?: string | null;
    erased_at?: string | Date;
    org_id?: number;
  };
  one_off_messages: {
    id?: number;
    thread_id: number;
    account: string;
    gmail_message_id: string;
    gmail_thread_id: string;
    rfc_message_id?: string | null;
    in_reply_to?: string[];
    from_address: string;
    from_name?: string;
    to_line?: string;
    cc_line?: string;
    addresses: string[];
    subject?: string;
    at: string | Date;
    from_us: boolean;
    blob_key: string;
    size: number;
    quoted_addresses?: string[] | null;
    quoted_names?: string[] | null;
    org_id?: number;
  };
  one_off_thread_people: {
    thread_id: number;
    notable_person_id: number;
    org_id?: number;
  };
  one_off_threads: {
    id?: number;
    subject?: string;
    someone_else?: boolean;
    latest_at: string | Date;
    org_id?: number;
  };
  open_letter_requests: {
    token_hash: string;
    form: string;
    name: string;
    email: string;
    college?: string | null;
    role: string;
    show_name: boolean;
    contact_consent: boolean;
    utm_source?: string | null;
    created_at?: string | Date;
    expires_at: string | Date;
    org_id?: number;
  };
  open_letter_signatures: {
    entry_id: number;
    college?: string | null;
    role: string;
    show_name: boolean;
    org_id?: number;
  };
  opt_outs: {
    id?: number;
    address: string;
    list: string;
    source: string;
    source_ref: string;
    unsubscribed_at: string | Date;
    resubscribed_at?: string | Date | null;
    way?: string;
    recorded_by?: string | null;
    how?: string | null;
    message_id?: number | null;
    org_id?: number;
  };
  organisation_keys: {
    org_id?: number;
    service: string;
    secret: Buffer;
    set_by: string;
    set_at?: string | Date;
  };
  organisations: {
    id: number;
  };
  politician_addresses: {
    address: string;
    notable_person_id: number;
    source: string;
    added_by?: string | null;
    created_at?: string | Date;
    searched_at?: string | Date | null;
    org_id?: number;
  };
  politician_domains: {
    domain: string;
    notable_person_id: number;
    seen_at?: string | Date;
    org_id?: number;
  };
  politicians: {
    id: number;
    house: string;
    constituency?: string | null;
    party?: string;
    is_test?: boolean;
    test_postcode?: string | null;
    kind?: string;
    country?: string | null;
    official_id?: number | null;
    photo_url?: string | null;
    org_id?: number;
  };
  postcode_places: {
    postcode: string;
    latitude?: number | null;
    longitude?: number | null;
    place?: string | null;
    region?: string | null;
    looked_up_at?: string | Date;
    constituency?: string | null;
    constituency_checked?: boolean;
    org_id?: number;
  };
  preference_choices: {
    id?: number;
    address: string;
    way: string;
    topic: string;
    wording: string;
    chosen_at?: string | Date;
    refused_at?: string | Date | null;
    org_id?: number;
  };
  preference_links: {
    token_hash: string;
    address: string;
    created_at?: string | Date;
    expires_at: string | Date;
    org_id?: number;
  };
  press_coverage: {
    id?: number;
    outlet_id: number;
    title: string;
    medium: string;
    url?: string | null;
    links?: unknown | null;
    published?: string | Date | null;
    note?: string | null;
    state?: string;
    created_at?: string | Date;
    created_by: string;
    updated_at?: string | Date | null;
    updated_by?: string | null;
    org_id?: number;
  };
  press_finds: {
    id?: number;
    google_link: string;
    title: string;
    outlet_name?: string | null;
    site?: string | null;
    published?: string | Date | null;
    found_at?: string | Date;
    state?: string;
    url?: string | null;
    passage?: string | null;
    medium?: string | null;
    verdict?: string | null;
    org?: string | null;
    reason?: string | null;
    read_failure?: unknown | null;
    reads?: number;
    notified_at?: string | Date | null;
    coverage_id?: number | null;
    note?: string | null;
    edited_at?: string | Date | null;
    decided_by?: string | null;
    decided_at?: string | Date | null;
    org_id?: number;
  };
  press_outlets: {
    id?: number;
    name: string;
    lean?: string | null;
    note?: string | null;
    org_id?: number;
  };
  press_search: {
    one?: boolean;
    searched_to: string | Date;
    org_id?: number;
  };
  press_sources: {
    site: string;
    name: string;
    kind?: string | null;
    tier?: number | null;
    outlet_id?: number | null;
    reason?: string | null;
    judged_at?: string | Date;
    org_id?: number;
  };
  proxies: {
    id?: number;
    tag: string;
    supporter_email?: string | null;
    notable_person_id?: number | null;
    created_at?: string | Date;
    org_id?: number;
  };
  saved_filters: {
    id?: number;
    list: string;
    name: string;
    params: unknown;
    created_by: string;
    created_at?: string | Date;
    updated_by?: string | null;
    updated_at?: string | Date | null;
    org_id?: number;
  };
  send_events: {
    id?: number;
    send_id: number;
    at?: string | Date;
    kind: string;
    details?: unknown;
    org_id?: number;
  };
  sends: {
    id?: number;
    at?: string | Date;
    purpose: string;
    letter_id?: number | null;
    address?: string | null;
    outcome: string;
    message_id?: string | null;
    provider: string;
    from_address?: string | null;
    broadcast_message_id?: number | null;
    org_id?: number;
    went_as: string;
    broadcast_answer_id?: number | null;
    waiting_room_message_id?: number | null;
  };
  signup_upload_entries: {
    entry_id: number;
    upload_id: number;
    new_entry: boolean;
    known?: string | null;
    luma?: string | null;
    org_id?: number;
  };
  signup_uploads: {
    id?: number;
    filename: string;
    signed_on: string | Date;
    note?: string | null;
    event_id?: string | null;
    imported: number;
    held_back: number;
    uploaded_by: string;
    uploaded_at: string | Date;
    kind?: string;
    org_id?: number;
  };
  staff_accounts: {
    email: string;
    added_by: string;
    added_at?: string | Date;
    name?: string | null;
  };
  staff_nav_seen: {
    email: string;
    page: string;
    first_seen_at?: string | Date;
    org_id?: number;
  };
  staff_permissions: {
    email: string;
    permissions: string[];
    org_id?: number;
    last_login_at?: string | Date | null;
    last_seen_at?: string | Date | null;
  };
  staff_sessions: {
    token_hash: string;
    email: string;
    created_at?: string | Date;
    expires_at: string | Date;
    remember?: boolean;
    user_agent?: string | null;
    org_id?: number;
  };
  supporter_links: {
    id?: number;
    supporter_id: number;
    luma_user_id?: string | null;
    matched_by: string;
    matched_value: string;
    linked_at?: string | Date;
    form_entry_id?: number | null;
    civicrm_contact_id?: number | null;
    org_id?: number;
  };
  supporter_merges: {
    from_id: number;
    into_id: number;
    merged_at?: string | Date;
    org_id?: number;
  };
  supporters: {
    id?: number;
    created_at?: string | Date;
    first_seen_at?: string | Date | null;
    org_id?: number;
  };
  text_pictures: {
    id?: string;
    content: Buffer;
    content_type: string;
    created_by: string;
    created_at?: string | Date;
    org_id?: number;
  };
  unmatched_mail: {
    account: string;
    gmail_message_id: string;
    found_at?: string | Date;
    reported_at?: string | Date | null;
    tried_at?: string | Date | null;
    sender?: string | null;
    subject?: string | null;
    org_id?: number;
  };
  unreachable_numbers: {
    number: string;
    at?: string | Date;
    message_id?: number | null;
    org_id?: number;
    provider: string;
  };
  waiting_room: {
    id?: number;
    number: string;
    profile_name?: string;
    came_from?: string | null;
    asked_at?: string | Date | null;
    state?: string;
    held_why?: string | null;
    decided_by?: string | null;
    decided_at?: string | Date | null;
    link_sent_at?: string | Date | null;
    checking_sent_at?: string | Date | null;
    entry_id?: number | null;
    dealt_by?: string | null;
    dealt_at?: string | Date | null;
    org_id?: number;
    messaged_by?: string | null;
    messaged_at?: string | Date | null;
  };
  waiting_room_links: {
    id?: number;
    link: string;
    set_by: string;
    set_at?: string | Date;
    org_id?: number;
  };
  waiting_room_messages: {
    id?: number;
    person_id: number;
    at: string | Date;
    ours: boolean;
    kind?: string | null;
    body?: string | null;
    provider_message_id?: string | null;
    org_id?: number;
    sent_by?: string | null;
  };
  watchers: {
    mailing_id?: number | null;
    campaign_slug?: string | null;
    email: string;
    why: string;
    since?: string | Date;
    conference_id?: number | null;
    org_id?: number;
  };
  whatsapp_erased: {
    number_hash: string;
    org_id?: number;
  };
  whatsapp_template_variants: {
    id?: number;
    name?: string | null;
    body: unknown;
    status: string;
    created_by?: string | null;
    approved_at?: string | Date | null;
    rejected_at?: string | Date | null;
    rejected_reason?: string | null;
    created_at?: string | Date;
    meta_name?: string | null;
    meta_id?: string | null;
    category?: string | null;
    stopped_at?: string | Date | null;
    footer?: string | null;
    deleted_at?: string | Date | null;
    deleted_by?: string | null;
    header?: string | null;
    buttons?: unknown;
    org_id?: number;
  };
  whatsapp_templates: {
    id?: number;
    name: string;
    condition?: string | null;
    default_variant_id: number;
    conditional_variant_id?: number | null;
    created_by?: string | null;
    created_at?: string | Date;
    org_id?: number;
  };
};

/** Each table's json and jsonb columns, whose values are written as JSON rather than as an array. */
export const JSON_COLUMNS: Partial<Record<keyof Insert, readonly string[]>> = {
  audit_log: ["details"],
  broadcast_answers: ["body"],
  broadcast_headers: ["place"],
  broadcast_message_events: ["details"],
  broadcast_messages: ["merge_values"],
  campaign_letters: ["body"],
  conference_signups: ["answers"],
  email_problems: ["details"],
  import_runs: ["result", "problems", "failure"],
  letter_events: ["details"],
  letters_from_pauseai: ["merge_values"],
  letters_from_supporters: ["letter"],
  luma_events: ["guests_failure", "hosts_failure", "location"],
  mailings: ["filter", "body", "imported_text", "pasted", "wait_failure"],
  notifications: ["facts"],
  press_coverage: ["links"],
  press_finds: ["read_failure"],
  saved_filters: ["params"],
  send_events: ["details"],
  whatsapp_template_variants: ["body", "buttons"],
};
