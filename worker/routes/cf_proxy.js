
import { CORS_HEADERS, jsonWithCors } from "../utils.js";

export async function handleCfProxy(request, env, url, p, m) {
  if (!url.pathname.startsWith("/api/cf-proxy/")) return null;
  try {
    if (/\/d1\/database\/[^/]+\/query$/i.test(url.pathname) && m === "POST" && env?.DB) {
      const payload = await request.json().catch(() => null);
      if (!payload) return jsonWithCors({ success:false, errors:[{ message:"Body JSON tidak valid." }], result:[] }, 400);
      const sql = String(payload.sql || "").trim(), params = Array.isArray(payload.params) ? payload.params : [];
      if (!sql) return jsonWithCors({ success:false, errors:[{ message:"SQL kosong." }], result:[] }, 400);
      try {
        const out = await (params.length ? env.DB.prepare(sql).bind(...params) : env.DB.prepare(sql)).all();
        return jsonWithCors({ result:[{ results:out?.results||[], success:true, meta:out?.meta||{} }], success:true, errors:[], messages:[] }, 200, { "Cache-Control":"no-store" });
      } catch (de) { return jsonWithCors({ result:[], success:false, errors:[{ message:de.message }], messages:[] }, 400); }
    }
    const cfPath = url.pathname.replace("/api/cf-proxy", "");
    if (m === "PUT" && /\/workers\/scripts\/[^/]+$/i.test(cfPath)) {
      return jsonWithCors({ success:false, errors:[{ message:"Deploy langsung ke CF dinonaktifkan agar static assets tidak 404. Commit ke GitHub saja agar GitHub Actions yang deploy." }] }, 403);
    }
    const auth = request.headers.get("Authorization");
    if (!auth) return jsonWithCors({ success:false, error:"Missing Authorization header" }, 401);
    const ct = request.headers.get("Content-Type") || "application/json";
    const rawBody = ["GET", "HEAD"].includes(m) ? undefined : await request.arrayBuffer();
    const cfRes = await fetch(`https://api.cloudflare.com/client/v4${cfPath}${url.search}`, { method:m, headers:{ Authorization:auth, "Content-Type":ct }, body:rawBody });
    return new Response(await cfRes.text(), { status:cfRes.status, headers:{ ...CORS_HEADERS, "Content-Type":cfRes.headers.get("Content-Type")||"application/json" } });
  } catch (e) { return jsonWithCors({ success:false, error:e.message }, 502); }
}
