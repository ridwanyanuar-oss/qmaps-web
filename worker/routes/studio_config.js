
import { jsonWithCors } from "../utils.js";

export async function handleStudioConfig(request, env, url, p, m) {
  if (url.pathname !== "/api/studio-config") return null;
  try {
    if (m === "GET") {
      const r = await env.DB.prepare("SELECT config_json,updated_by,updated_at FROM studio_config WHERE config_key=?").bind("qmaps_studio_state_v4").first();
      return jsonWithCors({ ok:true, config:r?JSON.parse(r.config_json):null, updatedBy:r?.updated_by||null, updatedAt:r?.updated_at||null });
    }
    if (m === "POST") {
      const b = await request.json(), nik = String(b.nik||"").trim();
      if (nik !== "20210005") return jsonWithCors({ ok:false, error:"Akses ditolak: hanya NIK 20210005." }, 403);
      await env.DB.prepare(`INSERT INTO studio_config (config_key,config_json,updated_by,updated_at) VALUES (?,?,?,datetime('now')) ON CONFLICT(config_key) DO UPDATE SET config_json=excluded.config_json,updated_by=excluded.updated_by,updated_at=datetime('now')`).bind("qmaps_studio_state_v4", JSON.stringify(b.config||{}), nik).run();
      return jsonWithCors({ ok:true, savedAt:new Date().toISOString() });
    }
    return jsonWithCors({ ok:false, error:"Method not allowed" }, 405);
  } catch (e) { return jsonWithCors({ ok:false, error:e.message }, 500); }
}
