-- Phase 3 scheduler: call the deployed ingest endpoint every 10 minutes from Supabase.
-- (Vercel's free Hobby plan only runs cron jobs daily, so the schedule lives here.)
-- 1. Database → Extensions: enable pg_cron and pg_net.
-- 2. Replace wayward-path and YOUR_CRON_SECRET (the CRON_SECRET set on Vercel), then run this in the SQL editor.
-- limit=15 keeps each run inside the 300 s function limit with the free Gemini tier (~7 items/min).

select cron.schedule(
  'vigilance-ingest',
  '*/10 * * * *',
  $$
  select net.http_get(
    url := 'https://wayward-path.vercel.app/api/ingest?job=all&limit=15',
    headers := jsonb_build_object('Authorization', 'Bearer 53fd34046706d9a1a9f47c0d8424515e5b9e108ee1c2a96a'),
    timeout_milliseconds := 290000
  );
  $$
);

-- Safe-walk deadlines: check every minute.
select cron.schedule(
  'vigilance-safewalk',
  '* * * * *',
  $$
  select net.http_get(
    url := 'https://wayward-path.vercel.app/api/safewalk',
    headers := jsonb_build_object('Authorization', 'Bearer 53fd34046706d9a1a9f47c0d8424515e5b9e108ee1c2a96a')
  );
  $$
);

-- To stop them:  select cron.unschedule('vigilance-ingest'); select cron.unschedule('vigilance-safewalk');
