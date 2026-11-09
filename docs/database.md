# SudaPay database

PostgreSQL. The full schema is in `sudapay_schema.sql` (version 5).
`backend/scripts/setup_db.py` creates it on an empty database.

## Tables (10)

| Table | What it keeps |
|---|---|
| `users` | Identity, password and PIN hashes, language, role, merchant flag, wrong try counters |
| `wallets` | One wallet per user: balance in SDG, active or frozen |
| `transactions` | Every money movement: sender wallet, receiver wallet, amount, fee, type, balances after |
| `qr_codes` | Receive codes: fixed My QR / shop QR (years), and one-time codes with an amount (15 minutes) |
| `notifications` | In-app messages, written in the user's language |
| `otp_codes` | Registration codes, stored only as a bcrypt hash |
| `sms_messages` | SMS Simulator inbox and outbox (PINs are masked) |
| `reload_vouchers` | Cash Reload codes made by agents, each usable once |
| `billers` | Electricity, water, telecom ... and the wallet that receives their payments |
| `money_requests` | Request money and split bill |

## Relations (ERD)

```mermaid
erDiagram
    users ||--|| wallets : "has one"
    users ||--o{ notifications : receives
    users ||--o{ money_requests : "asks (requester)"
    users ||--o{ money_requests : "is asked (payer)"
    wallets ||--o{ transactions : "sends (sender_wallet_id)"
    wallets ||--o{ transactions : "receives (receiver_wallet_id)"
    wallets ||--o{ qr_codes : owns
    wallets ||--o{ reload_vouchers : "issues (agent)"
    wallets ||--o| billers : "belongs to"
    transactions ||--o{ notifications : "about"
    transactions ||--o| reload_vouchers : "redeemed by"
    transactions ||--o| money_requests : "paid by"

    users {
        uuid user_id PK
        varchar phone_number UK
        varchar email UK
        text password_hash
        text pin_hash
        varchar role
        bool is_merchant
        smallint failed_pin_attempts
        timestamptz pin_locked_until
    }
    wallets {
        uuid wallet_id PK
        uuid user_id FK
        numeric balance "CHECK >= 0"
        char currency "SDG"
        bool is_active
    }
    transactions {
        uuid transaction_id PK
        uuid sender_wallet_id FK
        uuid receiver_wallet_id FK
        numeric amount "CHECK > 0"
        numeric fee
        varchar type
        varchar status
        numeric sender_balance_after
        numeric receiver_balance_after
        varchar client_ref
    }
    reload_vouchers {
        uuid voucher_id PK
        varchar serial_code UK
        numeric amount
        uuid agent_wallet_id FK
        varchar status
    }
```

## Transaction types

| Type | Sender | Receiver |
|---|---|---|
| `phone_transfer` | customer | customer |
| `qr_payment` | customer | customer or merchant |
| `sms_transfer` | customer (by SMS) | customer |
| `cash_reload` | agent | customer |
| `bill_payment` | customer | biller |
| `airtime_topup` | customer | telecom biller |
| `request_payment` | payer | requester |

Every type is one row with a sender wallet and a receiver wallet. Money is
never created: it always comes from another wallet. The welcome balance for
new users is the only exception (it is set when the wallet is made).

## Rules inside the database

These rules protect the money even if the application code had a bug:

| Rule | How |
|---|---|
| No negative balance | `CHECK (balance >= 0)` on `wallets` |
| No zero or negative payment | `CHECK (amount > 0)` on `transactions` |
| No payment to yourself | `CHECK (sender_wallet_id <> receiver_wallet_id)` |
| Fee smaller than the amount | `CHECK (fee >= 0 AND fee < amount)` |
| One wallet per user | `UNIQUE (user_id)` on `wallets` |
| One phone and one email per user | `UNIQUE` on `users` |
| A voucher code exists once | `UNIQUE (serial_code)` |
| A redeemed voucher has a date | `CHECK ((status = 'redeemed') = (redeemed_at IS NOT NULL))` |
| A paid request has its transaction | `CHECK ((status = 'paid') = (transaction_id IS NOT NULL))` |
| The same payment cannot run twice | `UNIQUE (sender_wallet_id, client_ref)` |
| Only allowed values | `CHECK` lists for role, type, status, language, currency |

## How a payment is saved (one database transaction)

1. Lock both wallets with `SELECT ... FOR UPDATE`, always in `wallet_id` order
   (this order stops two opposite payments from waiting for each other forever).
2. Check: not the same wallet, both active, enough balance, daily limit.
3. Change both balances (and the SudaPay revenue wallet if there is a fee).
4. Insert the transaction row with the balances after.
5. Insert one notification for each side.
6. Commit. If any step fails, nothing is saved.

The code is in `backend/app/services/transfer_service.py`.

## Migrations

| File | Version | Change |
|---|---|---|
| (first schema) | v2 | 7 tables: users, wallets, transactions, qr_codes, notifications, otp_codes, sms_messages |
| `migrations/002_lockout_and_cash_reload.sql` | v3 | wrong try counters, `cash_reload` type, `reload_vouchers` |
| `migrations/003_roles_fees_ledger.sql` | v4 | `role`, `fee`, balances after, `client_ref` |
| `migrations/004_bills_requests.sql` | v5 | `biller` role, bill and request types, `billers`, `money_requests` |
| `migrations/005_malaysia_numbers.sql` | v5 | No table change. Airtime number rules use the full number (+249 or +60) |

All migrations only add things. Run one with:

```powershell
cd backend
.venv\Scripts\python.exe scripts\run_sql.py ..\docs\migrations\004_bills_requests.sql
```

A new database does not need the migrations: `setup_db.py` creates version 5 directly.
