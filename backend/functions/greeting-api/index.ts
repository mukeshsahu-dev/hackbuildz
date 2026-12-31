const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
const SERVICE_KEY = secretKeys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const SITE_ORIGIN = "https://mukeshsahu-dev.github.io/harsh-dharna-2027";
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}
function adminHeaders(extra: Record<string, string> = {}) {
  return { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, ...extra };
}
async function api(path: string, init: RequestInit = {}) {
  const response = await fetch(`${SUPABASE_URL}${path}`, {
    ...init, headers: adminHeaders({ ...(init.headers as Record<string, string> || {}) }),
  });
  if (!response.ok) {
    console.error("Supabase API error", response.status, await response.text());
    throw new Error("The database or photo service returned an error.");
  }
  return response;
}
function safeText(value: unknown, max: number, required = false) {
  if (typeof value !== "string") return required ? null : "";
  const cleaned = value.trim();
  if (required && !cleaned) return null;
  return cleaned.slice(0, max);
}
function storagePathFromUrl(url: string) {
  const marker = "/storage/v1/object/public/greeting-photos/";
  const index = url.indexOf(marker);
  if (index < 0) return null;
  return url.slice(index + marker.length).split("/").map(encodeURIComponent).join("/");
}
async function cleanupExpired() {
  const now = new Date().toISOString();
  const response = await api(`/rest/v1/greeting_sites?expires_at=lt.${encodeURIComponent(now)}&select=id,photos`);
  const expired = await response.json();
  let removed = 0;
  for (const row of expired) {
    for (const photoEntry of (Array.isArray(row.photos) ? row.photos : [])) {
      const photoUrl = typeof photoEntry === "string" ? photoEntry : photoEntry?.url;
      const path = typeof photoUrl === "string" ? storagePathFromUrl(photoUrl) : null;
      if (path) {
        const deletion = await fetch(`${SUPABASE_URL}/storage/v1/object/greeting-photos/${path}`,
          { method: "DELETE", headers: adminHeaders() });
        if (!deletion.ok) console.error("Photo cleanup failed", await deletion.text());
      }
    }
    await api(`/rest/v1/greeting_sites?id=eq.${encodeURIComponent(row.id)}`, { method: "DELETE" });
    removed++;
  }
  await api(`/rest/v1/greeting_site_rate_limits?window_started_at=lt.${encodeURIComponent(new Date(Date.now()-7*86400000).toISOString())}`, {method:"DELETE"});
  return removed;
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!SERVICE_KEY) return reply({ error: "Server configuration is incomplete." }, 500);
  const url = new URL(req.url);
  const action = url.searchParams.get("action");
  try {
    // Safe to invoke publicly: it can only remove rows already past expires_at.
    if (req.method === "POST" && action === "cleanup") {
      const removed = await cleanupExpired();
      return reply({ removed, ranAt: new Date().toISOString() });
    }
    if (req.method === "POST") {
      const length = Number(req.headers.get("content-length") || "0");
      if (length > 4_600_000) return reply({ error: "Upload is too large." }, 413);
      const raw = await req.text();
      if (raw.length > 4_600_000) return reply({ error: "Upload is too large." }, 413);
      const data = JSON.parse(raw);
      const fromName = safeText(data.fromName, 40, true);
      const toName = safeText(data.toName, 40, true);
      const message = safeText(data.message, 1200, true);
      const relationships = ["girlfriend","boyfriend","friend","bestfriend","bestie","sister","brother"];
      const themes = ["rose","lavender","ocean","sunshine","midnight","forest"];
      const relationship = relationships.includes(data.relationship) ? data.relationship : "friend";
      const theme = themes.includes(data.theme) ? data.theme : "rose";
      if (!fromName || !toName || !message) return reply({ error: "Please provide both names and a message." }, 400);
      if (!Array.isArray(data.photos) || data.photos.length > 3) return reply({ error: "You can upload up to 3 photos." }, 400);
      const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
      if (ip) {
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`little-moments-v1|${ip}`));
        const fingerprint = Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,"0")).join("");
        const rateResponse = await api("/rest/v1/rpc/check_greeting_site_limit", {
          method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({p_fingerprint:fingerprint}),
        });
        if (await rateResponse.json() !== true) return reply({error:"Daily creation limit reached. Please try again tomorrow."},429);
      }
      const id = crypto.randomUUID().replaceAll("-","").slice(0,12);
      const photoUrls: string[] = [];
      const uploadedPaths: string[] = [];
      try {
        for (let index=0; index<data.photos.length; index++) {
          const photo=data.photos[index], mime=typeof photo.type==="string"?photo.type:"";
          const photoRole=["together","own","recipient","friend","bestfriend","bestie","group"].includes(photo.role) ? photo.role : "group";
          if (!/^image\/(jpeg|png|webp|gif)$/.test(mime) || typeof photo.dataUrl!=="string") throw new Error("Use JPG, PNG, WEBP or GIF photos.");
          const prefix=`data:${mime};base64,`;
          if(!photo.dataUrl.startsWith(prefix)) throw new Error("An uploaded photo is invalid.");
          const bytes=Uint8Array.from(atob(photo.dataUrl.slice(prefix.length)),c=>c.charCodeAt(0));
          if(bytes.byteLength>1048576) throw new Error("Each photo must be 1 MB or smaller.");
          const ext=mime==="image/jpeg"?"jpg":mime.split("/")[1], path=`${id}/photo-${index}.${ext}`;
          const upload=await fetch(`${SUPABASE_URL}/storage/v1/object/greeting-photos/${path}`,{
            method:"POST",headers:adminHeaders({"Content-Type":mime,"x-upsert":"false","cache-control":"max-age=60"}),body:bytes,
          });
          if(!upload.ok){console.error("Photo upload failed",upload.status,await upload.text());throw new Error("A photo could not be uploaded. Please retry.");}
          uploadedPaths.push(path);
          photoUrls.push({ role: photoRole, url: `${SUPABASE_URL}/storage/v1/object/public/greeting-photos/${path}` });
        }
        const expiresAt=new Date(Date.now()+30*86400000).toISOString();
        await api("/rest/v1/greeting_sites",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({
          id,from_name:fromName,to_name:toName,title:safeText(data.title,70)||"A little surprise for you",
          message,closing:safeText(data.closing,100),relationship,theme,photos:photoUrls,expires_at:expiresAt,
        })});
        return reply({id,url:`${SITE_ORIGIN}/s/?id=${id}`,expiresAt},201);
      } catch(error) {
        for(const path of uploadedPaths) await fetch(`${SUPABASE_URL}/storage/v1/object/greeting-photos/${path}`,{method:"DELETE",headers:adminHeaders()});
        throw error;
      }
    }
    if(req.method==="GET"){
      const id=url.searchParams.get("id")||"";
      if(!/^[a-f0-9]{12}$/.test(id))return reply({error:"Website not found."},404);
      const response=await api(`/rest/v1/greeting_sites?id=eq.${encodeURIComponent(id)}&select=from_name,to_name,title,message,closing,relationship,theme,photos,created_at,expires_at&limit=1`);
      const rows=await response.json();
      if(!rows[0]||Date.parse(rows[0].expires_at)<=Date.now())return reply({error:"This website has expired or does not exist."},404);
      return reply(rows[0]);
    }
    return reply({error:"Not found."},404);
  } catch(error) {
    console.error(error);
    return reply({error:error instanceof Error?error.message:"Unexpected server error."},500);
  }
});