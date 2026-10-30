-- ============================================================
-- SudaPay - PostgreSQL Schema (v2)
-- Stack: FastAPI + PostgreSQL
-- 7 tables: users, wallets, transactions, qr_codes,
--           notifications, otp_codes, sms_messages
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
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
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
                       CHECK (type IN ('phone_transfer', 'qr_payment', 'sms_transfer')),
    status             VARCHAR(10) NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('completed', 'pending', 'failed')),
    note               TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (sender_wallet_id <> receiver_wallet_id)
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
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 7: sms_messages (SMS Simulator inbox/outbox)
CREATE TABLE sms_messages (
    sms_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone       VARCHAR(15) NOT NULL,
    direction   VARCHAR(3)  NOT NULL CHECK (direction IN ('in', 'out')),
    body        TEXT        NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
