# Deployment and skeleton smoke test

Status: **planned, not run.** Creating the Atlas cluster, the Render service and the Vercel
project, and running this checklist, all need the developer's approval (CLAUDE.md).

## Targets

| Part     | Host                                                           | Root directory  | Build                  | Start          |
| -------- | -------------------------------------------------------------- | --------------- | ---------------------- | -------------- |
| API      | Render web service                                             | repository root | `npm ci`               | `npm start`    |
| Client   | Vercel                                                         | `client`        | `npm run build` (Vite) | static `dist/` |
| Database | MongoDB Atlas (replica set; the free M0 tier is a replica set) |                 |                        |                |

Node version: from `.nvmrc` (24). On Render, set `NODE_VERSION=24` if `.nvmrc` is not picked up.

## Environment

**Render (API):** `NODE_ENV=production`, `MONGODB_URI` (Atlas SRV string with a database name),
`JWT_SECRET` (`openssl rand -base64 48`), `CORS_ORIGINS=https://<vercel-domain>`,
`TRUST_PROXY=<hop count, confirmed in step 4>`, `REGISTRATION_ENABLED=false`, `LOG_LEVEL=info`.
Health check path: `/api/v1/health` (liveness). Use `/api/v1/ready` (readiness) for uptime
monitoring and alerts. See "Which probe" below.

**Vercel (client):** `VITE_API_URL=https://<render-service>.onrender.com` (no trailing slash).
`client/vercel.json` serves the CSP and the SPA fallback. Its `connect-src` names
`https://vendorflow-api.onrender.com`: if the Render service gets another name, change that host to
the real one in the same commit as `VITE_API_URL`, or every API call is blocked by the browser.

**Atlas:** a database user with access to the VendorFlow database only. Network access: Render's
outbound IPs if the plan provides them, otherwise `0.0.0.0/0` (record this as a known limitation).

## Which probe

| Endpoint             | Meaning                                    | Returns                                                               | Use for                                          |
| -------------------- | ------------------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------ |
| `GET /api/v1/health` | Liveness: the process is up and answering  | Always 200; `db: down`, `status: degraded` when the DB is unreachable | Render's health check path                       |
| `GET /api/v1/ready`  | Readiness: the API can serve real requests | 200 when a DB ping succeeds, otherwise 503                            | Uptime monitoring and alerts, post-deploy checks |

Why Render uses liveness: Render restarts an instance whose health check keeps failing. During an
Atlas outage a restart cannot help. It would make things worse: the restarted process cannot
connect at startup, exits, and crash-loops, and while that lasts not even `/health` answers.
Liveness fails only when the process itself is stuck, which is the case a restart fixes. A
deploy with a bad `MONGODB_URI` is still blocked, because `server.js` exits before listening if it
cannot connect or the DB is not a replica set. `/ready` is what tells a person or a monitor that
users are affected right now.

## Smoke-test checklist (skeleton, Phase 1)

1. **API and DB:** `curl https://<render>/api/v1/health` returns 200 with
   `{"status":"ok","db":"up","registrationEnabled":false}`, and `curl -i https://<render>/api/v1/ready`
   returns 200 with `{"status":"ready"}`. That shows the Atlas connection, the replica-set startup
   check and a live DB ping all passed.
2. **Startup guard:** the Render log shows `server listening` and no `CONFIG_ERROR`.
3. **Client build:** the Vercel deployment succeeds; opening the site shows
   "API: ok (database up)".
4. **CORS:** the request from step 3 succeeds in the browser (no CORS error in the console).
   `curl -H "Origin: https://evil.example" -I https://<render>/api/v1/health` has no
   `access-control-allow-origin` header.
5. **`TRUST_PROXY`:** temporarily log `req.ip` on one request (or use a one-off debug route that
   is removed afterwards) and compare it with the caller's public IP. With the right hop count
   they match. With `false` you see Render's proxy address. Record the confirmed value here.
6. **Cold start:** after 15+ minutes idle, time the first `/health` request. The free Render
   tier sleeps, so this is the cold-start delay to document in the README.

## Results

| Date          | Step | Result |
| ------------- | ---- | ------ |
| _not yet run_ |      |        |
