# Auth server

Run the backend and frontend in separate terminals. First configure this
server's `.env`, then start the backend:

```bash
npm install
npm run dev
```

## Isolated backend tests

Run the automated tests from `server-app`:

```bash
npm test
```

These tests use Node's built-in test runner and do not connect to MongoDB,
Google, or the real mail service. They verify missing/forged session rejection,
per-session rate-limit behavior, and that mail delivery uses the verified
session email rather than a client-supplied email.

Configure `MONGODB_URI`, a random `JWT_SECRET` of at least 32 characters,
`GOOGLE_CLIENT_ID`, and `FRONTEND_URL` in `.env`. `GOOGLE_CLIENT_ID` must match
the frontend's public client ID. `FRONTEND_URL` accepts a comma-separated list
of exact origins; do not include paths.
Set `MAIL_SCRIPT_URL` to the mail forwarding endpoint used by `POST /api/mail`.
`POST /api/mail` requires a valid Google sign-in session and allows at most 5
emails per session in a 30-minute window using `express-rate-limit`. The
limiter's built-in in-memory store resets when the process restarts and is not
shared between server instances; configure a shared store if deploying multiple
instances or if limits must persist across restarts. The sender email always
comes from the verified server-side Google session, not the request body.
`TRUST_PROXY_HOPS` defaults to `0`. Set it to the exact number of trusted
reverse-proxy hops in front of this server (for example, `1` for one trusted
proxy); do not enable blanket proxy trust when accepting forwarded client IPs.
The deployed Vercel origin
`https://al-siam-programmer-web-site.vercel.app` is also allowlisted explicitly.

In another terminal, start the frontend from `my-app`:

```bash
npm run dev
```

The frontend environment should set `NEXT_PUBLIC_API_URL=http://localhost:5000`
and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` to the Google OAuth web client ID. Add
`http://localhost:3000` as an authorized JavaScript origin for that client in
Google Cloud Console.

For production, set `NEXT_PUBLIC_API_URL` to the HTTPS backend URL, set
`FRONTEND_URL` to the exact HTTPS frontend origin(s), and add each frontend
origin to the OAuth client's authorized JavaScript origins. Use the same OAuth
web client ID on the frontend and backend. Do not put the client secret in
either application's frontend environment. `COOKIE_DOMAIN` is optional; set it
to a parent domain only when the frontend and backend need to share a cookie
across its subdomains. Leave it unset for localhost.

`POST /api/auth/google` accepts the Google Identity Services credential used by
the frontend. It verifies the credential, creates the user if they do not
already exist, and sets an HTTP-only `token` cookie.

`GET /api/auth/session` validates that cookie and returns the signed-in user;
unauthenticated or expired sessions return HTTP 200 with
`{ "authenticated": false }`, clearing an invalid cookie when present.
`POST /api/auth/logout` revokes the current JWT session and clears the cookie.
Sessions are stored separately from user records and expire after seven days;
existing user records and their schema are unchanged.

The root layout loads Google Identity Services and checks
`/api/auth/session`. The contact form requests a Google sign-in when an
unauthenticated visitor focuses the email field or submits the form. It displays
the verified account email as read-only and the backend rejects missing,
invalid, or expired sessions before sending mail.

GIS now uses browser-mediated FedCM behavior for One Tap. The
`use_fedcm_for_prompt` JavaScript option is deprecated and ignored, so the app
does not set it. Chrome users must allow third-party sign-in prompts for the
site and be signed in to Google for One Tap to appear. If the browser blocks
FedCM or the user dismisses the prompt, the application cannot override that
choice; enable it from Chrome's site controls or **Settings > Privacy and
security > Site settings > Additional content settings > Third-party sign-in**.
Production cookies use `SameSite=None; Secure` to permit cross-origin API
requests with credentials. Browsers may still block cookies for cross-site
deployments; prefer same-site frontend/backend hosts or a same-origin API proxy
when possible.

On Render, configure the start command as `npm start` (or leave the default
start command from `package.json`) and set `MONGODB_URI`, `GOOGLE_CLIENT_ID`,
`JWT_SECRET`, and `FRONTEND_URL` in the service's environment settings. The
server binds Render's `PORT` before connecting to MongoDB, retries failed
database connections, and returns HTTP 503 from authentication endpoints until
the database is available. Use `/healthz` as the Render liveness health-check
path and `/readyz` for a readiness check.

If MongoDB Atlas reports `ReplicaSetNoPrimary` or times out in Render, allow
Render's outbound IP addresses in the Atlas project's **Network Access** list.
Use the outbound IP ranges shown for the Render service/region, or a static
outbound IP if configured; avoid opening Atlas access to all IPs for production.
