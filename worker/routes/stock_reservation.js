import { jsonWithCors, isAuthorizedAdmin, normKey, toSalesNumber } from "../utils.js";
import { ensureStockReservationTable, ensureDepStockWeeklyTable, ensureProgramDetailTable, getProgramDetailQtyColIndex, syncRealizationFromProgramDetail } from "../db.js";

export async function handleStockReservation(request, env, url, p, m) {
  const isSrSync = p === "/api/sync/stock_reservation" || p === "/api/sync/stock-reservation";
  const isSrApi = p === "/api/stock_reservation" || p === "/api/stock-reservation";
  const isSrItem = p.startsWith("/api/stock_reservation/") || p.startsWith("/api/stock-reservation/");

  if (isSrSync && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureStockReservationTable(env);
      const b = await request.json(), rows = Array.isArray(b.rows)?b.rows:[];
      if (b.replace_all === true && rows.length) await env.DB.prepare("DELETE FROM stock_reservation").run();
      const stmt = env.DB.prepare(`INSERT INTO stock_reservation (amo,wh,program_name,gimmick_name,reservation,open_stock,realization_total,remaining_budget,gap_input,status,balance,input_status,expired_date,last_week_update,reservation_date,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`);
      let inserted = 0;
      for (let i = 0; i < rows.length; i += 100) {
        const batch = rows.slice(i, i + 100).map(r => stmt.bind(String(r.amo??r.Amo??"").trim(),String(r.wh??r.Wh??"").trim(),String(r.program_name??r["Program Name"]??"").trim(),String(r.gimmick_name??r["Gimmick Name"]??"").trim(),toSalesNumber(r.reservation??r.Resevation??r.Reservation??0),toSalesNumber(r.open_stock??r["Open Stock"]??0),toSalesNumber(r.realization_total??r["Realization Total"]??0),toSalesNumber(r.remaining_budget??r["Remaining Budget"]??0),toSalesNumber(r.gap_input??r["Gap Input"]??0),String(r.status??r.Status??"").trim(),String(r.balance??r.Balance??"").trim(),String(r.input_status??r["Input Status"]??"").trim(),String(r.expired_date??r["Expired Date"]??"").trim(),toSalesNumber(r.last_week_update??r["Last Week Update"]??0),String(r.reservation_date??r["Reservation Date"]??"").trim()));
        if (batch.length) { await env.DB.batch(batch); inserted += batch.length; }
      }
      let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
      return jsonWithCors({ ok:true, success:true, inserted, realizationSync });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if (isSrApi && m === "GET") {
    try {
      await ensureStockReservationTable(env); await ensureDepStockWeeklyTable(env); await ensureProgramDetailTable(env);
      const qtyIdx = await getProgramDetailQtyColIndex(env);
      const [srRes, wkRes, pdRes] = await Promise.all([
        env.DB.prepare("SELECT * FROM stock_reservation ORDER BY id ASC").all(),
        env.DB.prepare("SELECT wh,program_name,gimmick_name,week,open_stock,date,id FROM dep_stock_weekly").all(),
        env.DB.prepare("SELECT wh,program,reward,raw_json FROM program_detail WHERE uniq_id!='__META_HEADERS__'").all()
      ]);
      const wkMap = new Map(), realMap = new Map();
      for (const w of wkRes.results||[]) {
        const k = `${normKey(w.wh)}||${normKey(w.program_name)}||${normKey(w.gimmick_name)}`, wn = toSalesNumber(w.week), cur = wkMap.get(k);
        if (!cur || wn > cur.maxWeek || (wn === cur.maxWeek && (String(w.date||"") > cur.date || (String(w.date||"") === cur.date && Number(w.id||0) > cur.id))))
          wkMap.set(k, { maxWeek:wn, openStock:toSalesNumber(w.open_stock), date:String(w.date||""), id:Number(w.id||0) });
      }
      for (const pd of pdRes.results||[]) {
        const k = `${normKey(pd.wh)}||${normKey(pd.program)}||${normKey(pd.reward)}`;
        let q = 0; try { q = toSalesNumber(JSON.parse(pd.raw_json||"[]")[qtyIdx]); } catch (_) {}
        if (q) realMap.set(k, (realMap.get(k)||0)+q);
      }
      const rows = (srRes.results||[]).map(s => {
        const k = `${normKey(s.wh)}||${normKey(s.program_name)}||${normKey(s.gimmick_name)}`, wi = wkMap.get(k);
        const resv = toSalesNumber(s.reservation), op = wi?wi.openStock:0, rl = realMap.has(k)?toSalesNumber(realMap.get(k)):0, rem = resv-rl, gap = resv-(op+rl);
        return { ...s, open_stock:op, realization_total:rl, remaining_budget:rem, gap_input:gap, status:rem>0?"Available":"Out Of Stock", balance:gap===0?"Match":"Need Balance", input_status:gap===0?"Match":gap>0?"Less Input":"Over Input", last_week_update:wi?wi.maxWeek:0 };
      });
      return jsonWithCors({ ok:true, success:true, rows });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if ((isSrApi && m === "POST") || (isSrItem && m === "PUT")) {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureStockReservationTable(env);
      const r = await request.json();
      const vals = [String(r.amo??"").trim(),String(r.wh??"").trim(),String(r.program_name??"").trim(),String(r.gimmick_name??"").trim(),toSalesNumber(r.reservation),toSalesNumber(r.open_stock),toSalesNumber(r.realization_total),toSalesNumber(r.remaining_budget),toSalesNumber(r.gap_input),String(r.status??"").trim(),String(r.balance??"").trim(),String(r.input_status??"").trim(),String(r.expired_date??"").trim(),toSalesNumber(r.last_week_update),String(r.reservation_date??"").trim()];
      let id = null;
      if (m === "POST") id = (await env.DB.prepare(`INSERT INTO stock_reservation (amo,wh,program_name,gimmick_name,reservation,open_stock,realization_total,remaining_budget,gap_input,status,balance,input_status,expired_date,last_week_update,reservation_date,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`).bind(...vals).run()).meta?.last_row_id || null;
      else {
        id = Number(p.replace(/^\/api\/(stock_reservation|stock-reservation)\//, "").trim());
        if (!id) return jsonWithCors({ ok:false, success:false, message:"ID tidak valid." }, 400);
        await env.DB.prepare(`UPDATE stock_reservation SET amo=?,wh=?,program_name=?,gimmick_name=?,reservation=?,open_stock=?,realization_total=?,remaining_budget=?,gap_input=?,status=?,balance=?,input_status=?,expired_date=?,last_week_update=?,reservation_date=?,updated_at=datetime('now') WHERE id=?`).bind(...vals, id).run();
      }
      let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
      return jsonWithCors({ ok:true, success:true, id, realizationSync });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if (isSrItem && m === "DELETE") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureStockReservationTable(env);
      const id = Number(p.replace(/^\/api\/(stock_reservation|stock-reservation)\//, "").trim());
      if (!id) return jsonWithCors({ ok:false, success:false, message:"ID tidak valid." }, 400);
      const res = await env.DB.prepare("DELETE FROM stock_reservation WHERE id=?").bind(id).run();
      if (!res.meta?.changes) return jsonWithCors({ ok:false, success:false, message:"Data tidak ditemukan." }, 404);
      let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
      return jsonWithCors({ ok:true, success:true, deleted:res.meta.changes, id, realizationSync });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  return null;
}