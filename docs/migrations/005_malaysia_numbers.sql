-- SudaPay migration 005: Malaysia mobile numbers (+60)
-- No table changes. Phone numbers are already stored with the country code
-- (VARCHAR(15) fits +60 and 10 digits). The airtime number rule of each mobile
-- operator now checks the full number, so a Sudan operator only accepts +249
-- numbers. The Malaysian operators (Maxis, CelcomDigi, U Mobile) are added by seed.py.
BEGIN;
UPDATE billers SET reference_pattern = '^\+249[19]\d{8}$'
 WHERE code IN ('ZAIN', 'MTN', 'SUDANI');
COMMIT;
