# Accounts: password + Cloudflare Turnstile

## Intent
A convenient place for a small team to draw, closed to bots. Emails are not collected.
Each person has their own drawings; sharing comes later as a separate piece of work.

## Decisions (by the owner)
- Password + Turnstile instead of Google sign-in or Cloudflare Access (no DNS move).
- Open sign-up: anyone who knows the address can create an account.
- Separate data per user.

## Design
- Login page with "Sign in" and "Create account": username, password, Turnstile. UI in English.
- Sign-up is open only when Turnstile is configured. 3 new accounts per IP per day, 20 accounts, 200 MB each.
- 5 sign-in attempts per IP in 15 minutes. Session cookie: signed, HttpOnly, SameSite=Lax, 30 days.
- `vux` is the admin; the password is `PASSWORD_HASH` on the VPS. Existing drawings move to that space.
- Drawings live in `data/users/<name>/`. A removed member's folder moves to `data/removed/`.
- Sidebar bottom: Trash, then the user block: Theme (Light / Dark / System), Members (admin), Sign out.
- Rollout: pass the new settings to the app on the VPS, release, then remove Caddy's `basic_auth`.

## Not now
Sharing, email, in-app password change.
