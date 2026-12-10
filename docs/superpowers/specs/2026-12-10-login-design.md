# Login with password + Cloudflare Turnstile

## Intent
Replace the browser's basic-auth box with a login page in draw's own design, quick to use and closed to bots.
About 4 people on one team use it; their emails are not needed.
Add a user block at the bottom of the sidebar (like ELC, with a menu fitted to draw).

## Goals / non-goals
- Goals: a few named accounts, each with private drawings; sign in once per 30 days; bots stopped; current password keeps working.
- Non-goals: public sign-up, email, sharing drawings between members, real-time co-editing.
- Failure: the site is reachable without a password at any point of the rollout, or one member can read or change another's drawings.

## Approaches
1. Google sign-in with an email allowlist: one click, but depends on a Google Cloud OAuth client.
2. Cloudflare Access: almost no code, but phren.dev DNS must move to Cloudflare and the login page is theirs.
3. **Password + Turnstile (chosen by the owner):** no third-party account to sign in with, no DNS move.

## Design
- Login page: "draw" wordmark, username, password field, Turnstile widget, "Sign in". UI in English.
- `POST /api/login` verifies the Turnstile token with Cloudflare, then the password (`Bun.password.verify`).
  Accounts live in `data/.users.json`. The first one is `vux` (admin), created from the `PASSWORD_HASH`
  already on the VPS.
- Admin invites from the user menu: a one-time link, valid 7 days, where the person picks a username
  and password. Admin can remove a member; a forgotten password means remove and invite again.
- Each account has its own projects, drawings and trash in `data/users/<username>/`; the server picks the
  directory from the session, never from the request. The admin cannot see others' drawings in the app.
- Drawings that exist today move to `vux`. Removing a member keeps their files on disk.
- 5 failed attempts per IP in 15 minutes, then wait.
- Session: signed cookie, HttpOnly, Secure, SameSite=Lax, 30 days. Removing a member ends their session.
- Every other `/api/*` route needs the cookie. With no account configured the server refuses requests
  (local development opts out explicitly).
- Sidebar bottom: Trash, then user block (avatar initial + username) opening a menu:
  Theme (Light / Dark / System), Members (admin only: invite, remove), Sign out. The old "Dark mode" row is removed.
- Caddy's `basic_auth` is removed only after the app with login is running on that host.
- Turnstile keys come from `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`; Cloudflare's test keys locally.

## Left to the owner
Create a Turnstile widget (free) for draw.phren.dev and draw-staging.phren.dev and put both keys on the VPS.
