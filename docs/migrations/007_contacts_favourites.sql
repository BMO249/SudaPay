-- SudaPay migration 007: saved contacts and favourite recipients (Transfer screen search).
-- saved_contacts: SudaPay users that the owner picked from the phone's contacts, with the name
--   AS SAVED in the owner's phone. Numbers that are not SudaPay users are never stored.
-- favourite_recipients: people the owner marked with a star.
-- Safe to run many times: scripts/setup_db.py runs it on every server start.
BEGIN;
CREATE TABLE IF NOT EXISTS saved_contacts (
    owner_user_id   UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    contact_user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    display_name    VARCHAR(100) NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    PRIMARY KEY (owner_user_id, contact_user_id),
    CONSTRAINT saved_contacts_not_self CHECK (owner_user_id <> contact_user_id)
);
CREATE TABLE IF NOT EXISTS favourite_recipients (
    owner_user_id   UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    contact_user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (owner_user_id, contact_user_id),
    CONSTRAINT favourite_recipients_not_self CHECK (owner_user_id <> contact_user_id)
);
COMMIT;
