# Little Moments Maker

The current frontend is in `maker/`; generated sites are rendered by `s/index.html` using the original root `index.html` as the template. The backend is the Supabase Edge Function `greeting-api`.

## Supabase project
- Project ref: `xkfgdrtyxesettwdivis`
- Region: `ap-south-1` (Mumbai)
- Edge Function: `greeting-api`
- API URL: `https://xkfgdrtyxesettwdivis.supabase.co/functions/v1/greeting-api`

## Behaviour and limits
- Users can create without signing up.
- Creation is limited to 3 websites per identified IP address per 24 hours when the gateway supplies an IP header.
- Up to 3 photos, max 1 MB each; supported types JPG, PNG, WEBP, GIF.
- Uploaded photos are publicly accessible while the generated site is active. The form asks the creator to confirm permission to use them.
- Each generated page becomes unavailable exactly 30 days after creation; the viewer API returns 404 once `expires_at` has passed.
- Supabase Cron runs cleanup daily at 03:29 UTC (08:59 India time), deleting expired database rows and photo objects. Physical cleanup can therefore occur up to 24 hours after the page first expires.
- Photo uploads set a 60-second cache-control lifetime. Free-plan CDN/browser caching can still cause a short stale-copy window after deletion.

## Deployment
GitHub Pages must serve the repository root unchanged. The maker is at `/maker/`; generated sites are at `/s/?id=<id>`.
The Edge Function is deployed directly in Supabase. Do not copy a service-role/secret key into this repository or frontend files. The publishable key in the frontend is designed to be public.

The original root `index.html` and `assets/` are the template and are not modified by the maker.