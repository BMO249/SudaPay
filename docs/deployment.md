# Deploying SudaPay on HTTPS

This guide puts SudaPay on the internet with HTTPS, for free.
HTTPS is needed because phone browsers only allow the camera (QR scan)
on secure addresses.

## The plan

| Part | Service | Free plan |
|---|---|---|
| Database (PostgreSQL) | Neon | 0.5 GB, does not expire |
| Backend (FastAPI) | Render, Web Service | sleeps after 15 minutes without visits |
| Frontend (React) | Vercel | enough for a project like this |

How it works:

```
Phone browser  --HTTPS-->  Vercel (React app)
                              |  /api/...  is forwarded to
                              v
                           Render (FastAPI)  --SSL-->  Neon (PostgreSQL)
```

Vercel forwards every `/api/...` request to Render. For the browser, the app
and the API are on the same address, so there are no CORS problems.

The files that make this work are already in the repository:

- `render.yaml` (Render settings)
- `frontend/vercel.json` (Vercel settings and the `/api` forwarding)
- `backend/scripts/setup_db.py` (creates the tables on the first start)

## Before you start

- The code is on GitHub (a private repository is fine).
- You log in to Neon, Render and Vercel with the same GitHub account.
- Time needed: about 30 minutes.

## Step 1: Database on Neon

1. Go to neon.tech and sign up with GitHub.
2. Create a project. Name: `sudapay`. Region: **AWS Asia Pacific (Singapore)**, the same region as the Render server.
3. On the dashboard, open **Connect** and copy the **connection string**.
   It looks like `postgresql://user:password@ep-xxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`.
4. Keep this string secret. It is the key to your database.

You do not need to create the tables. The backend does it on its first start.

## Step 2: Backend on Render

1. Go to render.com and sign up with GitHub.
2. Click **New**, then **Blueprint**, and choose the SudaPay repository.
3. Render reads `render.yaml` and asks for three values:
   - `DATABASE_URL`: paste the Neon connection string from step 1.
   - `CORS_ORIGINS`: write `https://sudapay.vercel.app` for now. You fix it in step 4.
   - `OWNER_PHONE`: your phone number with the country code, for example `+60123456789`.
     When you register with this number, your account becomes the owner.
4. Click **Apply**. The first build takes 3 to 5 minutes.
5. Open `https://sudapay-api.onrender.com/health` (use the address Render shows
   if the name was taken). You should see:
   `{"status":"ok","database":"connected"}`
6. Open `https://sudapay-api.onrender.com/docs` to see the API.

On the first start the log shows `Created all tables`. There are no demo accounts.

## Step 3: Frontend on Vercel

1. If Render gave a different address in step 2, open `frontend/vercel.json`,
   replace `https://sudapay-api.onrender.com` (two places) with your address,
   then commit and push.
2. Go to vercel.com and sign up with GitHub.
3. Click **Add New**, then **Project**, and import the SudaPay repository.
4. Set **Root Directory** to `frontend`. Vercel finds Vite by itself.
5. Click **Deploy**. After about one minute you get an address like
   `https://sudapay.vercel.app`.

## Step 4: Connect the two

1. In Render, open the `sudapay-api` service, then **Environment**.
2. Set `CORS_ORIGINS` to your real Vercel address, for example
   `https://sudapay.vercel.app`. Save. Render restarts the service.

## Step 5: Test on a phone

1. Open the Vercel address on your phone.
2. Register with the number you put in `OWNER_PHONE`. The code is in "SudaPay messages"
   (the link is on the code screen). Your account is the owner: Home shows the owner dashboard.
3. Register a second account (a second phone or a friend) to test transfers.
   From the owner dashboard you can make it an agent (Cash Reload) or a merchant.
4. Open **Scan**. The browser asks for the camera. Allow it, and scan **My QR** of the other account.
5. Install the app: Android Chrome shows **Install**. On iPhone: Share, then
   **Add to Home Screen**.

## Maintenance mode and support email

In Render, open `sudapay-api`, then **Environment**, then add:

| Key | Value | What it does |
|---|---|---|
| `MAINTENANCE_MODE` | `true` | Customers see "SudaPay is under maintenance". The owner can still log in. Set `false` (or delete it) to open again. |
| `SUPPORT_EMAIL` | your support email | Shown in Settings as "Help and support". |

| `BREVO_API_KEY` | the API key from Brevo | Sends the "reset your password" email. |
| `EMAIL_FROM` | the sender address verified in Brevo | The email comes from this address. |

Render restarts the service after you save (about one minute).

## Before the demo or the viva

The free Render service sleeps after 15 minutes without visits. The first
request after that takes about 50 seconds. Open
`https://sudapay-api.onrender.com/health` two minutes before you start.

## Updating the app

Push to the `main` branch. Render and Vercel both deploy the new version by
themselves. Installed apps show "A new version of SudaPay is ready".

## Settings for a real launch later

| Where | Variable | Demo value | Real launch |
|---|---|---|---|
| Render | `SMS_SIMULATOR_ENABLED` | `true` | `false` (a real SMS gateway calls `/api/v1/sms/inbound`) |
| Render | start command | `setup_db.py` (no demo accounts; add `--seed` for demo data) | same |
| Render | `MERCHANT_FEE_PERCENT` | `0` | for example `1.0` |


A real launch also needs a paid plan without sleep, daily database backups,
a real SMS gateway, a real identity check service, and approval from the
Central Bank of Sudan. See `security-limitations.md`.

## Problems and fixes

| What you see | Fix |
|---|---|
| `/health` says the database has an error | Check `DATABASE_URL` in Render. It must end with `?sslmode=require`. |
| The app shows "No connection to SudaPay" | Render is waking up. Wait one minute and try again. |
| Login works on Render `/docs` but not in the app | The address in `frontend/vercel.json` is wrong. |
| The camera does not open | Use the `https://` address, not `http://`. Check the browser camera permission. |
| Build fails on Render with a Python error | In Render, set `PYTHON_VERSION` to a version Render lists (3.12 or 3.13). |
