# Security design and known limitations

## What protects the users

| Area | What SudaPay does |
|---|---|
| Passwords and PINs | Stored only as bcrypt hashes (cost 12). The real value is never saved or logged. |
| SMS codes (OTP) | 6 random digits, bcrypt hash, valid 5 minutes, used once, 60 seconds between requests, at most 5 per hour, burned after 5 wrong tries. |
| Wrong tries | Login and PIN lock for 15 minutes after 5 wrong tries. The counters are in the database, so a server restart does not reset them. |
| Sessions | JWT signed with a secret key, valid 15 minutes, renewed only while the user is active. The app logs out after 10 minutes without activity, also after a page reload. Tokens are kept in `sessionStorage` (gone when the tab closes). |
| Login timing | A wrong phone number takes the same time as a wrong password, so attackers cannot test numbers by timing. |
| Money | One database transaction per payment, rows locked in a fixed order, balance checked after locking, database `CHECK` rules, daily limit, frozen wallets, retry protection with `client_ref`. |
| QR codes | Contain only a random code, no name or amount. The server looks it up. Personal codes expire after 60 seconds; codes with an amount work once. |
| Vouchers | 16 random digits, used once, row locked while redeeming, covered by the agent balance. |
| Input | Every request is checked by pydantic on the server. The browser checks are only for quick feedback. |
| Errors | One format with a code. No stack traces or database messages are sent to the browser. |
| Headers | `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `no-store` for API answers, HSTS on the deployed site. |
| Secrets | Only in `.env` (not in Git) or in the hosting dashboard. |
| Roles | Customer, agent, admin, system, biller. Each endpoint checks the role on the server. System and biller accounts cannot log in. |

## Known limitations

These are honest limits of a student project. Each one says what a real launch would do.

1. **Demo money.** Balances have no real value. Holding real money needs approval
   from the Central Bank of Sudan, a trust account in a bank, anti money laundering
   checks and audits.

2. **The PIN travels inside the SMS.** For SMS Transfer the user types the PIN in the
   message (`SEND 500 0912345678 246810`). SMS is not encrypted end to end, so the
   mobile operator or someone with the phone could read it. SudaPay replaces the PIN
   with `******` before saving the message and never stores it. A real launch should
   use USSD sessions (the PIN is typed in a menu and not stored in the SMS inbox).

3. **Simulated identity check (KYC).** The ID photos and the selfie are checked only
   for type and size in the browser and are not uploaded. Every new user becomes
   "verified". A real launch needs an accredited e-KYC provider and the national ID registry.

4. **SMS Simulator is open.** In the demo anyone can open the simulator for any phone
   number and read its SMS codes. This is only for showing the project. It is switched
   off with `SMS_SIMULATOR_ENABLED=false`, and a real SMS gateway then delivers the codes.

5. **Phone numbers can be checked.** Registration says "this number already has an
   account", and sending money shows the name of the receiver. Real wallets do the same
   for usability, but it lets someone learn who uses SudaPay. A real launch would add
   rate limits per device and per IP address.

6. **Limits are per account, not per IP address.** Wrong tries lock the account, but there
   is no limit on how many accounts one computer can try. A real launch would add an
   API gateway or a rate limiter in front of the API.

7. **Voucher codes have no wrong try limit.** 16 random digits give 10^16 possible codes,
   so guessing is not practical, but a real launch would still lock after many wrong codes.

8. **Token in browser storage.** The token is in `sessionStorage`. A cross-site scripting
   bug could read it. React escapes all text, and the app has no HTML from users, but a
   real launch could use an `HttpOnly` cookie instead.

9. **bcrypt instead of Argon2id.** bcrypt is safe and widely used, but Argon2id is the
   newer recommendation. bcrypt also only uses the first 72 bytes of a password, so the
   app limits passwords to 72 bytes.

10. **Free hosting.** The free Render service sleeps after 15 minutes. The free plans have
    no backups and no uptime promise. A real launch needs paid hosting, daily backups and monitoring.

11. **No audit log for the owner's actions.** Freezing a wallet is saved on the wallet but
    not who did it and when. A real launch should keep an audit table.

12. **Biometric login not built.** The prototype had a Face ID / fingerprint screen.
    It was removed because WebAuthn adds a lot of complexity for a demo.
