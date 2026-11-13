# Security design and known limitations

## What protects the users

| Area | What SudaPay does |
|---|---|
| Passwords and PINs | Stored only as bcrypt hashes (cost 12). The real value is never saved or logged. |
| SMS codes (OTP) | 6 random digits, bcrypt hash, valid 5 minutes, used once, 30 seconds between requests, at most 5 per number in 15 minutes, burned after 5 wrong tries. Email codes are also saved in SudaPay messages at once; the email is sent in the background (3 tries, every result logged without the address). |
| Wrong tries | Login and PIN lock for 15 minutes after 5 wrong tries. The counters are in the database, so a server restart does not reset them. |
| Sessions | JWT (PyJWT, HS256) signed with a secret key of at least 32 characters (the server does not start with a weak key). Tokens must have an expiry and the right purpose. Valid 15 minutes, renewed only while the user is active. The app logs out after 10 minutes without activity, also after a page reload. Tokens are kept in `sessionStorage` (gone when the tab closes). |
| Login timing | A wrong phone number takes the same time as a wrong password, so attackers cannot test numbers by timing. |
| Money | One database transaction per payment, rows locked in a fixed order, balance checked after locking, database `CHECK` rules, daily limit, frozen wallets, retry protection with `client_ref`. |
| QR codes | Contain only a random code, no name or amount. The server looks it up. My QR is fixed so it can be printed; codes with an amount work once and end after 15 minutes. A fixed QR only lets someone pay you, never take money. |
| Vouchers | 16 random digits, used once, row locked while redeeming, covered by the agent balance. |
| Input | Every request is checked by pydantic on the server. The browser checks are only for quick feedback. |
| Contacts and search | The Contact Picker opens only when the user taps "Import from contacts" (Chrome on Android) and only the picked contacts are sent. The server returns and stores only numbers of active SudaPay users; other numbers are never saved. Search never lists all users: names are searched only in the user's own contacts, favourites and recent people, a stranger is found only by the full number, at most 10 results. `/contacts/match` is limited to 10 calls per hour per user and per IP. Contacts and favourites are removed when an account is deleted. |
| Too many requests | Limits per IP address on login (20 per minute), codes (20 per 15 minutes, higher than per number because people on one Wi-Fi share an address), registration, SMS endpoints and recipient lookup (also 60 per minute per user). More than 10 wrong voucher codes in 15 minutes stops voucher entry for that user. Answer: `429 RATE_LIMITED` with the wait time. |
| Forgot PIN | Needs the password AND a 6-digit code (email + SudaPay messages), valid 10 minutes, 5 tries, one code per minute. The code is stored only as a bcrypt hash. A locked PIN opens again. The owner gets a security notice. |
| Email codes | Registration confirms the email with a 6-digit code; forgot password sends a code to the account email (the PIN is also needed). Codes are bound to the email, stored as bcrypt hashes, valid 10 minutes, work once, 5 wrong tries, one per minute. The forgot answer is the same for every email, so nobody can test which emails have an account. |
| Remembered phone | After a password login the phone keeps a device token (90 days). Opening the app then needs this token AND the PIN (5 wrong PINs = locked 15 minutes). The token stops working after a password change, "Log out", or account deletion. |
| Delete my account | Name, phone, email, password and PIN are removed; money records stay without personal data (financial law). The balance must be 0 first. |
| Errors | One format with a code. No stack traces or database messages are sent to the browser. |
| Headers | `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `no-store` for API answers, HSTS and `Permissions-Policy` on the deployed site. |
| Content-Security-Policy | The browser runs only scripts from the SudaPay site. Even if a bug let someone insert HTML, a foreign script would not run and could not send data to another server. Set in `vercel.json` and in the local preview server. |
| Private data in the browser | The password is never saved in the browser. The login token and the registration steps are in `sessionStorage` (gone when the tab closes). ID photos and the selfie never leave the phone. The service worker never saves API answers. |
| Libraries | `pip-audit` and `npm audit` show no known problems. `python-jose` was replaced by `PyJWT` because it had a known problem with no fix. |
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

4. **Codes are shown in "SudaPay messages", not sent by a real SMS.** A logged-in user sees
   only the messages of their own number. Without logging in, a number that has an account
   shows only the verification codes of the last 10 minutes (balances and payments stay
   private). So someone who knows a phone number could read a fresh code. That is why a
   forgotten password needs the code AND the PIN. A real launch connects an SMS gateway and
   sets `SMS_SIMULATOR_ENABLED=false`, so codes only reach the real phone.

5. **Phone numbers can be checked.** Registration says "this number already has an
   account", and sending money shows the name of the receiver. Real wallets do the same
   for usability, but it lets someone learn who uses SudaPay. The rate limits make
   collecting many names slow, but they do not stop it fully.

6. **Rate limits are kept in the server memory.** They work for one server (the free plan
   runs one). A restart clears them, and with several servers each one counts alone.
   An attacker with many IP addresses can also spread the tries. A real launch would add
   an API gateway or a shared store (for example Redis) and a firewall in front of the API.

7. **Tokens cannot be cancelled early.** A login token stays valid until it ends (15 minutes),
   even after logout, because the server does not keep a list of tokens. The app deletes it
   on logout. A real launch could keep a token version in the users table.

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
