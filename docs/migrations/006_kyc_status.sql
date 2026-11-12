-- SudaPay migration 006: remember if the user finished the identity step or skipped it.
-- 'verified' = ID photos and selfie were taken, 'skipped' = "Skip for now" was used
-- (only possible while ALLOW_KYC_SKIP=true). Old accounts are 'verified'.
-- Safe to run many times: scripts/setup_db.py runs it on every server start.
BEGIN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status VARCHAR(10) NOT NULL DEFAULT 'verified';
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_kyc_status_check') THEN
        ALTER TABLE users ADD CONSTRAINT users_kyc_status_check CHECK (kyc_status IN ('verified', 'skipped'));
    END IF;
END $$;
COMMIT;
