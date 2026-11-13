-- ============================================================
-- SudaPay - PostgreSQL Schema (v6)
-- Stack: FastAPI + PostgreSQL
-- 12 tables: users, wallets, transactions, qr_codes, notifications,
--            otp_codes, sms_messages, reload_vouchers, billers, money_requests,
--            saved_contacts, favourite_recipients (v6: migrations 006 and 007)
-- v4 = v2 + migrations/002_lockout_and_cash_reload.sql
--           + migrations/003_roles_fees_ledger.sql
--           + migrations/004_bills_requests.sql
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Table 1: users
CREATE TABLE users (
    user_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number   VARCHAR(15)  NOT NULL UNIQUE,
    full_name      VARCHAR(100) NOT NULL,
    email          VARCHAR(120) NOT NULL UNIQUE,
    date_of_birth  DATE         NOT NULL,
    nationality    VARCHAR(60)  NOT NULL,
    id_type        VARCHAR(20)  NOT NULL
                   CHECK (id_type IN ('passport', 'national_id')),
    password_hash  TEXT         NOT NULL,
    pin_hash       TEXT         NOT NULL,
    language       VARCHAR(2)   NOT NULL DEFAULT 'ar'
                   CHECK (language IN ('ar', 'en')),
    is_verified    BOOLEAN      NOT NULL DEFAULT FALSE,
    is_merchant    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    failed_pin_attempts   SMALLINT NOT NULL DEFAULT 0,
    pin_locked_until      TIMESTAMPTZ,
    failed_login_attempts SMALLINT NOT NULL DEFAULT 0,
    login_locked_until    TIMESTAMPTZ,
    role           VARCHAR(10)  NOT NULL DEFAULT 'customer'
                   CONSTRAINT users_role_check
                   CHECK (role IN ('customer', 'agent', 'admin', 'system', 'biller')),
    -- migration 006: 'skipped' = the user used "Skip for now" on the ID photo / selfie step
    kyc_status     VARCHAR(10)  NOT NULL DEFAULT 'verified'
                   CONSTRAINT users_kyc_status_check
                   CHECK (kyc_status IN ('verified', 'skipped'))
);

-- Table 2: wallets (one-to-one with users)
CREATE TABLE wallets (
    wallet_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
    balance     NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    currency    CHAR(3)       NOT NULL DEFAULT 'SDG' CHECK (currency = 'SDG'),
    is_active   BOOLEAN       NOT NULL DEFAULT TRUE,
    updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Table 3: transactions
CREATE TABLE transactions (
    transaction_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_wallet_id   UUID NOT NULL REFERENCES wallets(wallet_id),
    receiver_wallet_id UUID NOT NULL REFERENCES wallets(wallet_id),
    amount             NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    type               VARCHAR(20) NOT NULL
                       CONSTRAINT transactions_type_check
                       CHECK (type IN ('phone_transfer', 'qr_payment', 'sms_transfer', 'cash_reload',
                                       'bill_payment', 'airtime_topup', 'request_payment')),
    status             VARCHAR(10) NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('completed', 'pending', 'failed')),
    note               TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fee                    NUMERIC(14,2) NOT NULL DEFAULT 0,
    sender_balance_after   NUMERIC(14,2),
    receiver_balance_after NUMERIC(14,2),
    client_ref             VARCHAR(64),
    bill_reference         VARCHAR(40),
    CHECK (sender_wallet_id <> receiver_wallet_id),
    CONSTRAINT transactions_fee_check CHECK (fee >= 0 AND fee < amount)
);

