# End-to-end tests

These tests open the real app in a headless browser (Microsoft Edge) and use
it like a person: they type, click, read the screen and take screenshots.
They use only Node.js. No test library is installed.

## What they check

| File | What it does |
|---|---|
| `register.mjs` | Full registration in Arabic: phone, OTP read from the SMS Simulator, wrong code, personal info with errors, ID photos, selfie, PIN (weak, mismatch, good), wallet ready. Then login in English with a wrong password. |
| `otp.mjs` | The 6 code boxes: typing, typing over a digit, Backspace, arrows, left-to-right in Arabic, paste with other text into box 4 fills the code in order and submits. |
| `back.mjs` | Registration "Back" goes exactly one step back, codes are taken from the SudaPay messages sheet without leaving the step, finished steps show "confirmed", the details keep the password, a page reload asks only for the password again. |
| `app.mjs` | Demo customer: dashboard, hide balance, send money (wrong PIN first), receipt, history, My QR, pay a QR, notifications, English + dark mode, logout after 10 minutes without activity. |
| `contacts.mjs` | Transfer screen: new user, search by name and number (no listing of strangers), star a favourite, import from contacts (Contact Picker simulated), search by the saved name, send money, remove a contact, English, no sideways scroll at 375 px. |
| `services.mjs` | Cash Reload, electricity bill with token, airtime, pay a request, new request, split bill, agent issues a voucher, admin freezes and unfreezes a wallet. |
| `pwa.mjs` | Production build: installable, service worker active, app opens offline, SMS transfer. |

## How to run

1. Start the backend: `cd backend` then `.venv\Scripts\python.exe -m uvicorn app.main:app`
   (for the whole set, set `RATE_LIMIT_ENABLED=false` first: all tests come from one IP address
   and would hit the limit of 20 codes per 15 minutes)
2. Use a database with the demo data: `.venv\Scripts\python.exe seed.py`.
   Do not run these tests on a database with real accounts: they create test users.
3. Start the frontend: `cd frontend` then `npm run dev`
4. In another terminal: `cd frontend` then `npm run e2e`

For the PWA test: `npm run build`, then `npm run preview`, then `npm run e2e -- pwa`.

Screenshots are saved in `e2e/screenshots/` (not committed).
Use `BASE=http://localhost:5173` to test another address and
`BROWSER=path\to\chrome.exe` to use Chrome instead of Edge.

Note: the tests create real records in the development database
(new users, transfers). Run `seed.py` again if a demo voucher was used up.
