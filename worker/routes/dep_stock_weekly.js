import { jsonWithCors, isAuthorizedAdmin, normKey, normSalesDate, getIsoWeekFromDate, toSalesNumber } from "../utils.js";
import { ensureDepStockWeeklyTable, ensureDepStockDailyTable, ensureProgramDetailTable, ensureStockReservationTable, getProgramDetailQtyColIndex, syncRealizationFromProgramDetail } from "../db.js";

export async function handleDepStockWeekly(request, env, url, p, m) {
  const isDswSync = p === "/api/sync/dep_stock_weekly" || p === "/api/sync/dep-stock-weekly";
  const isDswApi = p === "/api/dep_stock_weekly" || p === "/api/dep-stock-weekly";
  const isDswItem = p.startsWith("/api/dep_stock_weekly/") || p.startsWith("/api/dep-stock-weekly/");

  if (isDswSync && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureDepStockWeeklyTable(env);
      const b = await request.json(), rows = Array.isArray(b.rows)?b.rows:[];
      if (b.replace_all === true && rows.length) await env.DB.prepare("DELETE FROM dep_stock_weekly").run();
      const stmt = env.DB.prepare(`INSERT INTO dep_stock_weekly (date,ym,week,amo,wh,program_name,gimmick_name,open_stock,weekly_request,stock_opname,weekly_realization,weekly_remaining,weekly_return,weekly_gap,closing_stock,status,balance,input_status,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`);
      let inserted = 0;
      for (let i = 0; i < rows.length; i += 100) {
        const batch = rows.slice(i, i + 100).map(r => { const dt = normSalesDate(r.date??r.DATE??r.Date??""); return stmt.bind(dt.iso,dt.ym,String(r.week??r.Week??"").trim(),String(r.amo??r.Amo??"").trim(),String(r.wh??r.Wh??"").trim(),String(r.program_name??r["Program Name"]??"").trim(),String(r.gimmick_name??r["Gimmick Name"]??"").trim(),toSalesNumber(r.open_stock??r["Open Stock"]??0),toSalesNumber(r.weekly_request??r["Weekly Request"]??0),toSalesNumber(r.stock_opname??r["Stock Opname"]??0),toSalesNumber(r.weekly_realization??r["Weekly Realization"]??0),toSalesNumber(r.weekly_remaining??r["Weekly Remaining"]??0),toSalesNumber(r.weekly_return??r["Weekly Return"]??0),toSalesNumber(r.weekly_gap??r["Weekly Gap"]??0),toSalesNumber(r.closing_stock??r["Closing Stock"]??0),String(r.status??r.Status??"").trim(),String(r.balance??r.Balance??"").trim(),String(r.input_status??r["Input Status"]??"").trim()); });
        if (batch.length) { await env.DB.batch(batch); inserted += batch.length; }
      }
      let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
      return jsonWithCors({ ok:true, success:true, inserted, realizationSync });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if (isDswApi && m === "GET") {
    try {
      await ensureDepStockWeeklyTable(env); await ensureDepStockDailyTable(env); await ensureProgramDetailTable(env);
      const qtyIdx = await getProgramDetailQtyColIndex(env);
      const [wRes, dRes, pRes] = await Promise.all([
        env.DB.prepare("SELECT * FROM dep_stock_weekly ORDER BY CAST(COALESCE(NULLIF(TRIM(week),''),'0') AS INTEGER) DESC, wh ASC, status ASC, date DESC, id DESC LIMIT 10000").all(),
        env.DB.prepare("SELECT wh,week,program_name,gimmick_name,request,return_qty FROM dep_stock_daily").all(),
        env.DB.prepare("SELECT tanggal,wh,program,reward,raw_json FROM program_detail WHERE uniq_id!='__META_HEADERS__'").all()
      ]);
      const reqM = new Map(), retM = new Map(), realM = new Map();
      for (const d of dRes.results||[]) { const k = `${normKey(d.wh)}||${String(Number(String(d.week||"").trim())||"")}||${normKey(d.program_name)}||${normKey(d.gimmick_name)}`, rq = toSalesNumber(d.request), rt = toSalesNumber(d.return_qty); if (rq) reqM.set(k,(reqM.get(k)||0)+rq); if (rt) retM.set(k,(retM.get(k)||0)+rt); }
      for (const pd of pRes.results||[]) { const wk = getIsoWeekFromDate(pd.tanggal); if (!wk) continue; const k = `${normKey(pd.wh)}||${wk}||${normKey(pd.program)}||${normKey(pd.reward)}`; let q = 0; try { q = toSalesNumber(JSON.parse(pd.raw_json||"[]")[qtyIdx]); } catch (_) {} if (q) realM.set(k,(realM.get(k)||0)+q); }
      const rows = (wRes.results||[]).map(w => { const k = `${normKey(w.wh)}||${String(Number(String(w.week||"").trim())||"")}||${normKey(w.program_name)}||${normKey(w.gimmick_name)}`, op0 = toSalesNumber(w.open_stock), rq = reqM.get(k)||0, rt = retM.get(k)||0, rl = realM.get(k)||0, op = op0-rq+rt, rm = rq-rl, gp = rt===0?rq-(rl+rm+rt):rt-rm; return { ...w, closing_stock:toSalesNumber(w.closing_stock), weekly_request:rq, stock_opname:op, weekly_realization:rl, weekly_remaining:rm, weekly_return:rt, weekly_gap:gp, status:(op+rm)>0?"Available":"Out Of Stock", balance:gp===0?"Match":"Need Balance", input_status:gp===0?"Match":gp<0?"Less Input":"Over Input" }; });
      return jsonWithCors({ ok:true, success:true, rows });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  return null;
}
