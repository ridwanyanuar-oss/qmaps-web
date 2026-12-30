
import { jsonWithCors, isAuthorizedAdmin, normKey, normSalesDate } from "../utils.js";
import { ensureProgramDetailTable, syncRealizationFromProgramDetail } from "../db.js";

export async function handleProgramDetail(request, env, url, p, m) {
  const isPdSync = p === "/api/sync/program_detail" || p === "/api/sync/program-detail";
  const isPdApi = p === "/api/program_detail" || p === "/api/program-detail";
  const isPdItem = p.startsWith("/api/program_detail/") || p.startsWith("/api/program-detail/");

  if (isPdSync && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureProgramDetailTable(env);
      const b = await request.json(), hs = Array.isArray(b.headers)?b.headers:[], rows = Array.isArray(b.rows)?b.rows:[];
      const stmt = env.DB.prepare(`INSERT OR REPLACE INTO program_detail (uniq_id,tanggal,amo,wh,reg,salesman,program,reward,cust_id,cust_name,raw_json) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
      if (hs.length) await stmt.bind("__META_HEADERS__","","","","","","","","","",JSON.stringify(hs)).run();
      let inserted = 0;
      for (let i = 0; i < rows.length; i += 100) {
        const batch = rows.slice(i, i + 100).map(r => stmt.bind(String(r.uniq_id||""),String(r.tanggal||""),normKey(r.amo),normKey(r.wh),normKey(r.reg),normKey(r.salesman),normKey(r.program),normKey(r.reward),String(r.cust_id||"").trim(),normKey(r.cust_name),JSON.stringify(Array.isArray(r.rawRow)?r.rawRow:[])));
        await env.DB.batch(batch);
        inserted += batch.length;
      }
      let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
      return jsonWithCors({ ok:true, success:true, inserted, realizationSync });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if (isPdApi && m === "GET") {
    try {
      await ensureProgramDetailTable(env);
      const q = url.searchParams, conds = ["uniq_id != '__META_HEADERS__'"], params = [];
      [["amo","amo"],["wh","wh"],["reg","region"],["program","program"],["reward","reward"]].forEach(([c,k]) => { const v = (q.get(k)||"ALL").trim().toUpperCase(); if (v !== "ALL") { conds.push(`UPPER(${c})=?`); params.push(v); } });
      [["tanggal >=","dateFrom"],["tanggal <=","dateTo"]].forEach(([op,k]) => { const v = (q.get(k)||"").trim(); if (v) { conds.push(`${op}?`); params.push(v); } });
      [["salesman","salesMan"],["cust_id","custId"],["cust_name","custName"]].forEach(([c,k]) => { const v = (q.get(k)||"").trim().toUpperCase(); if (v) { conds.push(`UPPER(${c}) LIKE ?`); params.push(`%${v}%`); } });
      const off = Math.max(0, parseInt(q.get("offset")||"0",10)||0), lim = Math.min(5000, Math.max(1, parseInt(q.get("limit")||"5000",10)||5000)), wSql = "WHERE " + conds.join(" AND ");
      const mr = await env.DB.prepare("SELECT raw_json FROM program_detail WHERE uniq_id='__META_HEADERS__'").first(), headers = mr?.raw_json ? JSON.parse(mr.raw_json) : [];
      const totalMatched = Number((await env.DB.prepare(`SELECT COUNT(*) as total FROM program_detail ${wSql}`).bind(...params).first())?.total || 0);
      const dRes = await env.DB.prepare(`SELECT uniq_id, raw_json FROM program_detail ${wSql} ORDER BY tanggal DESC, amo ASC, wh ASC, reg ASC LIMIT ? OFFSET ?`).bind(...params, lim, off).all();
      const uniqIds = [], rows = (dRes.results||[]).map(it => { uniqIds.push(it.uniq_id); try { return JSON.parse(it.raw_json||"[]"); } catch (_) { return []; } });
      let filterOptions = null;
      if (off === 0) {
        const [a,w,r,pr,rw] = await Promise.all(["amo","wh","reg","program","reward"].map(c => env.DB.prepare(`SELECT DISTINCT ${c} FROM program_detail WHERE ${c}!='' AND uniq_id!='__META_HEADERS__' ORDER BY ${c}`).all()));
        filterOptions = { amo:(a.results||[]).map(x=>x.amo), wh:(w.results||[]).map(x=>x.wh), region:(r.results||[]).map(x=>x.reg), program:(pr.results||[]).map(x=>x.program), reward:(rw.results||[]).map(x=>x.reward) };
      }
      return jsonWithCors({ ok:true, success:true, headers, uniqIds, rows, totalMatched, offset:off, nextOffset:off+rows.length, hasMore:off+rows.length<totalMatched, filterOptions });
    } catch (e) { return jsonWithCors({ ok:false, success:false, headers:[], uniqIds:[], rows:[], totalMatched:0, hasMore:false, warning:e.message }, 500); }
  }

  if (isPdItem && m === "PUT") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureProgramDetailTable(env);
      const uid = decodeURIComponent(p.replace(/^\/api\/(program_detail|program-detail)\//, "")).trim();
      if (!uid || uid === "__META_HEADERS__") return jsonWithCors({ ok:false, success:false, message:"uniq_id tidak valid." }, 400);
      if (!await env.DB.prepare("SELECT uniq_id FROM program_detail WHERE uniq_id=?").bind(uid).first()) return jsonWithCors({ ok:false, success:false, message:"Data tidak ditemukan." }, 404);
      const b = await request.json(), hs = Array.isArray(b.headers)?b.headers:[], rawRow = Array.isArray(b.rawRow)?b.rawRow:[];
      const nh = h => String(h||"").toUpperCase().replace(/[^A-Z0-9]/g,""), fv = cs => { const i = hs.findIndex(h => cs.includes(nh(h))); return i !== -1 ? String(rawRow[i]??"").trim() : ""; };
      await env.DB.prepare(`UPDATE program_detail SET tanggal=COALESCE(NULLIF(?,''),tanggal),amo=COALESCE(NULLIF(?,''),amo),wh=COALESCE(NULLIF(?,''),wh),reg=COALESCE(NULLIF(?,''),reg),salesman=COALESCE(NULLIF(?,''),salesman),program=COALESCE(NULLIF(?,''),program),reward=COALESCE(NULLIF(?,''),reward),cust_id=COALESCE(NULLIF(?,''),cust_id),cust_name=COALESCE(NULLIF(?,''),cust_name),raw_json=? WHERE uniq_id=?`)
        .bind(normSalesDate(fv(["TANGGAL","DATE","SALESDATE"])).iso,fv(["AMO"]).toUpperCase(),fv(["WH","WAREHOUSE"]).toUpperCase(),fv(["REGION","REG"]).toUpperCase(),fv(["USERNAME","SALESMAN","NAMASR","NIK"]).toUpperCase(),fv(["PROGRAMNAME","PROGRAM"]).toUpperCase(),fv(["GIMMICKNAME","REWARD","LOYALTY"]).toUpperCase(),fv(["CUSTOMER","CUSTID","CUSTOMERCODE"]),fv(["COMPANY","CUSTNAME","CUSTOMERNAME"]).toUpperCase(),JSON.stringify(rawRow),uid).run();
      let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
      return jsonWithCors({ ok:true, success:true, uniq_id:uid, realizationSync });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  return null;
}
