// Cloudflare Worker: public greeting site API + daily 30-day cleanup.
// Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY as Worker secrets.
// Configure SITE_ORIGIN to the hosted viewer URL, e.g. https://your-pages-domain.pages.dev
const cors={ "access-control-allow-origin":"*", "access-control-allow-methods":"GET,POST,OPTIONS", "access-control-allow-headers":"content-type" };
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"content-type":"application/json"}});
async function sb(env,path,init={}){const r=await fetch(env.SUPABASE_URL+"/rest/v1/"+path,{...init,headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY,"content-type":"application/json",...(init.headers||{})}});if(!r.ok)throw new Error("Storage service error: "+await r.text());return r;}
function slug(){return crypto.randomUUID().replaceAll("-","").slice(0,12);}
export default {
 async fetch(req,env){if(req.method==="OPTIONS")return new Response(null,{headers:cors});const u=new URL(req.url);
  try{
   if(req.method==="POST"&&u.pathname==="/api/sites"){const d=await req.json();for(const k of ["fromName","toName","message"])if(typeof d[k]!=="string"||!d[k].trim())return json({error:"Missing "+k},400);if((d.photos||[]).length>3)return json({error:"Maximum 3 photos"},400);
    const id=slug(),expires=new Date(Date.now()+30*86400000).toISOString(),photoUrls=[];
    for(let i=0;i<(d.photos||[]).length;i++){const p=d.photos[i];if(!/^data:image\/(png|jpeg|webp|gif);base64,/.test(p.dataUrl||""))return json({error:"Invalid photo format"},400);const raw=Uint8Array.from(atob(p.dataUrl.split(",")[1]),c=>c.charCodeAt(0));if(raw.byteLength>1048576)return json({error:"Each photo must be at most 1 MB"},400);const ext=({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"})[p.type]||"jpg";const path=id+"/"+i+"."+ext;const up=await fetch(env.SUPABASE_URL+"/storage/v1/object/greeting-photos/"+path,{method:"POST",headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY,"content-type":p.type,"x-upsert":"true"},body:raw});if(!up.ok)throw new Error("Photo upload failed");photoUrls.push(env.SUPABASE_URL+"/storage/v1/object/public/greeting-photos/"+path);}
    const record={id,from_name:d.fromName.slice(0,40),to_name:d.toName.slice(0,40),title:(d.title||"A little surprise").slice(0,70),message:d.message.slice(0,1200),closing:(d.closing||"With warm wishes").slice(0,100),photos:photoUrls,created_at:new Date().toISOString(),expires_at:expires};
    await sb(env,"greeting_sites",{method:"POST",headers:{prefer:"return=minimal"},body:JSON.stringify(record)});
    return json({id,url:env.SITE_ORIGIN+"/s/?id="+id,expiresAt:expires},201);
   }
   if(req.method==="GET"&&u.pathname==="/api/sites"){const id=u.searchParams.get("id");if(!/^[a-f0-9]{12}$/.test(id||""))return json({error:"Not found"},404);const r=await sb(env,"greeting_sites?id=eq."+id+"&select=from_name,to_name,title,message,closing,photos,expires_at");const rows=await r.json();if(!rows[0]||Date.parse(rows[0].expires_at)<=Date.now())return json({error:"This website has expired or does not exist."},404);return json(rows[0]);}
   return json({error:"Not found"},404);
  }catch(e){return json({error:e.message||"Server error"},500);}
 },
 async scheduled(event,env,ctx){ctx.waitUntil((async()=>{const r=await sb(env,"greeting_sites?expires_at=lt."+encodeURIComponent(new Date().toISOString())+"&select=id,photos");const rows=await r.json();for(const row of rows){for(const url of row.photos||[]){const marker="/greeting-photos/";const at=url.indexOf(marker);if(at>=0){const path=decodeURIComponent(url.slice(at+marker.length));await fetch(env.SUPABASE_URL+"/storage/v1/object/greeting-photos/"+path,{method:"DELETE",headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY}});}}await sb(env,"greeting_sites?id=eq."+row.id,{method:"DELETE"});}})());}
};