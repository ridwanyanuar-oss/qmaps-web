import { jsonWithCors, getCacheHeader, isAuthorizedAdmin, buildNormalizedKeyMap, pickSalesField, normSalesDate, toSalesNumber } from "../utils.js";
import { ensureDepStockStatusTable } from "../db.js";

export async function handleDepStockStatus(request, env, url, p, m) {
  const isSync = p === "/api/sync/dep_stock_status" || p === "/api/sync/dep-stock-status";
  const isApi = p === "/api/dep_stock_status" || p === "/api/dep-stock-status";

  if ((isSync && m === "POST") || (isApi && m === "PUT")) {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureDepStockStatusTable(env);
      const body = await request.json().catch(() => ({})), rows = Array.isArray(body.rows) ? body.rows : [];
      if (!rows.length) return jsonWithCors({ ok:true, success:true, inserted:0, replaced:false });
      await env.DB.prepare("DELETE FROM dep_stock_status").run();
      const stmt = env.DB.prepare(`INSERT INTO dep_stock_status (ws_code,wh,prod_code,batch_no,prod_name,packs_per_box,ret_prod,sales_qty,stock_out_trans,ws_stock,box_qty,pack_qty,total_pack_num,avail_qty,disuse_qty,date,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`);
      let inserted = 0;
      for (let i = 0; i < rows.length; i += 100) {
        const batch = rows.slice(i, i + 100).map(raw => {
          const r = raw && typeof raw === "object" ? raw : {}, nm = buildNormalizedKeyMap(r);
          const f = (...ks) => String(pickSalesField(r, nm, ks, "")).trim();
          const n = (...ks) => toSalesNumber(pickSalesField(r, nm, ks, 0));
          const dtRaw = f("Date","date","Sales Date"), dt = dtRaw ? (normSalesDate(dtRaw).iso || dtRaw) : "";
          return stmt.bind(f("Ws.","ws_code","Ws"),f("Wh","wh","Warehouse"),f("Prod. Code","prod_code"),f("Batch","batch_no","Batch No."),f("Prod. Name","prod_name"),n("Packs per Box","packs_per_box"),n("Ret. Prod.","ret_prod"),n("Sales","sales_qty"),n("Stock-out Trans.","stock_out_trans"),n("Ws. Stock","ws_stock"),n("Box","box_qty"),n("Pack","pack_qty"),n("Total Pack Num.","total_pack_num"),n("Avail Qty.","avail_qty"),n("Disuse Qty.","disuse_qty"),dt);
        });
        if (batch.length) { await env.DB.batch(batch); inserted += batch.length; }
      }
      return jsonWithCors({ ok:true, success:true, inserted, replaced:true });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message, error:e.message }, 500); }
  }

  if (isApi && m === "GET") {
    try {
      await ensureDepStockStatusTable(env);
      const q = url.searchParams, wh = (q.get("wh")||q.get("ws_name")||"").trim(), ws = (q.get("ws")||q.get("ws_code")||"").trim();
      const pc = (q.get("prod_code")||"").trim(), pn = (q.get("prod_name")||"").trim(), bt = (q.get("batch")||"").trim(), dt = (q.get("date")||"").trim();
      const limit = Math.min(Math.max(Number(q.get("limit")||10000), 1), 100000), offset = Math.max(Number(q.get("offset")||0), 0);
      const where = [], binds = [];
      if (wh && wh.toUpperCase()!=="ALL") { where.push("UPPER(wh)=UPPER(?)"); binds.push(wh); }
      if (ws && ws.toUpperCase()!=="ALL") { where.push("ws_code=?"); binds.push(ws); }
      if (pc) { where.push("UPPER(prod_code) LIKE UPPER(?)"); binds.push(`%${pc}%`); }
      if (pn) { where.push("UPPER(prod_name) LIKE UPPER(?)"); binds.push(`%${pn}%`); }
      if (bt) { where.push("UPPER(batch_no) LIKE UPPER(?)"); binds.push(`%${bt}%`); }
      if (dt) { where.push("date=?"); binds.push(normSalesDate(dt).iso || dt); }
      const wsSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const total = Number((await env.DB.prepare(`SELECT COUNT(*) AS total FROM dep_stock_status ${wsSql}`).bind(...binds).first())?.total || 0);
      const { results } = await env.DB.prepare(`SELECT ws_code AS "Ws.",wh AS "Wh",prod_code AS "Prod. Code",batch_no AS "Batch",prod_name AS "Prod. Name",packs_per_box AS "Packs per Box",ret_prod AS "Ret. Prod.",sales_qty AS "Sales",stock_out_trans AS "Stock-out Trans.",ws_stock AS "Ws. Stock",box_qty AS "Box",pack_qty AS "Pack",total_pack_num AS "Total Pack Num.",avail_qty AS "Avail Qty.",disuse_qty AS "Disuse Qty.",date AS "Date",updated_at FROM dep_stock_status ${wsSql} ORDER BY date DESC, ws_code ASC, prod_code ASC, id ASC LIMIT ? OFFSET ?`).bind(...binds, limit, offset).all();
      const rows = results || [];
      return jsonWithCors({ ok:true, success:true, total, count:rows.length, offset, limit, nextOffset:offset+rows.length, hasMore:offset+rows.length<total, rows }, 200, getCacheHeader(url, 30));
    } catch (e) { return jsonWithCors({ ok:false, success:false, error:e.message }, 500); }
  }

  return null;
}