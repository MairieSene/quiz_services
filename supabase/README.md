# Supabase setup

The quiz frontend stays on GitHub Pages. Supabase provides the database and the Edge Functions. The frontend only needs the project URL and its public publishable key.

## 1. Create the project

Create a Supabase project in an EU region. Keep the project ref, project URL, and publishable key available. Do not put a secret key or `service_role` key in this repository or in the browser.

## 2. Configure the public page

Edit `js/supabase-config.js` and set:

```js
window.SUPABASE_CONFIG = Object.freeze({
  url: 'https://YOUR_PROJECT_REF.supabase.co',
  publishableKey: 'sb_publishable_...'
});
```

The publishable key is expected to be public. The database tables have RLS enabled and no access grants for browser roles; all reads and writes go through the Edge Functions.

## 3. Apply the database migration and deploy functions

The Supabase CLI is installed as a project dev dependency. From a normal terminal with access to your Windows profile, sign in locally, then run these commands from the repository root. Complete the access-token and database-password prompts in that terminal; do not paste either credential into chat or commit it.

```powershell
npx supabase login
npx supabase link --project-ref mhltsfoognnfsmtclyaf
npx supabase db push --dry-run
npx supabase db push
npx supabase functions deploy create-session
npx supabase functions deploy join-session
npx supabase functions deploy submit-result
npx supabase functions deploy admin-results
npx supabase functions deploy close-session
npx supabase functions deploy guided-quiz
```

If you prefer to apply the database schema in the Dashboard, open **SQL Editor → New query**, paste the complete contents of `supabase/migrations/20261002000100_quiz_sessions.sql`, and run it. This creates the session/result tables, enables RLS, removes browser-role table access, installs the restricted database functions, and schedules cleanup. Then confirm `quiz-session-cleanup` appears in **Integrations → Cron**.

Run `supabase/migrations/20261201000100_quiz_service_categories.sql` next when using the Dashboard. For an existing installation, apply this migration and redeploy `submit-result` before publishing the updated frontend.

For live answers, also apply `supabase/migrations/20261215000100_quiz_answer_totals.sql`. Redeploy `submit-result` and `admin-results` before publishing the frontend. Existing service totals remain available. Answers by question are counted from the updated quiz onward.

For host-controlled games, apply `supabase/migrations/20261215000200_guided_quiz.sql`, then deploy `create-session`, `join-session`, `admin-results`, `close-session`, and `guided-quiz` before publishing the updated frontend. Previous sessions remain accessible in the classic mode. Visible player and host pages refresh every five seconds. The host's connected count covers participant tokens seen in the last 25 seconds.

Supabase injects the project URL and server key into hosted Edge Functions. These functions use that key only on the server. The per-function `verify_jwt = false` setting is required because visitors do not create Supabase Auth accounts; each endpoint instead validates its input, applies rate limits, and checks the admin secret where required.

The migration schedules daily cleanup with Supabase Cron. Active sessions expire after 24 hours; closed session totals are deleted after 30 days.

## Security and operations

- The join number is not an admin credential. The admin secret is random per session, shown once, and stored hashed in the database.
- Do not commit passwords, personal access tokens, secret API keys, or `service_role` keys. Authenticate the Supabase CLI on your own machine.
- The QR generator is bundled locally at `js/vendor/qrcode.min.js`, so it does not depend on an external CDN. Participants can also join by entering the displayed number.
- Guided games accept one vote per participant per open question and calculate the final services on the server. Classic sessions still accept the final service sent by the browser.
- The app stores aggregate totals by answer and service. Short-lived hashed tokens track counted questions, recent presence, and cumulative guided scores. The database does not keep a participant’s selected answers or names. Supabase may still process technical request metadata; validate the privacy notice and retention settings with the municipality’s data protection contact.
