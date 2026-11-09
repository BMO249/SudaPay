# Demo script (about 10 minutes)

A plan for showing SudaPay in the viva. Each part says what to do and what
to say.

## Before you start

- Backend and frontend are running (or the deployed address is awake: open
  `/health` two minutes before).
- Open three browser windows (or one normal window and two private windows):
  1. **Customer**: the app, logged out.
  2. **Second user**: the app, logged in as Fatima (`0922222222`).
  3. **SMS Simulator**: `/sms?phone=0933333333`.
- All demo accounts: password `Demo1234`, PIN `246810`.

## 1. Registration (2 minutes)

1. Open the app. Show the splash screen and the Welcome screen.
2. Switch the language between Arabic and English. The whole layout changes direction.
3. Choose Arabic. Show the privacy page and the **Simulation** notice.
4. Type a new phone number (for example `0912340000`). Tap **Send code**.
5. In the SMS Simulator window, type the same number. The code appears there.
   Say: "In a real launch an SMS gateway sends this. The code is stored only as a hash and works once for 5 minutes."
6. Type a wrong code first: the app says how many tries are left. Then the right code.
7. Fill in the personal details. Show one error (age under 18).
8. Choose National ID. Take the two ID photos and the selfie. Show the verification steps.
   Say: "The identity check is simulated. The photos stay on the device."
9. Create the PIN. Try `123456` first: it is refused as too easy.
10. The wallet is ready with a welcome balance.

## 2. Send money (2 minutes)

1. Log in as Ahmed: `0911111111`.
2. Show the dashboard: balance, hide and show, services, latest transactions.
3. Tap **Send by phone**, type `0922222222`. The app shows "Fatima Osman" before any money moves.
4. Type `250` and a note. Review.
5. Type a wrong PIN once (tries left), then `246810`.
6. Show the receipt. Download it as an image.
7. In Fatima's window, the bell shows a new notification within a few seconds.
   Say: "One database transaction moves the money, saves the record and makes both notifications."

## 3. QR payment (1 minute)

1. In Fatima's window open **My QR**. The code is fixed, so it can be printed or shared.
2. Tap **Request a specific amount**, type `75`.
3. In Ahmed's window open **Scan**. Scan Fatima's screen with the camera
   (or use **Type the code** on a computer).
4. Ahmed sees "Fatima Osman" and 75.00 SDG. Enter the PIN. Done.
5. Scan the same code again: it says the code has expired (single use).

## 4. Cash Reload and bills (2 minutes)

1. Log in as the agent `0977777777` in a private window. Issue a voucher of `1000`.
   Say: "The agent takes cash first. The voucher is covered by the agent's balance."
2. In Ahmed's window: **Add money**, type the 16-digit code. The money arrives.
3. Type the same code again: "This voucher has already been used."
4. **Pay bills**, Electricity, meter `04123456789`, amount `300`. Show the token on the receipt.

## 5. SMS Transfer (1 minute)

1. In the SMS Simulator (number `0933333333`, Sara) send `BAL 246810`.
2. Send `SEND 100 0911111111 246810`.
3. Show the reply, and that the PIN is shown as `******` in the saved message.
   Say: "The same transfer function as the app. The limitation is that the PIN travels inside the SMS."

## 6. Owner dashboard (1 minute)

1. Log in as `0900000000`.
2. Show the numbers: customers, money in the system, today's transactions by type.
3. Search `0944444444` (Mohammed) and tap **Freeze**. Show that Mohammed cannot pay now.
   Unfreeze.

## 7. Safety and quality (1 minute)

- Stop touching the app: after 9 minutes a warning appears, after 10 minutes the user is logged out.
- Show the backend tests: `pytest` gives 172 passed. Point out the test with 10 payments at the same moment.
- Show `/docs`: the API with 44 endpoints.
- Show the app installed on a phone home screen and opening with no internet.

## Questions you may get

| Question | Short answer |
|---|---|
| Why can the balance not go negative? | The code checks it after locking the wallet, and the database also has `CHECK (balance >= 0)`. |
| What if two payments happen at the same time? | Both wallets are locked with `SELECT ... FOR UPDATE` in a fixed order. The test with 10 parallel payments proves it. |
| What if the user taps Pay twice? | The app sends the same `client_ref`. The database allows it once, so the second request returns the first payment. |
| Where is the PIN stored? | Only as a bcrypt hash. After 5 wrong tries it locks for 15 minutes. |
| Is this real money? | No. Demo money. A real launch needs approval from the Central Bank of Sudan. |
