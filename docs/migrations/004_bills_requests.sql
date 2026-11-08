-- ============================================================
-- SudaPay - Migration 004 (schema v4 -> v5)
-- 1. New role 'biller' (electricity, water, telecom ... accounts)
-- 2. New transaction types: bill_payment, airtime_topup, request_payment
--    and transactions.bill_reference (meter / account / phone number)
-- 3. New table billers: who can be paid as a bill and how
-- 4. New table money_requests: request money and split bill
-- This migration only adds things. It does not delete any data.
-- ============================================================

ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('customer', 'agent', 'admin', 'system', 'biller'));

ALTER TABLE transactions DROP CONSTRAINT transactions_type_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_type_check
    CHECK (type IN ('phone_transfer', 'qr_payment', 'sms_transfer', 'cash_reload',
                    'bill_payment', 'airtime_topup', 'request_payment'));

ALTER TABLE transactions ADD COLUMN bill_reference VARCHAR(40);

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

CREATE INDEX idx_req_payer     ON money_requests(payer_id, status, created_at DESC);
CREATE INDEX idx_req_requester ON money_requests(requester_id, status, created_at DESC);
CREATE INDEX idx_req_group     ON money_requests(group_id);
