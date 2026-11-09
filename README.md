# SudaPay

SudaPay is a digital wallet website for Sudan. People can send money by phone
number, pay shops with a QR code, receive money with their own QR code, pay
bills, buy airtime, add money with cash at an agent, and send money by SMS
from a basic phone. It works in Arabic (right to left) and English, on any
phone browser, and it can be installed like an app.

Final year project, City University Malaysia.

> **Simulation.** All balances are demo money with no real value. Identity
> checks are simulated. Money moves between wallets for real inside the
> database, with the same rules a licensed wallet would use.

## Features

| Area | What the user can do |
|---|---|
| Registration | Language, privacy notice, phone number, 6-digit SMS code, personal details, nationality and ID type, ID photos and selfie (simulated check), 6-digit PIN. A welcome balance is added. |
| Login | Phone and password. The account locks for 15 minutes after 5 wrong tries. Auto logout after 10 minutes without activity. |
| Dashboard | Balance (can be hidden), quick actions, services, latest transactions, notification bell with a counter. |
| Send money | Type a phone number, see the name of the person, amount, note, PIN, receipt. Both people get a notification. |
| QR | Scan a code with the camera to pay. My QR is fixed (it can be printed or shared). A QR with a fixed amount works for one payment within 15 minutes. Merchants have a shop QR. |
| Cash Reload | An agent takes cash and gives a 16-digit voucher code. The customer types it to add money. Each code works once. |
| Bills and airtime | Electricity (with a prepaid meter token), water, internet, TV. Airtime for Zain, MTN and Sudani. |
| Requests | Ask someone for money, pay or decline a request, split a bill equally. |
| History | All transactions with filters, details, receipt as an image to download or share. |
| SMS Transfer | `SEND <amount> <phone> <PIN>` and `BAL <PIN>` sent to the shortcode 7000, using the same transfer rules as the app. |
| Agent screen | Agent balance, issue vouchers, see used and open vouchers. |
| Owner dashboard | Customers, money in the system, fees earned, today's volume, search users, freeze a wallet. |
| App | Installable (PWA), opens offline, dark mode, Arabic and English. |

## Technology

| Part | Choice |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router |
| Backend | Python, FastAPI, SQLAlchemy 2, psycopg 3 |
| Database | PostgreSQL 17 |
| Security | bcrypt for passwords, PINs and SMS codes; JWT tokens (15 minutes) |
| QR | `qrcode` (draw), `jsqr` (read from the camera) |
| Tests | pytest (172 backend tests), end-to-end tests with headless Edge |

## Project folders

```
SudaPay/
  backend/
    app/
      main.py            API start, routers, error format, security headers
      config.py          settings (secrets come from .env)
      database.py        database connection
      security.py        bcrypt hashing and JWT tokens
      deps.py            "who is logged in" and role checks
      errors.py          one error format with error codes
      messages.py        SMS and notification texts in Arabic and English
      models/            one file per database table
      schemas/           request and response checks (pydantic)
      routers/           the API endpoints
      services/          the business rules
        transfer_service.py   THE function that moves money
    scripts/             run_sql.py (migrations), setup_db.py (new database)
    seed.py              demo accounts and data
    tests/               pytest tests
  frontend/
    src/
      api/               API client and typed endpoint functions
      auth/              login state, idle logout, route guards
      i18n/              Arabic and English texts
      components/        shared parts (buttons, PIN pad, bottom bar ...)
      pages/             the screens
      styles/            design tokens and CSS
    public/              icons, manifest, service worker
    e2e/                 end-to-end tests
  docs/                  schema, migrations, API list, guides
```

## Run it on your computer (Windows)

You need Python 3.12 or newer, Node.js 22 or newer and PostgreSQL 17.

### 1. Database

Create an empty database called `sudapay` in PostgreSQL (for example with pgAdmin).

### 2. Backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
```

Open `backend\.env` and write your `DATABASE_URL` and a long random `SECRET_KEY`.
Then create the tables and the demo data, and start the API:

```powershell
.venv\Scripts\python.exe scripts\setup_db.py --seed
.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

The API runs on http://127.0.0.1:8000 and its documentation is on http://127.0.0.1:8000/docs.

### 3. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. To test on a phone in the same Wi-Fi, open
`http://<your-computer-IP>:5173`. The camera needs HTTPS on a phone, so use
"Scan from a photo" there, or the deployed version.

## Real accounts or demo accounts

The database can start in two ways:

- **Real use** (no test accounts): `seed.py --no-demo` adds only the SudaPay revenue
  wallet and the billers. Register in the app, then make your account the owner:
  `.venv\Scripts\python.exe scripts\make_owner.py <your phone>`.
  The owner has a normal wallet and opens the owner dashboard from Home.
  From the dashboard the owner can make an account an agent or a merchant.
- **Demo data**: `seed.py` adds the accounts below (used by the end-to-end tests).

## Demo accounts

All demo accounts use the password `Demo1234` and the PIN `246810`.

| Role | Phone | Name |
|---|---|---|
| Customer (main demo) | 0911111111 | Ahmed Hassan |
| Customer | 0922222222 | Fatima Osman |
| Customer | 0933333333 | Sara Babiker |
| Customer | 0944444444 | Mohammed Idris |
| Customer (Malaysia) | +60 12-222 2222 (choose 🇲🇾 +60, type 0122222222) | Aisha Rahman |
| Merchant | 0955555555 | Al-Amal Market |
| Merchant | 0966666666 | Nile Pharmacy |
| Agent | 0977777777 | Omdurman Souq Agent |
| Owner (admin) | 0900000000 | SudaPay Admin |

Cash Reload vouchers: `4821-7730-1956-2048` (5,000 SDG), `7310-5829-4610-3857`
(10,000 SDG), `1205-9384-7612-0394` (2,000 SDG). Each one works once. The agent
account can make new ones.

## Tests

```powershell
cd backend
.venv\Scripts\python.exe -m pytest
```

The tests use a separate database (`sudapay_test`) that they create by
themselves. They never touch the `sudapay` data. They check the money rules,
including 10 payments at the same moment from one wallet and 30 payments in
opposite directions at the same moment (no negative balance, no deadlock).

End-to-end tests (backend and frontend must be running):

```powershell
cd frontend
npm run e2e
```

See `frontend/e2e/README.md`.

## Documents

| File | Content |
|---|---|
| `docs/api.md` | Every API endpoint, roles and error codes |
| `docs/database.md` | Tables, relations (ERD), rules inside the database, migrations |
| `docs/deployment.md` | Put the app online with HTTPS (Neon, Render, Vercel) |
| `docs/demo-script.md` | A 10 minute demo for the viva |
| `docs/security-limitations.md` | Security design and known limits |
| `docs/report-updates.md` | What changed compared with the project report |
