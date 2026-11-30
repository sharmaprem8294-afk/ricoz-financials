# Deploy the demo for free

Use **one Render Free web service** for the frontend + backend, and **MongoDB Atlas Free** for the database. No paid server or custom domain is needed.

## 1. Create the database

1. Sign up at [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a **Free cluster** (formerly M0), not a paid cluster or trial.
3. Create a database user. Open **Connect → Drivers** and copy the connection string. Replace its password and use `ricoz_demo` as the database name.

## 2. Create the Render service

Sign in at [Render](https://render.com) with GitHub. Choose **New → Web Service** and connect:

`sharmaprem8294-afk/ricoz-financials`

Set:

- **Branch:** `main`
- **Language / runtime:** `Node` (not Docker)
- **Instance type:** `Free`
- **Root directory:** leave blank
- **Build command:**

  ```sh
  npm ci --include=dev && npm run build
  ```

- **Start command:**

  ```sh
  ./node_modules/.bin/concurrently --kill-others "PORT=4000 node apps/api/src/server.js" "node node_modules/next/dist/bin/next start apps/web --hostname 0.0.0.0"
  ```

This runs both apps in one service. Leave Render's `PORT` setting unchanged.

## 3. Add environment variables

Add these in Render **before building**:

```dotenv
NODE_ENV=production
DEMO_MODE=true
MONGODB_URI=YOUR_ATLAS_CONNECTION_STRING
API_INTERNAL_URL=http://127.0.0.1:4000
WEB_ORIGIN=https://YOUR-SERVICE.onrender.com
COOKIE_SECURE=true
TRUST_PROXY=true
```

Replace `WEB_ORIGIN` with your exact Render service URL, without a trailing slash. Keep the database password in Render's environment settings, not GitHub.

## 4. Allow the connection and deploy

1. In your Render service, open **Connect → Outbound** and copy its IP ranges.
2. Add those ranges in Atlas **Network Access → IP Access List**.
3. Deploy, or retry **Manual Deploy → Deploy latest commit** if the first attempt started before you added the IP ranges.
4. Open your Render URL and choose **Explore as Admin** or **Explore as User**.

Check `https://YOUR-SERVICE.onrender.com/api/health`; it should show `"status":"ok"` and `"storage":"mongodb"`.

**Free-plan limits:** Render sleeps after 15 minutes without traffic; reopening can take about a minute. Stay within [Render's free quotas](https://render.com/docs/free) and Atlas's Free limits.

**Demo only:** sign-in is public and SMS OTP is not connected. Use fictional data only.