-- Table 4: qr_codes
CREATE TABLE qr_codes (
    qr_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id   UUID NOT NULL REFERENCES wallets(wallet_id) ON DELETE CASCADE,
    qr_code     TEXT NOT NULL,
    amount      NUMERIC(14,2) CHECK (amount IS NULL OR amount > 0),
    expires_at  TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 5: notifications
CREATE TABLE notifications (
    notification_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    transaction_id  UUID REFERENCES transactions(transaction_id),
    message         TEXT NOT NULL,
    is_read         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 6: otp_codes (registration OTP, shown in SMS Simulator)
CREATE TABLE otp_codes (
    otp_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone       VARCHAR(15) NOT NULL,
    code_hash   TEXT        NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    used        BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    attempts    SMALLINT    NOT NULL DEFAULT 0
);

-- Table 7: sms_messages (SMS Simulator inbox/outbox)
CREATE TABLE sms_messages (
    sms_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone       VARCHAR(15) NOT NULL,
    direction   VARCHAR(3)  NOT NULL CHECK (direction IN ('in', 'out')),
    body        TEXT        NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 8: reload_vouchers (Cash Reload agent vouchers, each used once)
CREATE TABLE reload_vouchers (
    voucher_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    serial_code     VARCHAR(16)   NOT NULL UNIQUE,
    amount          NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    agent_wallet_id UUID NOT NULL REFERENCES wallets(wallet_id),
    status          VARCHAR(10)   NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active', 'redeemed', 'expired')),
    expires_at      TIMESTAMPTZ   NOT NULL,
    transaction_id  UUID REFERENCES transactions(transaction_id),
    redeemed_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CHECK ((status = 'redeemed') = (redeemed_at IS NOT NULL))
);

-- Table 9: billers (each biller owns a wallet that receives the payments)
CREATE TABLE billers (
    biller_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id         UUID NOT NULL UNIQUE REFERENCES wallets(wallet_id),
    code              VARCHAR(20)  NOT NULL UNIQUE,
    name_en           VARCHAR(100) NOT NULL,
    name_ar           VARCHAR(100) NOT NULL,
    category          VARCHAR(20)  NOT NULL
                      CHECK (category IN ('electricity', 'water', 'telecom', 'internet',
                                          'tv', 'education', 'government')),
    reference_label_en VARCHAR(60) NOT NULL,
    reference_label_ar VARCHAR(60) NOT NULL,
    reference_pattern  VARCHAR(60) NOT NULL,  -- regular expression, e.g. ^\d{11}$
    is_active         BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Table 10: money_requests (request money / split bill)
CREATE TABLE money_requests (
    request_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id   UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    payer_id       UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    amount         NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    note           TEXT,
    status         VARCHAR(10) NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'paid', 'declined', 'cancelled', 'expired')),
    group_id       UUID,  -- same value for all parts of one split bill
    transaction_id UUID REFERENCES transactions(transaction_id),
    expires_at     TIMESTAMPTZ NOT NULL,
    responded_at   TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (requester_id <> payer_id),
    CHECK ((status = 'paid') = (transaction_id IS NOT NULL))
);

-- Trigger: keep wallets.updated_at correct
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_wallets_updated_at
    BEFORE UPDATE ON wallets
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

-- Indexes
CREATE INDEX idx_tx_sender         ON transactions(sender_wallet_id, created_at DESC);
CREATE INDEX idx_tx_receiver       ON transactions(receiver_wallet_id, created_at DESC);
CREATE INDEX idx_qr_wallet_expiry  ON qr_codes(wallet_id, expires_at DESC);
CREATE INDEX idx_notif_user_unread ON notifications(user_id, is_read);
CREATE INDEX idx_otp_phone         ON otp_codes(phone, expires_at DESC);
CREATE INDEX idx_sms_phone         ON sms_messages(phone, created_at DESC);
CREATE INDEX idx_voucher_agent     ON reload_vouchers(agent_wallet_id, created_at DESC);
CREATE INDEX idx_req_payer     ON money_requests(payer_id, status, created_at DESC);
CREATE INDEX idx_req_requester ON money_requests(requester_id, status, created_at DESC);
CREATE INDEX idx_req_group     ON money_requests(group_id);
CREATE UNIQUE INDEX uq_tx_client_ref ON transactions(sender_wallet_id, client_ref)
    WHERE client_ref IS NOT NULL;

-- Table 11: saved_contacts (migration 007)
-- SudaPay users the owner picked from the phone's contacts, with the name saved in the owner's phone.
-- Numbers that are not SudaPay users are never stored.
CREATE TABLE saved_contacts (
    owner_user_id   UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    contact_user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    display_name    VARCHAR(100) NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    PRIMARY KEY (owner_user_id, contact_user_id),
    CONSTRAINT saved_contacts_not_self CHECK (owner_user_id <> contact_user_id)
);

-- Table 12: favourite_recipients (migration 007)
CREATE TABLE favourite_recipients (
    owner_user_id   UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    contact_user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (owner_user_id, contact_user_id),
    CONSTRAINT favourite_recipients_not_self CHECK (owner_user_id <> contact_user_id)
);
