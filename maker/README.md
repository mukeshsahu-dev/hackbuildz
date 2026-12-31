# Little Moments Maker

The current frontend is in `maker/`; generated sites are rendered by `s/index.html` using the original root `index.html` as the template. The backend is the Supabase Edge Function `greeting-api`.

## Supabase project
- Project ref: `xkfgdrtyxesettwdivis`
- Region: `ap-south-1` (Mumbai)
- Edge Function: `greeting-api`
- API URL: `https://xkfgdrtyxesettwdivis.supabase.co/functions/v1/greeting-api`

## Behaviour and limits
- Users can create without signing up.
- A maximum of 3 sites per identified IP address per 24 hours (best-effort if the gateway supplies an IP header).
- Up to 3 photos, max 1 MB each; supported types JPG, PNG, WEBP, GIF.
- Each generated page expires 30 days after creation.
- Public view requests return 404 as soon as a page has expired.
- Supabase Cron invokes daily cleanup to delete expired rows and photo objects.
- Photos are stored in a public bucket because pages are public; tell users uploads are publicly viewable while the site is active.

## Deployment
GitHub Pages must serve the repository root unchanged. The maker will be at `/maker/`; generated sites are at `/s/?id=<id>`.
The Edge Function is deployed directly in Supabase. Do not copy a service-role/secret key into this repository or frontend files. The publishable key in the frontend is designed to be public.

The original root `index.html` and `assets/` are the template and are not modified by the maker.