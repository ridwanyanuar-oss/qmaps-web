
import { jsonWithCors, isAuthorizedAdmin, normKey } from "../utils.js";
import { ensureOplanTargetsTable } from "../db.js";

export async function handleOplanTargets(request, env, url, p, m) {
  if (p !== "/api/oplan_targets") return null;
  try {
    await ensureOplanTargetsTable(env);
    if (m === "GET") {
      const { results } = await env.DB.prepare("SELECT target_key, target_val FROM oplan_targets").all(), targets = {};
      for (const r of results || []) targets[String(r.target_key || "")] = Number(r.target_val) || 0;
      return jsonWithCors({ ok:true, success:true, targets }, 200, { "Cache-Control":"no-store" });
    }
    if (m === "POST" || m === "PUT") {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      const body = await request.json();
      const stmt = env.DB.prepare(`INSERT INTO oplan_targets (target_key, target_val, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(target_key) DO UPDATE SET target_val=excluded.target_val, updated_at=datetime('now')`);
      let entries = [];
      if (body?.targets && typeof body.targets === "object" && !Array.isArray(body.targets)) entries = Object.entries(body.targets).map(([k, v]) => [normKey(k), Math.max(0, Math.round(Number(v) || 0))]).filter(([k]) => k);
      else if (Array.isArray(body?.rows)) entries = body.rows.map(r => [normKey(r?.target_key || r?.key), Math.max(0, Math.round(Number(r?.target_val ?? r?.val ?? 0) || 0))]).filter(([k]) => k);
      else {
        const k = normKey(body?.target_key || body?.key);
        if (!k) return jsonWithCors({ ok:false, success:false, message:"target_key wajib diisi." }, 400);
        await stmt.bind(k, Math.max(0, Math.round(Number(body?.target_val ?? body?.val ?? 0) || 0))).run();
        return jsonWithCors({ ok:true, success:true, target_key:k });
      }
      if (!entries.length) return jsonWithCors({ ok:false, success:false, message:"targets kosong." }, 400);
      for (let i = 0; i < entries.length; i += 100) await env.DB.batch(entries.slice(i, i + 100).map(([k, v]) => stmt.bind(k, v)));
      return jsonWithCors({ ok:true, success:true, saved:entries.length });
    }
    return jsonWithCors({ ok:false, success:false, message:"Method not allowed" }, 405);
  } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
}
