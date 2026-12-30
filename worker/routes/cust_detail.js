import { jsonWithCors, getCacheHeader, isAuthorizedAdmin, buildNormalizedKeyMap, pickSalesField } from "../utils.js";
import { ensureCustDetailTable } from "../db.js";

const custBind = (r, nm) => {
  const g = (...ks) => String(pickSalesField(r, nm, ks, "")).trim();
  return [g("Amo","amo"),g("Ws. Name","ws_name","WH"),g("Region","region","REG"),g("City","city"),g("MD Region","md_region"),g("MD Area","md_area"),g("Customer","customer"),g("Company","company"),g("Repre.","repre"),g("MDM BP No.","mdm_bp_no"),g("Address","address"),g("Phone","phone"),g("Ch","ch","CH"),g("Cycle","cycle"),g("Kpp Status","kpp_status"),g("Package","package"),g("Prov","prov"),g("Kab","kab"),g("Kec","kec"),g("Kel","kel"),g("Latlong","latlong"),g("Leader Name","leader_name","Leader"),g("SR Nik","sr_nik","Nik"),g("SR Name","sr_name","Nama SR"),g("RTW","rtw"),g("Profile","profile"),g("Virtual OTP","virtual_otp"),g("Salesman OTP","salesman_otp"),g("OTP Status","otp_status"),g("Ktp","ktp","KTP"),g("Nik Ktp","nik_ktp","KTP ID"),g("Trigger_WA","trigger_wa"),g("OTP_Kirim","otp_kirim"),g("OTP_Balasan","otp_balasan")];
};

export async function handleCustDetail(request, env, url, p, m) {
  const isCustSync = p === "/api/sync/cust_detail" || p === "/api/sync/cust-detail";
  const isCustApi = p === "/api/cust_detail" || p === "/api/cust-detail";
  const isCustItem = p.startsWith("/api/cust_detail/") || p.startsWith("/api/cust-detail/");

  if (isCustSync && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureCustDetailTable(env);
      const body = await request.json(), rows = Array.isArray(body.rows) ? body.rows : [];
      if (body.replace_all === true && rows.length > 0) await env.DB.prepare("DELETE FROM cust_detail").run();
      const stmt = env.DB.prepare(`INSERT INTO cust_detail (amo,ws_name,region,city,md_region,md_area,customer,company,repre,mdm_bp_no,address,phone,ch,cycle,kpp_status,package,prov,kab,kec,kel,latlong,leader_name,sr_nik,sr_name,rtw,profile,virtual_otp,salesman_otp,otp_status,ktp,nik_ktp,trigger_wa,otp_kirim,otp_balasan,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`);
      let inserted = 0;
      for (let i = 0; i < rows.length; i += 100) {
        const b = rows.slice(i, i + 100).map(r => stmt.bind(...custBind(r || {}, buildNormalizedKeyMap(r || {}))));
        await env.DB.batch(b);
        inserted += b.length;
      }
      return jsonWithCors({ ok:true, success:true, inserted });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if (isCustApi && m === "GET") {
    try {
      await ensureCustDetailTable(env);
      const q = url.searchParams, conds = [], binds = [];
      const add = (col, v) => { const x = (v || "").trim().toUpperCase(); if (x && x !== "ALL") { conds.push(`UPPER(${col})=?`); binds.push(x); } };
      add("amo", q.get("amo")); add("ws_name", q.get("ws_name") || q.get("wh")); add("region", q.get("region")); add("ch", q.get("ch"));
      const mode = (q.get("mode") || "").trim().toLowerCase(), cols = mode === "map" ? "customer,company,region,ch,kpp_status,latlong,profile" : "*";
      const { results } = await env.DB.prepare(`SELECT ${cols} FROM cust_detail${conds.length ? " WHERE " + conds.join(" AND ") : ""} ORDER BY id ASC`).bind(...binds).all();
      return jsonWithCors({ ok:true, success:true, mode:mode||"full", rows:results||[] }, 200, getCacheHeader(url, mode === "map" ? 60 : 0));
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if (isCustApi && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureCustDetailTable(env);
      const r = await request.json();
      const res = await env.DB.prepare(`INSERT INTO cust_detail (amo,ws_name,region,city,md_region,md_area,customer,company,repre,mdm_bp_no,address,phone,ch,cycle,kpp_status,package,prov,kab,kec,kel,latlong,leader_name,sr_nik,sr_name,rtw,profile,virtual_otp,salesman_otp,otp_status,ktp,nik_ktp,trigger_wa,otp_kirim,otp_balasan,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`).bind(...custBind(r || {}, buildNormalizedKeyMap(r || {}))).run();
      return jsonWithCors({ ok:true, success:true, id: res?.meta?.last_row_id || null });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  return null;
}
