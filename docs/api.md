# SudaPay API

Base address: `/api/v1` (for example `http://127.0.0.1:8000/api/v1`).
The live, clickable version is at `/docs` (Swagger UI) when the backend runs.

- **Login needed**: send `Authorization: Bearer <access_token>` (from `POST /auth/login`).
- **Money** values are strings with 2 decimals, for example `"1500.00"`.
- **Errors** always look like `{"error": {"code": "INSUFFICIENT_BALANCE", "message": "..."}}`.
  Some errors add more fields, for example `attempts_left` or `retry_after` (seconds).
- **Payments** accept an optional `client_ref` (8 to 64 characters). Sending the same
  `client_ref` again returns the first payment and moves no money.

This file was made from the code (OpenAPI). Endpoint count: 68.

## health

Check that the API and database are running.

| Method | Path | Login | What it does |
|---|---|---|---|
| GET | `/health` | no | Health |

## auth

OTP, registration, login, token refresh and PIN.

| Method | Path | Login | What it does |
|---|---|---|---|
| POST | `/auth/otp/request` | no | Send a 6-digit code to a phone |
| POST | `/auth/otp/verify` | no | Check the 6-digit code |
| POST | `/auth/register` | no | Create the account and wallet (after OTP) |
| POST | `/auth/login` | no | Log in with phone and password |
| POST | `/auth/refresh` | yes | Get a new token while active |
| POST | `/auth/pin/verify` | yes | Check the 6-digit PIN |
| POST | `/auth/password/forgot` | no | Forgot password 1/3: send a code by SMS |
| POST | `/auth/password/verify` | no | Forgot password 2/3: check the code |
| POST | `/auth/password/reset` | no | Forgot password 3/3: PIN + new password |
| POST | `/auth/email/request` | no | Registration: send a 6-digit code to the email |
| POST | `/auth/email/verify` | no | Registration: check the email code (gives the email token) |
| POST | `/auth/password/forgot-email` | no | Forgot password: a 6-digit code to the account email (same answer for every email) |
| POST | `/auth/password/email-verify` | no | Forgot password: check the email code (the PIN is still needed) |
| POST | `/auth/password/change` | yes | Change my password |
| POST | `/auth/device` | yes | Remember this phone (open later with the PIN) |
| POST | `/auth/pin-login` | no | Open the app on a remembered phone with the PIN |
| POST | `/auth/account/delete` | yes | Delete my account (password + PIN, balance 0) |
| GET | `/app/info` | no | Maintenance status and support email |
| POST | `/auth/pin/change` | yes | Change my PIN |
| POST | `/auth/pin/forgot` | yes | Forgot PIN 1/2: password, then a 6-digit code by email and SudaPay messages |
| POST | `/auth/pin/reset` | yes | Forgot PIN 2/2: the code + a new PIN (unlocks a locked PIN) |

## users

Profile, settings and recipient lookup.

| Method | Path | Login | What it does |
|---|---|---|---|
| GET | `/users/me` | yes | My profile |
| PATCH | `/users/me/language` | yes | Change my language |
| GET | `/users/lookup` | yes | Find who owns a phone number |

## contacts (Transfer screen)

Search, phone contacts and favourites. Privacy: names are searched only in my own contacts,
favourites and recent people; a stranger is found only by the FULL number; at most 10 results;
`/contacts/match` returns and saves only numbers of active SudaPay users (10 calls per hour).

| Method | Path | Login | What it does |
|---|---|---|---|
| GET | `/contacts` | yes | Favourites, saved contacts and recent people |
| GET | `/contacts/search?q=` | yes | Search by name or number (max 10, empty query refused) |
| POST | `/contacts/match` | yes | Picked phone contacts -> only SudaPay users (saved with my name for them) |
| DELETE | `/contacts/{user_id}` | yes | Remove a saved contact |
| PUT | `/contacts/{user_id}/favourite` | yes | Star (favourite) |
| DELETE | `/contacts/{user_id}/favourite` | yes | Remove the star |

## wallet

Balance and dashboard data.

| Method | Path | Login | What it does |
|---|---|---|---|
| GET | `/wallet` | yes | My wallet and balance |
| GET | `/wallet/overview` | yes | Dashboard data in one call |

## transfers

Send money by phone number.

| Method | Path | Login | What it does |
|---|---|---|---|
| POST | `/transfers/phone` | yes | Send money to a phone number |
| GET | `/transfers/recent-recipients` | yes | People I sent to recently |

## transactions

History and receipts.

| Method | Path | Login | What it does |
|---|---|---|---|
| GET | `/transactions` | yes | My transaction history |
| GET | `/transactions/{transaction_id}` | yes | One transaction (receipt) |

## notifications

In-app notifications (bell).

| Method | Path | Login | What it does |
|---|---|---|---|
| GET | `/notifications` | yes | My notifications, newest first |
| GET | `/notifications/unread-count` | yes | Number for the bell badge |
| POST | `/notifications/{notification_id}/read` | yes | Mark one as read |
| POST | `/notifications/read-all` | yes | Mark all as read |

