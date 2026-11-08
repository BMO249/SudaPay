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
2. Create a project. Name: `sudapay`. Region: Europe (Frankfurt), the closest to Sudan.
3. On the dashboard, open **Connect** and copy the **connection string**.
   It looks like `postgresql://user:password@ep-xxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`.
4. Keep this string secret. It is the key to your database.

You do not need to create the tables. The backend does it on its first start.

## Step 2: Backend on Render

1. Go to render.com and sign up with GitHub.
2. Click **New**, then **Blueprint**, and choose the SudaPay repository.
3. Render reads `render.yaml` and asks for two values:
   - `DATABASE_URL`: paste the Neon connection string from step 1.
   - `CORS_ORIGINS`: write `https://sudapay.vercel.app` for now. You fix it in step 4.
4. Click **Apply**. The first build takes 3 to 5 minutes.
5. Open `https://sudapay-api.onrender.com/health` (use the address Render shows
   if the name was taken). You should see:
   `{"status":"ok","database":"connected"}`
6. Open `https://sudapay-api.onrender.com/docs` to see the API.

On the first start the log shows `Created all tables` and the demo accounts.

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
2. Log in with the demo account: `0911111111`, password `Demo1234`, PIN `246810`.
3. Open **Scan**. The browser asks for the camera. Allow it.
4. Open **My QR** on a second phone (or a computer) and scan it.
5. Install the app: Android Chrome shows **Install**. On iPhone: Share, then
   **Add to Home Screen**.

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
| Render | start command | `setup_db.py --seed` | `setup_db.py` (no demo accounts) |
| Render | `MERCHANT_FEE_PERCENT` | `0` | for example `1.0` |
| Vercel | `VITE_DEMO_MODE` | not set | `false` (hides the demo login button) |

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
