-- ============================================================
-- SudaPay - Migration 002 (schema v2 -> v3)
-- 1. Counters to lock PIN, login and OTP after 5 wrong tries
-- 2. New transaction type: cash_reload
-- 3. New table: reload_vouchers (Cash Reload agent vouchers)
-- This migration only adds things. It does not delete any data.
-- Run it once with:  python scripts/run_sql.py ../docs/migrations/002_lockout_and_cash_reload.sql
-- ============================================================

-- 1. Lock after 5 wrong tries
ALTER TABLE users
    ADD COLUMN failed_pin_attempts   SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN pin_locked_until      TIMESTAMPTZ,
    ADD COLUMN failed_login_attempts SMALLINT NOT NULL DEFAULT 0,
    ADD COLUMN login_locked_until    TIMESTAMPTZ;

ALTER TABLE otp_codes
    ADD COLUMN attempts SMALLINT NOT NULL DEFAULT 0;

-- 2. New transaction type
ALTER TABLE transactions DROP CONSTRAINT transactions_type_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_type_check
    CHECK (type IN ('phone_transfer', 'qr_payment', 'sms_transfer', 'cash_reload'));

-- 3. Agent vouchers (each serial code can be used only once)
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

CREATE INDEX idx_voucher_agent ON reload_vouchers(agent_wallet_id, created_at DESC);
