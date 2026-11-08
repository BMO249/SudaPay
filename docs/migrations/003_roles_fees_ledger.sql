-- ============================================================
-- SudaPay - Migration 003 (schema v3 -> v4)
-- Prepares the wallet for a licensed launch:
-- 1. users.role: customer, agent (cash reload), admin (owner dashboard),
--    system (SudaPay revenue wallet)
-- 2. transactions.fee: fee taken by SudaPay (0 by default)
-- 3. balance after each transaction (statements and audit)
-- 4. transactions.client_ref: the app sends a unique id with each payment,
--    so the same payment cannot run twice on a bad network
-- This migration only adds things. It does not delete any data.
-- ============================================================

ALTER TABLE users
    ADD COLUMN role VARCHAR(10) NOT NULL DEFAULT 'customer';
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('customer', 'agent', 'admin', 'system'));

ALTER TABLE transactions
    ADD COLUMN fee                    NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN sender_balance_after   NUMERIC(14,2),
    ADD COLUMN receiver_balance_after NUMERIC(14,2),
    ADD COLUMN client_ref             VARCHAR(64);
ALTER TABLE transactions ADD CONSTRAINT transactions_fee_check
    CHECK (fee >= 0 AND fee < amount);

-- one client_ref per sender wallet
CREATE UNIQUE INDEX uq_tx_client_ref
    ON transactions(sender_wallet_id, client_ref)
    WHERE client_ref IS NOT NULL;
