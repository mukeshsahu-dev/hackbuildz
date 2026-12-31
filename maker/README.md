# Little Moments Maker

The maker UI is in this folder. The backend Worker and Supabase schema are in ../backend.

## Setup required
1. Create a Supabase project and run backend/schema.sql in its SQL Editor.
2. Deploy backend/worker.js as a Cloudflare Worker using backend/wrangler.toml.
3. Add Worker secrets SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Never put the service-role key in frontend JavaScript.
4. Set SITE_ORIGIN to the deployed viewer origin and replace API_BASE in app.js with the Worker URL.
5. Build and deploy the viewer route at /s/ (still required; it must fetch /api/sites?id=... and render the original greeting template using the returned values).
6. Deploy the maker folder at /maker/.

The API enforces 30-day expiry on reads and the scheduled Worker removes expired rows and uploaded photos daily.