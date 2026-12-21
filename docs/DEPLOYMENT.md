# Deployment, Backup & Rollback Guide (`docs/DEPLOYMENT.md`)

## 0. Local Development on Windows (MongoDB as a Service)
The API requires a **single-node replica set** named `rs0` (multi-document booking transactions require it). On Windows you can use MongoDB Community Server installed as a Windows service instead of Docker.

1. **Locate and start the service** from an elevated PowerShell:
   ```powershell
   Get-Service -Name MongoDB
   Start-Service -Name MongoDB
   Get-CimInstance Win32_Service -Filter "Name='MongoDB'" |
     Select-Object Name, State, StartName, PathName
   Test-NetConnection 127.0.0.1 -Port 27017
   ```
   If `Get-Service` finds no `MongoDB` service, install MongoDB Community Server or use the Docker option below. The service command line shows the `mongod.cfg` path. Open that file as an administrator and ensure it contains:
   ```yaml
   replication:
     replSetName: rs0
   ```
   Save it, then restart and verify the service:
   ```powershell
   Restart-Service -Name MongoDB
   Get-Service -Name MongoDB
   Test-NetConnection 127.0.0.1 -Port 27017
   ```
   The default service often binds IPv4 `127.0.0.1` only. A `localhost` URI can also attempt IPv6 `::1`, so the example uses `127.0.0.1` explicitly.

2. **Initialize and verify `rs0`** once for this data directory. Do not initialize again if the set is already configured:
   ```powershell
   mongosh "mongodb://127.0.0.1:27017/admin" --quiet --eval "rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: '127.0.0.1:27017' }] })"
   mongosh "mongodb://127.0.0.1:27017/admin" --quiet --eval "const s = rs.status(); printjson({ set: s.set, state: s.members[0].stateStr, ok: s.ok })"
   ```
   Wait until `state` is `PRIMARY` and `ok` is `1`. If `rs.initiate()` reports that a configuration already exists, run only the status command.

   To run a manual instance instead of the Windows service, stop the service if present and run this in a separate terminal:
   ```powershell
   Stop-Service -Name MongoDB -ErrorAction SilentlyContinue
   $dataPath = Join-Path $env:LOCALAPPDATA 'PropertyOps\mongo-data'
   New-Item -ItemType Directory -Force -Path $dataPath | Out-Null
   mongod --replSet rs0 --dbpath $dataPath --bind_ip 127.0.0.1 --port 27017
   ```

3. **Configure the app** in the repo-root `.env` (copy `.env.example` only if `.env` does not already exist):
   ```dotenv
   MONGODB_URI=mongodb://127.0.0.1:27017/property_ops?replicaSet=rs0
   PORT=4000
   API_PROXY_TARGET=
   VITE_API_URL=
   SEED_MANAGER_EMAIL=manager@example.com
   SEED_MANAGER_PASSWORD=<set-a-unique-local-password>
   ```
   `apps/api` always connects to the `property_ops` database, even if a MongoDB URI omits its database path. Set a unique `SEED_MANAGER_PASSWORD` before creating the first manager; the seed command does not overwrite existing accounts.
   In development, leave `VITE_API_URL` empty so browser requests use the Vite proxy. If the web app must call an API on another origin, set `VITE_API_URL` to the full API base URL, including `/api/v1`.
   The proxy defaults to `http://127.0.0.1:<PORT>`. Set `API_PROXY_TARGET` only to override the API host or address explicitly.
   Start API and web in separate PowerShell terminals from the repository root:
   ```powershell
   pnpm --filter @property-ops/api dev
   ```
   Wait for the `API server listening` log and a successful health check before starting Vite. The root `pnpm dev` command starts workspace apps in parallel, so the first browser request can arrive before API startup finishes.
   ```powershell
   pnpm --filter @property-ops/web dev
   ```
   Seed the initial manager once, before testing login:
   ```powershell
   pnpm seed
   ```

Check API readiness and the unauthenticated auth guard through Vite's same-origin proxy. The health endpoint should report `db: connected`; `/auth/me` should return `401` without a session:
```powershell
Get-NetTCPConnection -State Listen -LocalPort 27017,4000,5173 |
  Format-Table LocalAddress, LocalPort, OwningProcess
Invoke-RestMethod http://127.0.0.1:4000/api/v1/health
try {
  Invoke-WebRequest http://localhost:5173/api/v1/auth/me
  throw 'Expected unauthenticated /auth/me to return 401.'
} catch {
  if ([int]$_.Exception.Response.StatusCode -ne 401) { throw }
  Write-Host 'Unauthenticated /auth/me correctly returned 401.'
}
```
To test login and the authenticated `/auth/me`, use the manager credentials configured in `.env`:
```powershell
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$body = @{ email = '<manager-email>'; password = '<manager-password>' } | ConvertTo-Json
Invoke-RestMethod -Uri http://localhost:5173/api/v1/auth/login -Method Post `
  -ContentType 'application/json' -Body $body -WebSession $session
Invoke-RestMethod -Uri http://localhost:5173/api/v1/auth/me -WebSession $session
```
The login response should contain the user, and `/auth/me` should return the same authenticated user. Run the role/ownership integration tests (which exercise allowed and denied access for tenants, staff, and managers) with:
```powershell
pnpm --filter @property-ops/api test -- tests/routes.auth.test.ts tests/properties.test.ts tests/tickets.test.ts
```

If MongoDB is stopped or `rs0` is unavailable, the API reports startup guidance and does not open port 4000; Vite returns `503 SERVICE_UNAVAILABLE` in the standard API error shape rather than an opaque proxy error.

Run the repository checks from the root in PowerShell:
```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

