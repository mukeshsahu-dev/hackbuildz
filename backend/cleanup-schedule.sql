-- Run only if you need to recreate the scheduled cleanup job.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'little-moments-expiry-cleanup',
  '29 3 * * *',
  $job$
    select net.http_post(
      url := 'https://xkfgdrtyxesettwdivis.supabase.co/functions/v1/greeting-api?action=cleanup',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable__NpCe0lCNoCQGs6JPiM7BQ_-eb-VZn6',
        'Authorization', 'Bearer sb_publishable__NpCe0lCNoCQGs6JPiM7BQ_-eb-VZn6'
      ),
      body := '{}'::jsonb
    );
  $job$
);
