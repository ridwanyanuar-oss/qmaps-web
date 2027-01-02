import { CORS_HEADERS, jsonWithCors, isAuthorizedAdmin, buildNormalizedKeyMap, pickSalesField, normSalesDate, toSalesNumber, getCurrentYmWita } from "../utils.js";
import { ensureCmEcTable } from "../db.js";
import { archiveCmEcMonthToR2, archiveOneOldCmEcMonthToR2 } from "../r2.js";

const NO_CACHE = { "Cache-Control":"no-store, no-cache, must-revalidate", "Pragma":"no-cache" };
const isAllowed = (req, env) => isAuthorizedAdmin(req, env) || (req.headers.get("x-admin-key") || req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "").trim() === "20210005";

export async function handleCmEc(request, env, url, p, m) {
  const isSync = p === "/api/sync/cm_ec" || p === "/api/sync/cm-ec";
  const isApi = p === "/api/cm_ec" || p === "/api/cm-ec";

  if (isSync && m === "POST") {
    try {
      if (!isAllowed(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureCmEcTable(env);
      const body = await request.json().catch(() => ({})), rows = Array.isArray(body.rows) ? body.rows : [];
      const doPost = async () => {
        let r2Archive = null;
        if (body.skip_r2_archive !== true) try { r2Archive = await archiveOneOldCmEcMonthToR2(env, 1); } catch (_) {}
        return { r2Archive };
      };
      const rDates = Array.isArray(body.replace_dates) ? [...new Set(body.replace_dates.map(d => String(d || "").trim()).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)))] : [];
      if (rDates.length) {
        for (let i = 0; i < rDates.length; i += 50) {
          const sl = rDates.slice(i, i + 50);
          await env.DB.prepare(`DELETE FROM cm_ec WHERE sales_date IN (${sl.map(() => "?").join(",")})`).bind(...sl).run();
        }
      }
      if (!rows.length) return jsonWithCors({ ok:true, success:true, inserted:0, ...await doPost() });
      const stmt = env.DB.prepare(`INSERT INTO cm_ec (sales_date,sales_ym,org_code,org_name,region_code,employee_id,employee_name,tetap_outlet,cm_tetap,ec_tetap,cm_dummy,ec_dummy,cm_total,ec_total,channel_high,channel_mid,channel_low,sales_qty,sales_price,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now')) ON CONFLICT(sales_date,org_code,region_code,employee_id,channel_high,channel_mid,channel_low) DO UPDATE SET sales_ym=excluded.sales_ym,org_name=excluded.org_name,employee_name=excluded.employee_name,tetap_outlet=excluded.tetap_outlet,cm_tetap=excluded.cm_tetap,ec_tetap=excluded.ec_tetap,cm_dummy=excluded.cm_dummy,ec_dummy=excluded.ec_dummy,cm_total=excluded.cm_total,ec_total=excluded.ec_total,sales_qty=excluded.sales_qty,sales_price=excluded.sales_price,updated_at=datetime('now')`);
      let inserted = 0;
      for (let i = 0; i < rows.length; i += 100) {
        const batch = rows.slice(i, i + 100).map(raw => {
          const r = raw && typeof raw === "object" ? raw : {}, nm = buildNormalizedKeyMap(r);
          const dt = normSalesDate(pickSalesField(r, nm, ["Sales Date","sales_date","Date"]));
          const ym = dt.ym || (dt.iso ? dt.iso.slice(0, 7) : "");
          const f = (...ks) => String(pickSalesField(r, nm, ks, "")).trim();
          const n = (...ks) => toSalesNumber(pickSalesField(r, nm, ks, 0));
          const cmT = n("CM(Tetap)(1)","CM (Tetap)(1)","CM(Tetap)","CM Tetap(1)","CM Tetap","cm_tetap");
          const ecT = n("EC(Tetap)(2)","EC (Tetap)(2)","EC(Tetap)","EC Tetap(2)","EC Tetap","ec_tetap");
          const cmD = n("CM(Dummy)(3)","CM (Dummy)(3)","CM(Dummy)","CM Dummy(3)","CM Dum(3)","CM Dummy","cm_dummy");
          const ecD = n("EC(Dummy)(4)","EC (Dummy)(4)","EC(Dummy)","EC Dummy(4)","EC Dum(4)","EC Dummy","ec_dummy");
          const cmTot = n("CM Total (1+3)","CM Total(1+3)","CM Total","cm_total") || (cmT + cmD);
          const ecTot = n("EC Total (2+4)","EC Total(2+4)","EC Total","ec_total") || (ecT + ecD);
          return stmt.bind(dt.iso,ym,f("Org. Code","org_code"),f("Org. Name","org_name"),f("Region Code","region_code","Reg","Region"),f("Employee ID","employee_id","Emp. ID","nik"),f("Employee Name","employee_name"),n("Tetap outlet","Tetap Outlet","tetap_outlet","Outlet Tetap"),cmT,ecT,cmD,ecD,cmTot,ecTot,f("Channel(High)","channel_high"),f("Channel(Mid)","channel_mid"),f("Channel(Low)","channel_low","Ch. Low"),n("Sales Qty.","Sales Qty","sales_qty","Vol Pack"),n("Sales Price","sales_price"));
        });
        if (batch.length) { const res = await env.DB.batch(batch); inserted += res.reduce((a, b) => a + (b?.meta?.changes || 0), 0); }
      }
      return jsonWithCors({ ok:true, success:true, inserted, skipped:Math.max(0, rows.length - inserted), replacedDates:rDates.length, ...await doPost() });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message, error:e.message }, 500); }
  }

  if (isApi && m === "GET") {
    try {
      await ensureCmEcTable(env);
      const q = url.searchParams, mp = (q.get("months")||q.get("ym")||"").trim(), df = (q.get("date_from")||q.get("dateFrom")||"").trim(), dt = (q.get("date_to")||q.get("dateTo")||"").trim();
      const amo = (q.get("amo")||"").trim(), wh = (q.get("ws_name")||q.get("wh")||"").trim(), reg = (q.get("region")||q.get("reg")||"").trim();
      const ch = (q.get("ch")||q.get("channel")||"").trim().toUpperCase(), sm = (q.get("sales_man")||q.get("salesMan")||"").trim();
      const limit = Math.min(Math.max(Number(q.get("limit")||10000), 1), 100000), offset = Math.max(Number(q.get("offset")||0), 0), incTot = offset === 0 || q.get("include_total") === "1";
      const where = [], binds = [];
      if (mp) { const ml = mp.split(",").map(x=>x.trim()).filter(Boolean); if (ml.length) { where.push(`c.sales_ym IN (${ml.map(()=>"?").join(",")})`); binds.push(...ml); } }
      if (df) { where.push("c.sales_date>=?"); binds.push(df); } if (dt) { where.push("c.sales_date<=?"); binds.push(dt); }
      if (amo && amo.toUpperCase()!=="ALL") { where.push("UPPER(COALESCE(NULLIF(TRIM(u.amo),''),c.org_name))=UPPER(?)"); binds.push(amo); }
      if (wh && wh.toUpperCase()!=="ALL") { where.push("UPPER(COALESCE(u.wh,''))=UPPER(?)"); binds.push(wh); }
      if (reg && reg.toUpperCase()!=="ALL") { where.push("UPPER(c.region_code)=UPPER(?)"); binds.push(reg); }
      if (ch==="WS" || ch==="WHOLESALER") where.push("LOWER(TRIM(COALESCE(c.channel_mid,'')))='wholesaler'");
      else if (ch==="NON WS" || ch==="NON_WS" || ch==="RETAIL") where.push("LOWER(TRIM(COALESCE(c.channel_mid,'')))!='wholesaler'");
      if (sm) { where.push("(c.employee_id LIKE ? OR UPPER(c.employee_name) LIKE UPPER(?))"); binds.push(`%${sm}%`,`%${sm}%`); }
      const fromSql = `FROM cm_ec c LEFT JOIN org_users u ON (UPPER(TRIM(c.region_code))=UPPER(TRIM(u.region)) OR (TRIM(c.employee_id)!='' AND TRIM(c.employee_id)=TRIM(u.nik)))`;
      const wsSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const cRes = incTot ? await env.DB.prepare(`SELECT COUNT(DISTINCT c.id) AS total ${fromSql} ${wsSql}`).bind(...binds).first() : null;
      const dRes = await env.DB.prepare(`SELECT c.sales_date AS "Sales Date",COALESCE(NULLIF(TRIM(MAX(u.amo)),''),c.org_name,'') AS "Amo",COALESCE(NULLIF(TRIM(MAX(u.wh)),''),'') AS "Wh",c.region_code AS "Reg",c.employee_id AS "Emp. ID",c.employee_name AS "Employee Name",c.tetap_outlet AS "Outlet Tetap",c.cm_tetap AS "CM Tetap(1)",c.ec_tetap AS "EC Tetap(2)",c.cm_dummy AS "CM Dum(3)",c.ec_dummy AS "EC Dum(4)",c.cm_total AS "CM Total",c.ec_total AS "EC Total",CASE WHEN c.cm_total>0 THEN ROUND((c.ec_total*100.0)/c.cm_total,0) ELSE 0 END AS "EC/CM %",CASE WHEN LOWER(TRIM(COALESCE(c.channel_mid,'')))='wholesaler' THEN 'WS' ELSE 'NON WS' END AS "Ch",c.channel_low AS "Ch. Low",c.sales_qty AS "Vol Pack",c.sales_price AS "Sales Price",c.org_code AS "Org. Code",c.org_name AS "Org. Name",c.channel_high AS "Channel(High)",c.channel_mid AS "Channel(Mid)",c.region_code AS "Region",c.cm_total AS "Callmade",c.ec_total AS "Effective Call" ${fromSql} ${wsSql} GROUP BY c.id ORDER BY c.sales_date DESC, c.region_code ASC, c.id DESC LIMIT ? OFFSET ?`).bind(...binds, limit, offset).all();
      const rows = dRes.results || [], total = cRes ? Number(cRes.total || 0) : null;
      return jsonWithCors({ ok:true, success:true, total, count:rows.length, offset, limit, nextOffset:offset+rows.length, hasMore:total!==null?(offset+rows.length<total):(rows.length===limit), rows }, 200, NO_CACHE);
    } catch (e) { return jsonWithCors({ ok:false, success:false, error:e.message }, 500, NO_CACHE); }
  }

  if (p === "/api/cm_ec/archives" && m === "GET") {
    try {
      if (!env?.ARCHIVE_BUCKET) return jsonWithCors({ ok:false, message:"Binding R2 belum terhubung." }, 500);
      const list = await env.ARCHIVE_BUCKET.list({ prefix:"archives/cm_ec/" });
      return jsonWithCors({ ok:true, cutoffYm:getCurrentYmWita(), files:(list.objects||[]).map(o => ({ key:o.key, ym:o.key.replace(/^archives\/cm_ec\//,"").replace(/\.json$/,""), sizeBytes:o.size, uploadedAt:o.uploaded })) }, 200, NO_CACHE);
    } catch (e) { return jsonWithCors({ ok:false, message:e.message }, 500, NO_CACHE); }
  }

  if (p === "/api/cm_ec/archive" && m === "POST") {
    try {
      if (!isAllowed(request, env)) return jsonWithCors({ ok:false, message:"Unauthorized" }, 401);
      const b = await request.json().catch(() => ({})), ym = String(b.ym || "").trim();
      const res = ym ? await archiveCmEcMonthToR2(env, ym, b.delete_after_archive === true) : await archiveOneOldCmEcMonthToR2(env, Number(b.keep_months || 1));
      return jsonWithCors(res, res.ok ? 200 : 500);
    } catch (e) { return jsonWithCors({ ok:false, message:e.message }, 500); }
  }

  if (p.startsWith("/api/cm_ec/archive/") && m === "GET") {
    try {
      if (!env?.ARCHIVE_BUCKET) return jsonWithCors({ ok:false, message:"Binding R2 belum terhubung." }, 500);
      const ym = p.replace("/api/cm_ec/archive/", "").trim();
      if (!/^\d{4}-\d{2}$/.test(ym)) return jsonWithCors({ ok:false, message:"Format ym harus YYYY-MM." }, 400);
      const obj = await env.ARCHIVE_BUCKET.get(`archives/cm_ec/${ym}.json`);
      if (!obj) return jsonWithCors({ ok:false, message:`Arsip ${ym} tidak ditemukan.` }, 404);
      return new Response(obj.body, { status:200, headers:{ ...CORS_HEADERS, ...NO_CACHE, "Content-Type":"application/json" } });
    } catch (e) { return jsonWithCors({ ok:false, message:e.message }, 500); }
  }

  return null;
}