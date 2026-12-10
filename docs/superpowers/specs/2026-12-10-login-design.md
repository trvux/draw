# Login with password + Cloudflare Turnstile

## Intent
Replace the browser's basic-auth box with a login page in draw's own design, quick to use and closed to bots.
Add a user block at the bottom of the sidebar (like ELC, with a menu fitted to draw).

## Goals / non-goals
- Goals: one account; sign in once per 30 days; bots stopped; current password keeps working.
- Non-goals: sign-up, several users, roles, in-app password change, email reset.
- Failure: the site is reachable without a password at any point of the rollout.

## Approaches
1. Google sign-in with an email allowlist: one click, but depends on a Google Cloud OAuth client.
2. Cloudflare Access: almost no code, but phren.dev DNS must move to Cloudflare and the login page is theirs.
3. **Password + Turnstile (chosen by the owner):** no third-party account to sign in with, no DNS move.

## Design
- Login page: "draw" wordmark, password field, Turnstile widget, "Sign in". UI in English.
- `POST /api/login` verifies the Turnstile token with Cloudflare, then the password against the bcrypt
  `PASSWORD_HASH` already on the VPS (`Bun.password.verify`).
- 5 failed attempts per IP in 15 minutes, then wait.
- Session: signed cookie, HttpOnly, Secure, SameSite=Lax, 30 days. Changing the password signs everyone out.
- Every other `/api/*` route needs the cookie. Without `PASSWORD_HASH` the server refuses requests
  (local development opts out explicitly).
- Sidebar bottom: Trash, then user block (avatar initial + "vux") opening a menu:
  Theme (Light / Dark / System), Sign out. The old "Dark mode" row is removed.
- Caddy's `basic_auth` is removed only after the app with login is running on that host.
- Turnstile keys come from `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`; Cloudflare's test keys locally.

## Left to the owner
Create a Turnstile widget (free) for draw.phren.dev and draw-staging.phren.dev and put both keys on the VPS.