**Shared package note:** `packages/shared` has no watch/dev script; `pnpm dev` only runs `apps/web` and `apps/api`. The API `tsx watch` and Vite file watcher exclude `packages/shared/dist/*` to prevent race-prone restarts and HMR against partially emitted files. After changing shared package source, run `pnpm --filter @property-ops/shared build`, then restart the API and web dev servers to load the completed output.

---

## 1. Production Prerequisites
- **Node.js** `>= 22`
- **MongoDB Replica Set** (MongoDB 7+, e.g., MongoDB Atlas M10+ or self-hosted 3-node replica set — required for multi-document booking transactions)
- **Cloudinary** account (for signed ticket photo uploads)
- **Google Cloud OAuth Client ID** (for invited Google sign-in; see §1a below)
- **Reverse Proxy / TLS** (Nginx, Caddy, Cloudflare, or managed PaaS terminating HTTPS; `app.set('trust proxy', 1)` is enabled in `apps/api`)

### 1a. Google OAuth Setup (Google Sign-In for Web — ID token flow)

This app uses the **Google Sign-In for Web (GSI)** SDK, which issues a signed ID token directly in the browser. The API verifies the token server-side using `google-auth-library`. No `GOOGLE_CLIENT_SECRET` is needed and no OAuth redirect URI is configured.

#### Google Cloud Console steps

1. Go to [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. **Create Project** (or select an existing one).
3. Configure the **OAuth consent screen** (External → App name, support email, developer contact).
4. Click **Create Credentials → OAuth 2.0 Client ID → Web application**.
5. Under **Authorised JavaScript origins**, add:
   - `http://localhost:5173` (Vite dev server)
   - `https://app.example.com` (your production domain)
6. Leave **Authorised redirect URIs** empty — the GSI ID-token flow does not use redirect URIs.
7. Copy the **Client ID** (the long string ending in `.apps.googleusercontent.com`).
8. Set it in **both** vars in `.env`:
   ```dotenv
   GOOGLE_CLIENT_ID=<your-client-id>.apps.googleusercontent.com
   VITE_GOOGLE_CLIENT_ID=<your-client-id>.apps.googleusercontent.com
   ```
   Both values must match. `GOOGLE_CLIENT_ID` is used by the API to verify the `aud` claim; `VITE_GOOGLE_CLIENT_ID` is embedded in the frontend bundle to initialise the GSI SDK.

#### How the flow works

1. Browser loads the GSI script (`accounts.google.com/gsi/client`).
2. The GSI SDK renders a **Continue with Google** button inside `LoginPage`.
3. User clicks → Google shows the account chooser in a pop-up.
4. On consent, Google returns a signed **ID token** (JWT) to the in-page callback.
5. The frontend posts `{ idToken }` to `POST /api/v1/auth/login/google` *(same-origin via Vite proxy in dev)*.
6. The API calls `google-auth-library` `verifyIdToken`, checking `aud`, `iss` (`accounts.google.com` / `https://accounts.google.com`), expiry, and `email_verified`.
7. If verification passes, the API looks up the user by `googleId` (stable), then by email (for first-time linking of an existing password account), then checks for a valid invite for new users.
8. The same `httpOnly` JWT access/refresh cookie pair issued for password logins is set, and the response body carries `{ data: { user: UserDto } }` — identical to the password login contract.

#### Security properties

| Property | Implementation |
|---|---|
| Token audience (`aud`) | Enforced by `google-auth-library` against `GOOGLE_CLIENT_ID` |
| Token issuer (`iss`) | Enforced by `google-auth-library` (`accounts.google.com`) |
| `email_verified` | Explicitly checked; unverified emails throw 403 |
| Invite-only provisioning | New Google accounts require a manager-issued invite |
| No privilege escalation | Role comes from the invite document, never from client input |
| Deactivated accounts | Returns 403 regardless of Google verification success |
| Concurrent provisioning | Mongo unique index + 11000 error handler returns 409 |
| No `GOOGLE_CLIENT_SECRET` needed | ID token verification is public-key based |
| CSRF | The existing CSRF middleware skips unauthenticated requests; the GSI callback does not carry an existing session, so CSRF enforcement is correctly bypassed on first sign-in |

#### Disabling Google sign-in

Leave `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` empty. The API's `/auth/google` route will return 503 (`Google OAuth is not configured on this server`) and the frontend will not render the button.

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

### Vercel Frontend

The root `vercel.json` config builds only `@property-ops/web` and its workspace dependency, `@property-ops/shared`, then publishes `apps/web/dist`. Its filtered install also includes the workspace root for build tooling while excluding `apps/api` and its test-only `mongodb-memory-server` dependency.

Set the Vercel project's **Root Directory** to the repository root (`.` or leave it blank). Do not set it to `apps/web`: the config's build and output paths are relative to the repository root. Deploy the API separately and set the frontend's `VITE_API_URL` to that API's `/api/v1` base URL when it is on another origin.

### Render Backend

For a Render Node service with `NODE_ENV=production`, use this backend-only build command so Render builds `@property-ops/api` and its `@property-ops/shared` dependency, but does not typecheck/build `apps/web`. `pnpm build` remains the full-workspace build for local development and CI. The install flag keeps TypeScript and type declarations available during compilation:

```bash
MONGOMS_DISABLE_POSTINSTALL=1 pnpm install --frozen-lockfile --prod=false && pnpm build:api
```

`MONGOMS_DISABLE_POSTINSTALL=1` skips the `mongodb-memory-server` postinstall download; it does not change application runtime behavior or local/CI test execution.

Set the start command to:

```bash
pnpm --filter @property-ops/api start
```

The API `start` script runs `node dist/server.js`; it does not require `tsx` or Vitest at runtime. The shared package production build uses `tsconfig.build.json`, which excludes test files that import Vitest, while its `typecheck` and `test` scripts still use the normal `tsconfig.json`.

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
