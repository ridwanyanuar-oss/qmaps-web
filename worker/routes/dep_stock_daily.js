
import { jsonWithCors, isAuthorizedAdmin, normKey, normSalesDate, toSalesNumber } from "../utils.js";
import { ensureDepStockDailyTable, ensureDepStockWeeklyTable, ensureStockReservationTable, syncRealizationFromProgramDetail } from "../db.js";

export async function handleDepStockDaily(request, env, url, p, m) {
  const isDsdSync = p === "/api/sync/dep_stock_daily" || p === "/api/sync/dep-stock-daily";
  const isDsdApi = p === "/api/dep_stock_daily" || p === "/api/dep-stock-daily";
  const isDsdItem = p.startsWith("/api/dep_stock_daily/") || p.startsWith("/api/dep-stock-daily/");

  if (isDsdSync && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureDepStockDailyTable(env);
      const b = await request.json(), rows = Array.isArray(b.rows)?b.rows:[];
      if (b.replace_all === true && rows.length) await env.DB.prepare("DELETE FROM dep_stock_daily").run();
      const stmt = env.DB.prepare(`INSERT INTO dep_stock_daily (date,ym,week,amo,wh,region,sr_name,program_name,gimmick_name,request,realization,remaining,return_qty,gap,status,leader_name,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`);
      let inserted = 0;
      for (let i = 0; i < rows.length; i += 100) {
        const batch = rows.slice(i, i + 100).map(r => { const dt = normSalesDate(r.date??r.Date??r.DATE??""); return stmt.bind(dt.iso,dt.ym,String(r.week??r.Week??"").trim(),String(r.amo??r.Amo??"").trim(),String(r.wh??r.Wh??"").trim(),String(r.region??r.Region??"").trim(),String(r.sr_name??r["Sr Name"]??"").trim(),String(r.program_name??r["Program Name"]??"").trim(),String(r.gimmick_name??r["Gimmick Name"]??"").trim(),toSalesNumber(r.request??r.Request??0),toSalesNumber(r.realization??r.Realization??0),toSalesNumber(r.remaining??r.Remaining??0),toSalesNumber(r.return_qty??r.Return??0),toSalesNumber(r.gap??r.Gap??0),String(r.status??r.Status??"").trim(),String(r.leader_name??r["Leader Name"]??"").trim()); });
        if (batch.length) { await env.DB.batch(batch); inserted += batch.length; }
      }
      let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
      return jsonWithCors({ ok:true, success:true, inserted, realizationSync });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if (isDsdApi && m === "GET") {
    try {
      await ensureDepStockDailyTable(env);
      const { results } = await env.DB.prepare("SELECT * FROM dep_stock_daily ORDER BY date DESC, CAST(COALESCE(NULLIF(TRIM(week),''),'0') AS INTEGER) ASC, id DESC LIMIT 10000").all();
      return jsonWithCors({ ok:true, success:true, rows:results||[] });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if ((isDsdApi && m === "POST") || (isDsdItem && (m === "PUT" || m === "DELETE"))) {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureDepStockDailyTable(env); await ensureDepStockWeeklyTable(env); await ensureStockReservationTable(env);
      const idNum = m === "POST" ? 0 : Number(p.replace(/^\/api\/(dep_stock_daily|dep-stock-daily)\//, "").trim());
      if (m !== "POST" && !idNum) return jsonWithCors({ ok:false, success:false, message:"ID tidak valid." }, 400);
      if (m === "DELETE") {
        if (!await env.DB.prepare("SELECT id FROM dep_stock_daily WHERE id=?").bind(idNum).first()) return jsonWithCors({ ok:false, success:false, message:"Data tidak ditemukan." }, 404);
        await env.DB.prepare("DELETE FROM dep_stock_daily WHERE id=?").bind(idNum).run();
        let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok:true, success:true, deletedId:idNum, realizationSync });
      }
      const r = await request.json(), dt = normSalesDate(r.date??""), wk = String(r.week??"").trim(), wh = String(r.wh??"").trim(), reg = normKey(r.region), pn = String(r.program_name??"").trim(), gn = String(r.gimmick_name??"").trim();
      if (m === "POST" && (!reg || !wk || !pn || !gn)) return jsonWithCors({ ok:false, success:false, message:"Region, Week, Program Name, dan Gimmick Name wajib diisi." }, 400);
      const dup = await env.DB.prepare(`SELECT id FROM dep_stock_daily WHERE UPPER(TRIM(region))=? AND TRIM(week)=? AND UPPER(TRIM(program_name))=? AND UPPER(TRIM(gimmick_name))=? ${m==="PUT"?"AND id!=?":""} LIMIT 1`).bind(...(m==="PUT"?[reg,wk,normKey(pn),normKey(gn),idNum]:[reg,wk,normKey(pn),normKey(gn)])).first();
      if (dup) return jsonWithCors({ ok:false, success:false, message:`Data duplikat (ID #${dup.id}).` }, 409);
      const rq = toSalesNumber(r.request), rl = toSalesNumber(r.realization), rt = toSalesNumber(r.return_qty), rm = rq-rl-rt, gp = rq-(rl+rm+rt), st = gp===0?"Balance":"Unbalance";
      let id = idNum;
      if (m === "POST") id = (await env.DB.prepare(`INSERT INTO dep_stock_daily (date,ym,week,amo,wh,region,sr_name,program_name,gimmick_name,request,realization,remaining,return_qty,gap,status,leader_name,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`).bind(dt.iso,dt.ym,wk,String(r.amo??"").trim(),wh,reg,String(r.sr_name??"").trim(),pn,gn,rq,rl,rm,rt,gp,st,String(r.leader_name??"").trim()).run()).meta?.last_row_id || null;
      else await env.DB.prepare(`UPDATE dep_stock_daily SET date=?,ym=?,week=?,amo=?,wh=?,region=?,sr_name=?,program_name=?,gimmick_name=?,request=?,realization=?,remaining=?,return_qty=?,gap=?,status=?,leader_name=?,updated_at=datetime('now') WHERE id=?`).bind(dt.iso,dt.ym,wk,String(r.amo??"").trim(),wh,reg,String(r.sr_name??"").trim(),pn,gn,rq,rl,rm,rt,gp,st,String(r.leader_name??"").trim(),idNum).run();
      let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
      return jsonWithCors({ ok:true, success:true, id, realizationSync });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if (p === "/api/stock/sync-realization" && m === "POST") {
    try { if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401); return jsonWithCors({ ok:true, success:true, ...await syncRealizationFromProgramDetail(env) }); }
    catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  return null;
}
