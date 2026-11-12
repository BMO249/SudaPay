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
- Malaysia mobile numbers (+60) next to Sudan numbers (+249): register, log in, send between the two countries, SMS, airtime for Maxis, CelcomDigi and U Mobile.
- Fixed My QR (like a printed QR), one-time QR with an amount.
- Forgot password: a code by SMS plus the PIN (two proofs), change PIN and change password in Settings.
  The owner gets an SMS and a notification after every change.
- Private messages: each user sees only the SMS of their own number.
- Pay at shop (like Touch 'n Go): the customer enters the PIN and shows a one-time code (2 minutes);
  the shop types the amount and scans it. The code pays once, even if scanned twice at the same moment.
- Forgot PIN: password + a code by email, then a new PIN (from Settings or the PIN screen).
- Email codes (Brevo): confirm the email at registration; forgot password by a code to the email (plus the PIN).
- Faster: the app wakes the server when it opens and loads the other screens in the background.
- Design: header with red and green in balance, green main buttons; Android dark mode fixed (no browser auto darkening).
- Open with the PIN: after the first login the phone is remembered; next time only the 6-digit PIN is needed.
- Maintenance mode: the owner sets `MAINTENANCE_MODE=true` and customers see a clear maintenance screen.
- Store rules (Google Play and App Store): privacy policy and terms pages, delete my account in Settings,
  help and support email (`SUPPORT_EMAIL`).
- Malaysia: only +60 phone numbers stay (for transfers in the demo). Malaysian operators and texts were removed.
- Works well on iPhone: nothing hides under the status bar, the camera view is fixed, the code can be pasted,
  the number pad answers at once.

## Numbers you can use in the report

| Item | Value |
|---|---|
| API endpoints | 62 |
| Database tables | 10 |
| Backend tests | 213, all passing (security, owner, account security, pay at shop, PIN login, account deletion, maintenance) |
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
| FR6 Receive by QR | `pages/app/MyQr.tsx`, `POST /qr/my` (fixed code, one-time code with an amount) |
| FR7 Transaction history and receipt | `pages/app/Activity.tsx`, `pages/app/TxDetail.tsx` |
| NFR4 Arabic and English, RTL | `i18n/`, logical CSS properties |
| NFR5 Dashboard under 3 s | measured in `frontend/e2e/pwa.mjs` |
| NFR6 Transfer under 5 s | measured in `frontend/e2e/pwa.mjs` |
| NFR7 Hashed passwords and PINs | `app/security.py` (bcrypt, see above) |
| NFR8 OTP expires in 5 minutes | `services/otp_service.py` |
| NFR9 Logout after 10 minutes idle | `auth/AuthProvider.tsx` |
| NFR10 QR safety (changed: My QR is now fixed, a QR with an amount works once within 15 minutes) | `services/qr_service.py`, `pages/app/MyQr.tsx` |
| NFR11 Voucher used once | `UNIQUE (serial_code)`, row lock in `reload_service.py` |
| NFR12 Balance never below zero | `CHECK (balance >= 0)`, locks, concurrency tests |
| NFR13 Clear error messages | error codes translated in `i18n/` |
| NFR15 Demo money (changed: the notices were removed from the site; balances still have no real value) | `WELCOME_BALANCE` in `config.py` |
