# Deployment, Backup & Rollback Guide (`docs/DEPLOYMENT.md`)

## 1. Production Prerequisites
- **Node.js** `>= 22`
- **MongoDB Replica Set** (MongoDB 7+, e.g., MongoDB Atlas M10+ or self-hosted 3-node replica set — required for multi-document booking transactions)
- **Cloudinary** account (for signed ticket photo uploads)
- **Google Cloud OAuth Client ID** (for invited Google sign-in)
- **Reverse Proxy / TLS** (Nginx, Caddy, Cloudflare, or managed PaaS terminating HTTPS; `app.set('trust proxy', 1)` is enabled in `apps/api`)

---

## 2. Environment Configuration
Set all variables from `.env.example` in your production secret manager:
- `NODE_ENV=production`
- `CLIENT_URL=https://app.example.com`
- `MONGODB_URI=mongodb+srv://...` (with replica set)
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (distinct, `>= 32` random characters)
- `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `ERROR_WEBHOOK_URL` (optional Slack/PagerDuty/Sentry relay webhook for unhandled 500s)

---

## 3. Build & Deploy Steps
1. **Install & build:**
   ```bash
   pnpm install --frozen-lockfile
   pnpm build
   ```
2. **Verify health & tests before rollout:**
   ```bash
   pnpm lint
   pnpm typecheck
   pnpm test
   ```
3. **Bootstrap initial Manager (first deploy only):**
   ```bash
   pnpm seed
   ```
4. **Start API & serve Web static bundle (`apps/web/dist`):**
   - API: `node apps/api/dist/server.js` (health probe: `GET /api/v1/health` -> `200 { data: { status: "ok", db: "connected" } }`)
   - Web: serve `apps/web/dist` via CDN/Nginx with SPA fallback to `index.html`.

---

## 4. Backup & Restore Drill (MongoDB)

### Automated Daily Backup
```bash
mongodump --uri="$MONGODB_URI" --archive="/backups/property_ops_$(date +%F).gz" --gzip
```

### Restore Drill (Verify on Staging / Scratch DB)
```bash
mongorestore \
  --uri="$STAGING_MONGODB_URI" \
  --archive="/backups/property_ops_YYYY-MM-DD.gz" \
  --gzip \
  --drop
```
After restoring:
1. Run `GET /api/v1/health` and confirm `db: "connected"`.
2. Verify indexes exist (`db.bookingslots.getIndexes()`, `db.maintenancerequests.getIndexes()`).
3. Sign in as a seeded manager and verify `GET /api/v1/dashboard/manager` matches pre-backup counts.

---

## 5. Rollback Procedure
1. **Application rollback:** Re-deploy the previous immutable build tag / container image (no destructive schema migrations were introduced in v1).
2. **Database rollback (if data corruption occurred):** Restore the most recent verified `mongodump` archive with `mongorestore --drop`.
3. **Verify:** Check `GET /api/v1/health`, `X-Request-Id` logs, and smoke-test login, ticket creation, and amenity availability.
