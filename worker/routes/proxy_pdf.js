
import { CORS_HEADERS, jsonWithCors, toDirectDriveDownloadUrl } from "../utils.js";

export async function handleProxyPdf(request, env, url, p, m) {
  if (p !== "/api/proxy-pdf" || m !== "GET") return null;
  try {
    const tgt = (url.searchParams.get("url") || "").trim();
    if (!tgt || !/^https?:\/\//i.test(tgt)) return jsonWithCors({ ok:false, success:false, message:"Parameter url tidak valid." }, 400);
    const up = await fetch(toDirectDriveDownloadUrl(tgt), { redirect:"follow", headers:{ "User-Agent":"Mozilla/5.0" } });
    if (!up.ok) return jsonWithCors({ ok:false, success:false, message:`Upstream HTTP ${up.status}` }, up.status);
    return new Response(await up.arrayBuffer(), { status:200, headers:{ ...CORS_HEADERS, "Content-Type":up.headers.get("Content-Type")||"application/pdf", "Cache-Control":"no-store" } });
  } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 502); }
}
