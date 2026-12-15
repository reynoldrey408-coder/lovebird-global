# Lovebird Global v2

This package upgrades the original static Lovebird prototype toward a real dating platform.

## What is included

- Existing Lovebird visual style preserved
- Real Supabase email/password authentication
- 18+ signup gate
- Member profiles
- Profile editing
- Discovery
- Likes
- Mutual-match creation
- Private match messaging
- Realtime message refresh
- Row Level Security policies
- Production-oriented database schema

## Before deployment

1. Create a Supabase project.
2. Run `supabase/lovebird.sql` in the Supabase SQL Editor.
3. In `config.js`, set:
   - `LOVEBIRD_SUPABASE_URL`
   - `LOVEBIRD_SUPABASE_ANON_KEY`
4. Deploy the files to Netlify.
5. In Supabase Auth settings:
   - enable email/password authentication
   - enable email confirmation
   - add `https://lovebird-global.netlify.app` as the site/redirect URL
6. For production email delivery, configure a custom SMTP provider.
7. Do NOT put a Supabase secret/service-role key in the browser.

## Important

The current version intentionally keeps photo upload, blocking/reporting, moderation, account deletion, preference-based matching, and a full conversation list for the next hardening pass.

The original project was only two files (`index.html` and `README.md`), so this v2 is a direct evolution of that static prototype rather than an attempt to preserve a missing framework/build system.

Supabase Auth uses JWT-based authentication and integrates with Postgres Row Level Security. See the current Supabase documentation for authentication and production security settings.
