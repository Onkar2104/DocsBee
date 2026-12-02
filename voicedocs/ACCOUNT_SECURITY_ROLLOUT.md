# Account Security V1: staged rollout

Managed browser sessions are OFF by default. Do not disable legacy auth until every identity client supports managed sessions and a preview deployment passes cookie tests. Identity password/reset/2FA protections are active after the migration and updated UI are deployed together.

## Local
Use a disposable database first. From the identity repository, run `python -m alembic upgrade head` before starting the application. Set:
```dotenv
SECURITY_BROWSER_SESSIONS_ENABLED=true
SECURITY_LEGACY_TOKENS_ENABLED=true
SECURITY_COOKIE_SECURE=false
SECURITY_COOKIE_PATH=/identity-api/auth/session
SECURITY_ALLOWED_ORIGINS=http://localhost:5173
SECURITY_ACTIVITY_RETENTION_DAYS=90
SECURITY_NOTIFICATION_WORKER_ENABLED=false
```
Add 127.0.0.1:5173 to the allowed origins and CORS only if you use that exact frontend origin. Keep the two backend ports as configured. In the frontend .env set `VITE_SECURITY_BROWSER_SESSIONS_ENABLED=true`; the Vite dev proxy forwards /identity-api to the configured identity API. Use localhost:5173 consistently.

## Hosted preview
Do not enable managed mode until the same-origin proxy is verified. Insert the following rewrite BEFORE the SPA catch-all in the preview Vercel project's vercel.json. Replace the placeholder with your actual HTTPS identity service URL:
```json
{"source":"/identity-api/auth/session/:path*","destination":"https://YOUR-IDENTITY-SERVICE/api/auth/session/:path*"}
```
Keep the existing SPA rewrite. Use the exact HTTPS preview origin in SECURITY_ALLOWED_ORIGINS and CORS_ORIGINS, SECURITY_COOKIE_SECURE=true, and the same cookie path as above. Set VITE_SECURITY_BROWSER_SESSIONS_ENABLED=true in the preview frontend and redeploy. Ensure proxy responses are never cached (Cache-Control: no-store); Origin, Set-Cookie and Cookie must pass unchanged. Never use wildcard origins. Do not send real tokens to logs or screenshots.

## Acceptance tests
Verify host-only HttpOnly, Secure (hosted), SameSite=Lax, scoped path, absolute 7-day expiry; no localStorage access/refresh credentials in managed mode. Refresh restores the same session; two tabs refresh without reuse; signing in as a different user never silently changes the previous tab's identity; logout revokes server-side; revoked access JWT is rejected by both identity and DocsBee APIs. Test blocked cookies, expired refresh, 2FA, password reset/change, invitation/registration and permissions. Browser Web Locks coordinate tabs when supported; browsers without it require extra multi-tab verification. Existing legacy credentials are not managed sessions; only revoke-all invalidates them. After coordinated client migration, set SECURITY_LEGACY_TOKENS_ENABLED=false and require one sign-in. Do not use a production database for tests.

Run identity tests and migration checks, frontend node tests, lint, build and manual browser checks before merge. For email and retention, configure a scheduled identity worker (e.g. every 5 minutes); first run `python -m services.security_notification_worker --dry-run`, then enable SECURITY_NOTIFICATION_WORKER_ENABLED only after confirmation. Email delivery may retry; check outbox status. Security activity is exposed in app for 90 days; physical deletion requires the worker. No production cron is configured by this branch.

## Production environment file
Copy `.env.production.example` to `.env.production` inside the voicedocs directory, replace both HTTPS API URL placeholders, and set the same values in Vercel's Production environment. Vite loads `.env.production` for `npm run build`; Vercel environment variables take precedence. Keep `.env` for local development. Do not put secrets into VITE_* variables. Keep the browser-session flag false until the rewrite above and matching identity configuration are ready. The committed Vercel rewrite is not modified until the actual identity hostname is known.