## qr

My QR (fixed code), one-time QR with an amount, scan and pay.

| Method | Path | Login | What it does |
|---|---|---|---|
| POST | `/qr/paycode` | yes | Pay at shop: my one-time payment code (PIN first, 2 minutes) |
| POST | `/qr/collect` | yes | Shop: scan the customer's payment code and take the amount |
| POST | `/qr/my` | yes | My QR (always the same), or a one-time QR with an amount (15 minutes) |
| GET | `/qr/merchant` | yes | My shop QR (merchants only) |
| POST | `/qr/resolve` | yes | Check a scanned QR |
| POST | `/qr/pay` | yes | Pay a scanned QR |

## cash reload

Add money with cash through an agent voucher.

| Method | Path | Login | What it does |
|---|---|---|---|
| POST | `/reload/redeem` | yes | Add money with a Cash Reload voucher |
| POST | `/agent/vouchers` | yes | Agent: issue a voucher after taking cash |
| GET | `/agent/summary` | yes | Agent: float and vouchers |

## bills

Pay bills and buy airtime.

| Method | Path | Login | What it does |
|---|---|---|---|
| GET | `/bills/billers` | yes | Billers and mobile operators |
| POST | `/bills/pay` | yes | Pay a bill (electricity, water, internet ...) |
| POST | `/bills/airtime` | yes | Buy airtime for any Sudan number |

## requests

Request money and split bills.

| Method | Path | Login | What it does |
|---|---|---|---|
| POST | `/requests` | yes | Request money |
| GET | `/requests` | yes | My requests |
| POST | `/requests/split` | yes | Split a bill between people |
| POST | `/requests/{request_id}/pay` | yes | Pay a request |
| POST | `/requests/{request_id}/decline` | yes | Decline a request |
| POST | `/requests/{request_id}/cancel` | yes | Cancel my request |

## sms

SMS Transfer and the SMS Simulator.

| Method | Path | Login | What it does |
|---|---|---|---|
| POST | `/sms/inbound` | no | A phone sends an SMS to the SudaPay shortcode |
| GET | `/sms/inbox` | no | SMS Simulator: all messages of one phone |
| GET | `/sms/shortcode` | no | The SudaPay shortcode number |

## admin

Owner dashboard (admin role only).

| Method | Path | Login | What it does |
|---|---|---|---|
| GET | `/admin/stats` | yes | Business numbers |
| GET | `/admin/users` | yes | Search users |
| POST | `/admin/users/{user_id}/freeze` | yes | Freeze a wallet (stop all payments) |
| POST | `/admin/users/{user_id}/unfreeze` | yes | Unfreeze a wallet |
| GET | `/admin/transactions` | yes | Latest transactions (all users) |

## Roles

| Role | Who | Can use |
|---|---|---|
| customer | normal users and merchants (`is_merchant`) | all customer endpoints |
| agent | Cash Reload agents | `/agent/...` and the shared endpoints |
| admin | the owner | `/admin/...` and the shared endpoints |
| system | the SudaPay revenue wallet | cannot log in |
| biller | electricity, water, telecom accounts | cannot log in |

## Main error codes

| Code | HTTP | Meaning |
|---|---|---|
| VALIDATION_ERROR | 422 | A field is wrong. `fields` lists each problem. |
| UNAUTHORIZED / SESSION_EXPIRED | 401 | No token, or the token ended (15 minutes). |
| INVALID_CREDENTIALS | 401 | Wrong phone or password. Includes `attempts_left`. |
| MAINTENANCE | 503 | The owner switched on maintenance mode. |
| DEVICE_EXPIRED | 401 | The remembered phone must log in with the password again. |
| RATE_LIMITED | 429 | Too many requests from one IP address (or wrong voucher codes from one user). Includes `retry_after`. |
| ACCOUNT_LOCKED / PIN_LOCKED | 429 | 5 wrong tries. Includes `retry_after`. |
| PIN_INVALID | 400 | Wrong PIN. Includes `attempts_left`. |
| OTP_INVALID / OTP_EXPIRED / OTP_LOCKED / OTP_TOO_SOON / OTP_LIMIT | 400 / 429 | Problems with the SMS code. |
| INSUFFICIENT_BALANCE | 400 | Not enough money. Nothing was moved. |
| CANNOT_SEND_TO_SELF | 400 | Sender and receiver are the same wallet. |
| DAILY_LIMIT_EXCEEDED | 400 | Over 1,000,000 SDG today. Includes `remaining`. |
| WALLET_FROZEN / RECIPIENT_UNAVAILABLE | 403 / 400 | A wallet is frozen by the owner. |
| RECIPIENT_NOT_FOUND | 404 | No account uses this phone. |
| QR_INVALID / QR_EXPIRED / QR_AMOUNT_MISMATCH | 400 / 404 | Problems with a scanned code. |
| VOUCHER_INVALID / VOUCHER_USED / VOUCHER_EXPIRED | 400 / 404 | Problems with a Cash Reload code. |
| BILL_REFERENCE_INVALID | 400 | The meter or account number has the wrong format. |
