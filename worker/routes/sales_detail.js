import { CORS_HEADERS, jsonWithCors, getCacheHeader, isAuthorizedAdmin, normalizeSalesRowObj, buildNormalizedKeyMap, pickSalesField, normSalesDate, toSalesNumber, getCurrentYmWita, getCutoffYmWita } from "../utils.js";
import { ensureProductsTable, ensureSalesDetailTable, ensureSalesL3mSummaryTable, rebuildSalesL3mSummary } from "../db.js";
import { archiveSalesMonthToR2, archiveOneOldSalesMonthToR2 } from "../r2.js";

const BIO_KEYS = ["TSPM","PARTNER","ESSE_FAM","JUARA_FAM","OTHER_TSPM","WIN_FAM","CLIMAX_FAM","OTHER_PARTNER"];

async function buildL3mBioFromD1AndR2(env, mode = "sr") {
  await ensureProductsTable(env); await ensureSalesDetailTable(env);
  const curYm = getCurrentYmWita(), [cy, cm] = curYm.split("-").map(Number);
  const yms = [3, 2, 1].map(i => { const d = new Date(Date.UTC(cy, cm - 1 - i, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; });
  const { results: prods } = await env.DB.prepare("SELECT prod_code, stick, factory, fam FROM product_detail").all();
  const pMap = new Map((prods || []).map(p => [String(p.prod_code || "").trim().toUpperCase(), { stick: toSalesNumber(p.stick), fac: String(p.factory || "").trim().toUpperCase(), fam: String(p.fam || "").trim().toUpperCase() }]));
  const acc = new Map(), okYms = [], isOut = mode === "outlet";
  const addBio = (id, meta, pm, bio) => {
    const k = String(id || "").trim().toUpperCase(); if (!k || !bio) return;
    if (!acc.has(k)) acc.set(k, { ...meta, TSPM:0, PARTNER:0, ESSE_FAM:0, JUARA_FAM:0, OTHER_TSPM:0, WIN_FAM:0, CLIMAX_FAM:0, OTHER_PARTNER:0 });
    const o = acc.get(k), isP = pm.fac.includes("PARTNER") || pm.fam.includes("OTHER PARTNER");
    if (isP) o.PARTNER += bio; else o.TSPM += bio;
    if (pm.fam.includes("ESSE")) o.ESSE_FAM += bio;
    else if (pm.fam.includes("JUARA")) o.JUARA_FAM += bio;
    else if (pm.fam.includes("WIN")) o.WIN_FAM += bio;
    else if (pm.fam.includes("CLIMAX")) o.CLIMAX_FAM += bio;
    else if (isP) o.OTHER_PARTNER += bio;
    else o.OTHER_TSPM += bio;
  };
  for (const ym of yms) {
    let used = false;
    if (env?.ARCHIVE_BUCKET) {
      try {
        const obj = await env.ARCHIVE_BUCKET.get(`archives/sales_detail/${ym}.json`);
        if (obj) {
          const j = await obj.json(), arr = Array.isArray(j) ? j : (j?.rows || j?.data || []);
          for (const s of arr) {
            const qty = toSalesNumber(s.sales_qty ?? s["Sales Qty."] ?? s.qty); if (qty <= 0) continue;
            const code = String(s.prod_code ?? s["Prod. Code"] ?? "").trim().toUpperCase();
            const pm = pMap.get(code) || { stick: toSalesNumber(s.stick ?? s["Stick"]), fac: String(s.FACTORY ?? s.factory ?? "").trim().toUpperCase(), fam: String(s.FAM ?? s.fam ?? "").trim().toUpperCase() };
            const bio = (qty * pm.stick) / 10000;
            if (isOut) {
              const cc = String(s.customer_code ?? s["Customer Code"] ?? "").trim();
              addBio(cc, { customer_code: cc }, pm, bio);
            } else {
              const nik = String(s.sales_man ?? s["Sales Man"] ?? "").trim(), nm = String(s.sales_man_name ?? s["Sales Man Name"] ?? "").trim(), reg = String(s.region ?? s["Region"] ?? "").trim();
              addBio(nik || nm || reg, { nik, name: nm, region: reg }, pm, bio);
            }
          }
          if (arr.length) { used = true; okYms.push(ym); }
        }
      } catch (_) {}
    }
    if (!used) {
      const sql = isOut
        ? `SELECT TRIM(customer_code) AS cust, UPPER(TRIM(prod_code)) AS prod, SUM(COALESCE(sales_qty,0)) AS qty FROM sales_detail WHERE sales_ym=? AND customer_code!='' GROUP BY cust, prod`
        : `SELECT TRIM(sales_man) AS nik, TRIM(sales_man_name) AS nm, TRIM(region) AS reg, UPPER(TRIM(prod_code)) AS prod, SUM(COALESCE(sales_qty,0)) AS qty FROM sales_detail WHERE sales_ym=? GROUP BY nik, nm, reg, prod`;
      const { results } = await env.DB.prepare(sql).bind(ym).all();
      if (results?.length) {
        okYms.push(ym);
        for (const r of results) {
          const pm = pMap.get(r.prod) || { stick: 0, fac: "", fam: "" }, bio = (toSalesNumber(r.qty) * pm.stick) / 10000;
          if (isOut) addBio(r.cust, { customer_code: r.cust }, pm, bio);
          else addBio(r.nik || r.nm || r.reg, { nik: r.nik, name: r.nm, region: r.reg }, pm, bio);
        }
      }
    }
  }
  const div = okYms.length || 1;
  const rows = [...acc.values()].map(o => { BIO_KEYS.forEach(k => { o[k] = Math.round((o[k] / div) * 100) / 100; }); return o; });
  return { ok: true, success: true, l3mMonths: okYms, window_label: okYms.length ? `${okYms[0]} s/d ${okYms[okYms.length - 1]} (÷${div})` : "-", rows };
}

export async function handleSalesDetail(request, env, url, p, m) {
  const isSalesSync = p === "/api/sync/sales_detail" || p === "/api/sync/sales-detail";
  const isL3mRebuild = p === "/api/sales_detail/rebuild_l3m_summary" || p === "/api/sales_detail/rebuild-l3m-summary";
  const isL3mGet = p === "/api/sales_detail/l3m_summary" || p === "/api/sales_detail/l3m-summary";
  const isL3mBySr = p === "/api/sales_detail/l3m_by_sr" || p === "/api/sales_detail/l3m-by-sr";
  const isL3mByOutlet = p === "/api/sales_detail/l3m_by_outlet" || p === "/api/sales_detail/l3m-by-outlet";
  const isSalesApi = p === "/api/sales_detail" || p === "/api/sales-detail";

  if ((isL3mBySr || isL3mByOutlet) && m === "GET") {
    try { return jsonWithCors(await buildL3mBioFromD1AndR2(env, isL3mByOutlet ? "outlet" : "sr"), 200, getCacheHeader(url, 300)); }
    catch (e) { return jsonWithCors({ ok: false, success: false, message: e.message }, 500); }
  }

  if (isSalesSync && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureSalesDetailTable(env);
      const body = await request.json(), rows = Array.isArray(body.rows) ? body.rows : [];
      const rYm = String(body.replace_ym||"").trim(), rRng = Array.isArray(body.replace_range) ? body.replace_range : null;
      const doPost = async () => {
        let l3mRebuild = null, r2Archive = null;
        if (body.skip_l3m_rebuild !== true) try { l3mRebuild = await rebuildSalesL3mSummary(env); } catch (_) {}
        if (body.skip_r2_archive !== true) try { r2Archive = await archiveOneOldSalesMonthToR2(env, 4); } catch (_) {}
        return { l3mRebuild, r2Archive };
      };
      if (!rows.length) {
        if (rYm) await env.DB.prepare("DELETE FROM sales_detail WHERE sales_ym=?").bind(rYm).run();
        else if (rRng?.length === 2 && rRng[0] && rRng[1]) await env.DB.prepare("DELETE FROM sales_detail WHERE sales_date>=? AND sales_date<=?").bind(String(rRng[0]).trim(), String(rRng[1]).trim()).run();
        return jsonWithCors({ ok:true, success:true, inserted:0, valid_rows:0, ...await doPost() });
      }
      const prep = rows.map(raw => {
        const r = normalizeSalesRowObj(raw), nm = buildNormalizedKeyMap(r), dt = normSalesDate(pickSalesField(r, nm, ["Sales Date","sales_date","Date"]));
        const f = (...ks) => String(pickSalesField(r, nm, ks)).trim();
        return [f("No","row_no","No."),f("Org. Code","org_code"),f("Org. Name","org_name"),f("From W/H","from_wh","From WH"),f("Ws. Name","ws_name","WH","Warehouse"),f("Region","region","REG"),f("Sales Man","sales_man","Salesman"),f("Sales Man Name","sales_man_name"),dt.iso,dt.ym,f("Sales Time","sales_time"),f("Customer Code","customer_code","Cust Code"),f("Customer Name","customer_name","Company"),f("Channel(High)","channel_high"),f("Channel(Mid)","channel_mid","CH"),f("Channel(Low)","channel_low"),f("Prod. Code","prod_code","Product Code"),f("Batch No.","batch_no","Batch No"),f("Prod. Name","prod_name","Brand"),f("Virtual Customer","virtual_customer"),f("Virtual Customer Name","virtual_customer_name"),f("Remark","remark"),toSalesNumber(pickSalesField(r,nm,["Sales Qty.","sales_qty","Sales Qty"],0)),toSalesNumber(pickSalesField(r,nm,["Sales Price","sales_price"],0))];
      });
      const validRows = prep.filter(a => a[16] || a[8] || a[11]).length;
      if (!validRows) return jsonWithCors({ ok:false, success:false, error:"Semua baris terbaca kosong." }, 400);
      if (rYm) await env.DB.prepare("DELETE FROM sales_detail WHERE sales_ym=?").bind(rYm).run();
      else if (rRng?.length === 2 && rRng[0] && rRng[1]) await env.DB.prepare("DELETE FROM sales_detail WHERE sales_date>=? AND sales_date<=?").bind(String(rRng[0]).trim(), String(rRng[1]).trim()).run();
      const stmt = env.DB.prepare(`INSERT INTO sales_detail (row_no,org_code,org_name,from_wh,ws_name,region,sales_man,sales_man_name,sales_date,sales_ym,sales_time,customer_code,customer_name,channel_high,channel_mid,channel_low,prod_code,batch_no,prod_name,virtual_customer,virtual_customer_name,remark,sales_qty,sales_price) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
      for (let i = 0; i < prep.length; i += 100) await env.DB.batch(prep.slice(i, i + 100).map(v => stmt.bind(...v)));
      return jsonWithCors({ ok:true, success:true, inserted:prep.length, valid_rows:validRows, ...await doPost() });
    } catch (e) { return jsonWithCors({ ok:false, success:false, error:e.message }, 500); }
  }

  if (isL3mRebuild && m === "POST") {
    try { if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401); return jsonWithCors({ ok:true, success:true, ...await rebuildSalesL3mSummary(env) }); }
    catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if (isL3mGet && m === "GET") {
    try {
      await ensureSalesL3mSummaryTable(env);
      let { results } = await env.DB.prepare(`SELECT customer_code,total_dates_l3m,total_vol_l3m,l3m_months_json,window_label,updated_at FROM sales_l3m_summary`).all();
      if (!results?.length) { await rebuildSalesL3mSummary(env); ({ results } = await env.DB.prepare(`SELECT customer_code,total_dates_l3m,total_vol_l3m,l3m_months_json,window_label,updated_at FROM sales_l3m_summary`).all()); }
      const f = results?.[0] || {}; let l3mMonths = []; try { l3mMonths = JSON.parse(f.l3m_months_json || "[]"); } catch (_) {}
      return jsonWithCors({ ok:true, success:true, cached:true, l3mMonths, windowLabel:f.window_label||"", updatedAt:f.updated_at||null, rows:(results||[]).map(r => ({ customer_code:r.customer_code, total_dates_l3m:r.total_dates_l3m, total_vol_l3m:r.total_vol_l3m })) }, 200, getCacheHeader(url, 60));
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if (isSalesApi && m === "GET") {
    try {
      await ensureProductsTable(env); await ensureSalesDetailTable(env);
      const q = url.searchParams, mp = (q.get("months")||q.get("ym")||"").trim(), df = (q.get("date_from")||q.get("dateFrom")||"").trim(), dt = (q.get("date_to")||q.get("dateTo")||"").trim();
      const ws = (q.get("ws_name")||q.get("wh")||"").trim(), reg = (q.get("region")||"").trim(), ch = (q.get("ch")||"").trim().toUpperCase(), sm = (q.get("sales_man")||q.get("salesMan")||"").trim();
      const limit = Math.min(Math.max(Number(q.get("limit")||2000), 1), 10000), offset = Math.max(Number(q.get("offset")||0), 0), incTot = offset === 0 || q.get("include_total") === "1";
      const where = [], binds = [];
      if (mp) { const ml = mp.split(",").map(x=>x.trim()).filter(Boolean); if (ml.length) { where.push(`s.sales_ym IN (${ml.map(()=>"?").join(",")})`); binds.push(...ml); } }
      if (df) { where.push("s.sales_date>=?"); binds.push(df); } if (dt) { where.push("s.sales_date<=?"); binds.push(dt); }
      if (ws && ws.toUpperCase()!=="ALL") { where.push("s.ws_name=?"); binds.push(ws); } if (reg && reg.toUpperCase()!=="ALL") { where.push("s.region=?"); binds.push(reg); }
      if (ch==="WS") where.push("LOWER(TRIM(COALESCE(s.channel_mid,'')))='wholesaler'"); else if (ch==="NON WS") where.push("LOWER(TRIM(COALESCE(s.channel_mid,'')))!='wholesaler'");
      if (sm) { where.push("(s.sales_man LIKE ? OR UPPER(s.sales_man_name) LIKE UPPER(?))"); binds.push(`%${sm}%`,`%${sm}%`); }
      const wsSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const cRes = incTot ? await env.DB.prepare(`SELECT COUNT(*) AS total FROM sales_detail s ${wsSql}`).bind(...binds).first() : null;
      const dRes = await env.DB.prepare(`SELECT s.row_no AS "No",s.org_code AS "Org. Code",s.org_name AS "Org. Name",s.from_wh AS "From W/H",s.ws_name AS "Ws. Name",s.region AS "Region",s.sales_man AS "Sales Man",s.sales_man_name AS "Sales Man Name",s.sales_date AS "Sales Date",s.sales_time AS "Sales Time",s.customer_code AS "Customer Code",s.customer_name AS "Customer Name",s.channel_high AS "Channel(High)",s.channel_mid AS "Channel(Mid)",s.channel_low AS "Channel(Low)",CASE WHEN LOWER(TRIM(COALESCE(s.channel_mid,'')))='wholesaler' THEN 'WS' ELSE 'NON WS' END AS "CH",s.prod_code AS "Prod. Code",s.batch_no AS "Batch No.",s.prod_name AS "Prod. Name",COALESCE(NULLIF(TRIM(p.prod_name),''),s.prod_name,'') AS "Brand",COALESCE(p.factory,'') AS "FACTORY",COALESCE(p.fam,'') AS "FAM",s.virtual_customer AS "Virtual Customer",s.virtual_customer_name AS "Virtual Customer Name",s.remark AS "Remark",s.sales_qty AS "Sales Qty.",CAST(COALESCE(NULLIF(TRIM(p.stick),''),0) AS REAL) AS "Stick",(s.sales_qty*CAST(COALESCE(NULLIF(TRIM(p.stick),''),0) AS REAL))/10000.0 AS "BIO",s.sales_price AS "Sales Price" FROM sales_detail s LEFT JOIN product_detail p ON UPPER(TRIM(s.prod_code))=UPPER(TRIM(p.prod_code)) ${wsSql} ORDER BY s.sales_date DESC, s.id DESC LIMIT ? OFFSET ?`).bind(...binds, limit, offset).all();
      const rows = dRes.results || [], total = cRes ? Number(cRes.total || 0) : null;
      return jsonWithCors({ ok:true, success:true, total, count:rows.length, offset, limit, nextOffset:offset+rows.length, hasMore:total!==null?(offset+rows.length<total):(rows.length===limit), rows });
    } catch (e) { return jsonWithCors({ ok:false, success:false, error:e.message }, 500); }
  }

  if (p === "/api/sales_detail/archives" && m === "GET") {
    try {
      if (!env?.ARCHIVE_BUCKET) return jsonWithCors({ ok:false, message:"Binding R2 belum terhubung." }, 500);
      const list = await env.ARCHIVE_BUCKET.list({ prefix:"archives/sales_detail/" });
      return jsonWithCors({ ok:true, cutoffYm:getCutoffYmWita(4), files:(list.objects||[]).map(o => ({ key:o.key, ym:o.key.replace(/^archives\/sales_detail\//,"").replace(/\.json$/,""), sizeBytes:o.size, uploadedAt:o.uploaded })) });
    } catch (e) { return jsonWithCors({ ok:false, message:e.message }, 500); }
  }

  if (p === "/api/sales_detail/archive" && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, message:"Unauthorized" }, 401);
      const b = await request.json().catch(()=>({})), ym = String(b.ym||"").trim();
      const res = ym ? await archiveSalesMonthToR2(env, ym, b.delete_after_archive===true) : await archiveOneOldSalesMonthToR2(env, Number(b.keep_months||4));
      return jsonWithCors(res, res.ok?200:500);
    } catch (e) { return jsonWithCors({ ok:false, message:e.message }, 500); }
  }

  if (p.startsWith("/api/sales_detail/archive/") && m === "GET") {
    try {
      if (!env?.ARCHIVE_BUCKET) return jsonWithCors({ ok:false, message:"Binding R2 belum terhubung." }, 500);
      const ym = p.replace("/api/sales_detail/archive/","").trim();
      if (!/^\d{4}-\d{2}$/.test(ym)) return jsonWithCors({ ok:false, message:"Format ym harus YYYY-MM." }, 400);
      const obj = await env.ARCHIVE_BUCKET.get(`archives/sales_detail/${ym}.json`);
      if (!obj) return jsonWithCors({ ok:false, message:`Arsip ${ym} tidak ditemukan.` }, 404);
      return new Response(obj.body, { status:200, headers:{ ...CORS_HEADERS, "Content-Type":"application/json" } });
    } catch (e) { return jsonWithCors({ ok:false, message:e.message }, 500); }
  }

  return null;
}