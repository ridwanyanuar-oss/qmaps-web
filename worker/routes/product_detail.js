
import { jsonWithCors, getCacheHeader, mapProductRowToQmaps } from "../utils.js";
import { ensureProductsTable } from "../db.js";

const upsertProdSql = `INSERT INTO product_detail (prod_code,prod_name,pack_box,stick,factory,fam,prod_status,brand_status,brand_focus,updated_at) VALUES (?,?,?,?,?,?,?,?,?,datetime('now')) ON CONFLICT(prod_code) DO UPDATE SET prod_name=excluded.prod_name,pack_box=excluded.pack_box,stick=excluded.stick,factory=excluded.factory,fam=excluded.fam,prod_status=excluded.prod_status,brand_status=excluded.brand_status,brand_focus=excluded.brand_focus,updated_at=datetime('now')`;
const prodBind = i => [String(i["Prod. Code"]||"").trim(),String(i["Prod. Name"]||"").trim(),String(i["Pack/ Box"]??"").trim(),String(i["Stick"]??"").trim(),String(i["FACTORY"]??i["Proper Factory"]??"").trim(),String(i["FAM"]??i["Brand Fam"]??"").trim(),String(i["Prod. Status"]||"Existing").trim(),String(i["Brand Status"]||"Active").trim(),String(i["Brand Focus"]||"MEDIUM").trim().toUpperCase()];

export async function handleProductDetail(request, env, url, p, m) {
  const isProdApi = p === "/api/product_detail" || p === "/api/products";
  const isProdBulk = p === "/api/product_detail/bulk" || p === "/api/products/bulk";
  const isProdSeed = p === "/api/product_detail/seed" || p === "/api/products/seed";
  const isProdItem = (p.startsWith("/api/product_detail/") || p.startsWith("/api/products/")) && !isProdBulk && !isProdSeed;

  if (isProdApi && m === "GET") {
    try {
      await ensureProductsTable(env);
      const { results } = await env.DB.prepare("SELECT prod_code,prod_name,pack_box,stick,factory,fam,prod_status,brand_status,brand_focus FROM product_detail ORDER BY rowid ASC").all();
      return jsonWithCors((results||[]).map(mapProductRowToQmaps), 200, getCacheHeader(url, 60));
    } catch (e) { return jsonWithCors({ success:false, error:e.message }, 500); }
  }

  if (isProdBulk && m === "POST") {
    try {
      await ensureProductsTable(env);
      const items = await request.json();
      if (!Array.isArray(items)) return jsonWithCors({ ok:false, error:"Body harus array JSON." }, 400);
      const stmt = env.DB.prepare(upsertProdSql), batch = items.filter(i => i && String(i["Prod. Code"]||"").trim()).map(i => stmt.bind(...prodBind(i)));
      if (batch.length) await env.DB.batch(batch);
      return jsonWithCors({ ok:true, imported:batch.length });
    } catch (e) { return jsonWithCors({ ok:false, error:e.message }, 500); }
  }

  if (isProdApi && m === "POST") {
    try {
      await ensureProductsTable(env);
      const i = await request.json(), code = String(i["Prod. Code"]||"").trim();
      if (!code) return jsonWithCors({ ok:false, error:"Prod. Code wajib diisi." }, 400);
      await env.DB.prepare(upsertProdSql).bind(...prodBind(i)).run();
      return jsonWithCors({ ok:true, code });
    } catch (e) { return jsonWithCors({ ok:false, error:e.message }, 500); }
  }

  if (isProdItem && m === "PUT") {
    try {
      await ensureProductsTable(env);
      const code = decodeURIComponent(p.replace(/^\/api\/(product_detail|products)\//, "")).trim();
      if (!code) return jsonWithCors({ ok:false, error:"Prod. Code wajib diisi." }, 400);
      const i = await request.json(), vals = prodBind(i);
      await env.DB.prepare(`UPDATE product_detail SET prod_name=?,pack_box=?,stick=?,factory=?,fam=?,prod_status=?,brand_status=?,brand_focus=?,updated_at=datetime('now') WHERE prod_code=?`).bind(...vals.slice(1), code).run();
      return jsonWithCors({ ok:true, code });
    } catch (e) { return jsonWithCors({ ok:false, error:e.message }, 500); }
  }

  if (isProdSeed && m === "GET") return jsonWithCors({ ok:false, error:"data/mapping-brand.json sudah dihapus. Gunakan /api/product_detail/bulk." }, 410);

  return null;
}
