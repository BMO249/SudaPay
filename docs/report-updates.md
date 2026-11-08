# Report updates: what the built system does differently

The project report was written before the system was built. This list shows
where the finished system is different, so the report can match the code.

## Technology

| Report says | Built system | Why |
|---|---|---|
| Passwords and PINs hashed with Argon2id | bcrypt (cost 12) | bcrypt was the chosen stack. It is safe and has no extra system needs. |
| OTP kept in Redis with a 5 minute expiry | `otp_codes` table in PostgreSQL, bcrypt hash, 5 minute expiry | One database is simpler to run and explain. The expiry is a column. |
| Twilio sends SMS | SMS Simulator page inside the app | No SMS costs. The backend endpoint is ready for a real gateway. |
| Firebase Authentication checks the phone | Own OTP service in FastAPI | Fewer outside services. Full control of the rules. |
| Web Push notifications | In-app notifications (bell), refreshed every 15 seconds | Simpler and works on all browsers, including iPhone. |
| Database and backend run locally, no hosting | Deployed on Neon, Render and Vercel with HTTPS | The phone camera only works on HTTPS. |
| Six tables | Ten tables (see `database.md`) | Added for OTP, SMS, bills and requests. |
| Biometric login (device biometrics) | Not built | WebAuthn is complex. Listed as a limitation. |

## Features added after the report

- SMS Transfer (`SEND` and `BAL` by SMS, like M-Pesa and MTN MoMo).
- Bill payments with a prepaid electricity token, and airtime for Zain, MTN and Sudani.
- Request money and split bill.
- Agent screen for issuing Cash Reload vouchers.
- Owner dashboard (customers, money, fees, freeze a wallet).
- Merchant fees that go to a SudaPay revenue wallet (0% in the demo).
- Daily sending limit (1,000,000 SDG).
- Retry protection: the same payment cannot run twice.
- Installable app (PWA) that opens offline, dark mode.

## Numbers you can use in the report

| Item | Value |
|---|---|
| API endpoints | 44 |
| Database tables | 10 |
| Backend tests | 147, all passing (16 of them are security tests) |
| End-to-end test files | 4 (registration, app, services, PWA) |
| Concurrency test | 10 payments of 300 SDG at the same moment from a wallet with 1,000 SDG: exactly 3 succeed, balance 100 SDG |
| Deadlock test | 30 payments in opposite directions at the same moment: no deadlock, no money lost |
| Dashboard load | well under 3 seconds (NFR5) |
| Transfer time | about 0.4 seconds (NFR6) |
| Screens | 30+ including Arabic and English versions |

## Requirements check

| Requirement | Where it is met |
|---|---|
| FR1 Registration and identity | `pages/register/*`, `routers/otp.py`, `routers/auth.py` |
| FR2 Dashboard | `pages/app/Home.tsx`, `GET /wallet/overview` |
| FR3 Cash Reload | `pages/services/Reload.tsx`, `services/reload_service.py` |
| FR4 Send money | `pages/app/Send.tsx`, `services/transfer_service.py` |
| FR5 QR payment | `pages/app/Scan.tsx`, `services/qr_service.py` |
| FR6 Receive by QR | `pages/app/MyQr.tsx`, `POST /qr/my` (60 second refresh) |
| FR7 Transaction history and receipt | `pages/app/Activity.tsx`, `pages/app/TxDetail.tsx` |
| NFR4 Arabic and English, RTL | `i18n/`, logical CSS properties |
| NFR5 Dashboard under 3 s | measured in `frontend/e2e/pwa.mjs` |
| NFR6 Transfer under 5 s | measured in `frontend/e2e/pwa.mjs` |
| NFR7 Hashed passwords and PINs | `app/security.py` (bcrypt, see above) |
| NFR8 OTP expires in 5 minutes | `services/otp_service.py` |
| NFR9 Logout after 10 minutes idle | `auth/AuthProvider.tsx` |
| NFR10 QR refresh every 60 s | `services/qr_service.py`, `pages/app/MyQr.tsx` |
| NFR11 Voucher used once | `UNIQUE (serial_code)`, row lock in `reload_service.py` |
| NFR12 Balance never below zero | `CHECK (balance >= 0)`, locks, concurrency tests |
| NFR13 Clear error messages | error codes translated in `i18n/` |
| NFR15 Demo money | notices on Welcome, Privacy, Settings, receipts |
