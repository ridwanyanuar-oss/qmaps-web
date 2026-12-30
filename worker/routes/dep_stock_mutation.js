
import { jsonWithCors, isAuthorizedAdmin } from "../utils.js";
import { ensureDepStockMutationTable } from "../db.js";

export async function handleDepStockMutation(request, env, url, p, m) {
  if (p !== "/api/dep_stock_mutation" && p !== "/api/dep-stock-mutation") return null;
  try {
    await ensureDepStockMutationTable(env);
    if (m === "GET") {
      const { results } = await env.DB.prepare("SELECT pc, brand, from_wh, to_wh, bio, pack, updated_at FROM dep_stock_mutation ORDER BY id ASC").all();
      return jsonWithCors({ ok:true, success:true, rows:results || [] }, 200, { "Cache-Control":"no-store" });
    }
    if (m === "PUT" || m === "POST") {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      const body = await request.json().catch(() => ({})), rows = Array.isArray(body.rows) ? body.rows : [];
      const stmts = [env.DB.prepare("DELETE FROM dep_stock_mutation")];
      for (const r of rows) {
        if (!r?.brand || !r?.from_wh || !r?.to_wh) continue;
        stmts.push(env.DB.prepare("INSERT INTO dep_stock_mutation (pc, brand, from_wh, to_wh, bio, pack, updated_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))")
          .bind(String(r.pc || "2026").trim(), String(r.brand).trim(), String(r.from_wh).trim(), String(r.to_wh).trim(), Number(r.bio) || 0, Math.round(Number(r.pack) || 0)));
      }
      await env.DB.batch(stmts);
      return jsonWithCors({ ok:true, success:true, saved:stmts.length - 1 }, 200);
    }
    return jsonWithCors({ ok:false, success:false, message:"Method not allowed" }, 405);
  } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
}
