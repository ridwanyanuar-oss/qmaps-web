import { jsonWithCors, getCacheHeader, isAuthorizedAdmin, normKey, cleanProfileUrl } from "../utils.js";
import { ensureOrgEmailCol, getAllOrgUsers } from "../db.js";

const parseTargets = v => { try { return typeof v === "string" ? v : JSON.stringify(v || {}); } catch { return "{}"; } };

export async function handleOrgUsers(request, env, url, p, m) {
  if ((p === "/api/org_users/targets" || url.pathname === "/api/org_users/targets") && m === "POST") {
    try {
      if (!env?.DB) return jsonWithCors({ success:false, message:"Database D1 tidak tersedia." }, 500);
      const { items = [] } = await request.json().catch(() => ({}));
      if (!Array.isArray(items) || !items.length) return jsonWithCors({ success:true, updated:0 });
      const stmt = env.DB.prepare("UPDATE org_users SET targets_2027=?, updated_at=CURRENT_TIMESTAMP WHERE nik=?");
      await env.DB.batch(items.filter(it => it?.nik).map(it => stmt.bind(parseTargets(it.targets_2027), String(it.nik).trim())));
      return jsonWithCors({ success:true, updated:items.length });
    } catch (e) { return jsonWithCors({ success:false, message:e.message }, 500); }
  }

  const emailMatch = p.match(/^\/api\/users\/([^/]+)\/email$/);
  if (emailMatch && m === "POST") {
    try {
      await ensureOrgEmailCol(env);
      const nik = decodeURIComponent(emailMatch[1]).trim(), { email = "" } = await request.json().catch(() => ({})), cleanEmail = String(email).trim().toLowerCase();
      if (!nik) return jsonWithCors({ success:false, message:"NIK wajib diisi." }, 400);
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return jsonWithCors({ success:false, message:"Format email tidak valid." }, 400);
      await env.DB.prepare(`UPDATE org_users SET email=?, updated_at=CURRENT_TIMESTAMP WHERE nik=?`).bind(cleanEmail, nik).run();
      return jsonWithCors({ success:true, nik, email:cleanEmail });
    } catch (e) { return jsonWithCors({ success:false, message:e.message }, 500); }
  }

  if (url.pathname.startsWith("/api/users/") && url.pathname !== "/api/users/face" && m === "GET") {
    try {
      await ensureOrgEmailCol(env);
      const nik = decodeURIComponent(url.pathname.replace("/api/users/", "").trim());
      if (!nik) return jsonWithCors({ success:false, message:"NIK wajib diisi." }, 400);
      const user = await env.DB.prepare(`SELECT nik,name,position,region,wh,amo,unit,whatsapp,COALESCE(email,'') AS email,COALESCE(profile_url,'') AS profileUrl,face_descriptor,allowed_regions,is_supervisor_or_above,COALESCE(targets_2027,'{}') AS targets_2027,updated_at FROM org_users WHERE nik=?`).bind(nik).first();
      if (user) user.profileUrl = cleanProfileUrl(user.profileUrl);
      return user ? jsonWithCors({ success:true, user }) : jsonWithCors({ success:false, message:"User tidak ditemukan." }, 404);
    } catch (e) { return jsonWithCors({ success:false, message:e.message }, 500); }
  }

  if (url.pathname === "/api/users/face" && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ success:false, message:"Unauthorized" }, 401);
      const b = await request.json(), nik = String(b.nik||"").trim(), fd = String(b.face_descriptor||"").trim(), pu = b.profileUrl !== undefined ? cleanProfileUrl(b.profileUrl) : null;
      if (!nik || !fd) return jsonWithCors({ success:false, message:"nik dan face_descriptor wajib diisi." }, 400);
      const res = await env.DB.prepare(`UPDATE org_users SET face_descriptor=?, profile_url=COALESCE(?,profile_url), updated_at=CURRENT_TIMESTAMP WHERE nik=?`).bind(fd, pu, nik).run();
      return jsonWithCors({ success:true, updated:res.meta?.changes||0 });
    } catch (e) { return jsonWithCors({ success:false, message:e.message }, 500); }
  }

  if (url.pathname === "/api/sync/org-structure" && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ success:false, message:"Unauthorized" }, 401);
      await ensureOrgEmailCol(env);
      const { rows } = await request.json();
      if (!Array.isArray(rows) || !rows.length) return jsonWithCors({ success:true, synced:0 });
      const stmt = env.DB.prepare(`INSERT INTO org_users (nik,amo,wh,chanel,nik_leader,leader,region,name,position,in_out,unit,whatsapp,email,login_date,device_registration,login_location,profile_url,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(nik) DO UPDATE SET amo=excluded.amo,wh=excluded.wh,chanel=excluded.chanel,nik_leader=excluded.nik_leader,leader=excluded.leader,region=excluded.region,name=excluded.name,position=excluded.position,in_out=excluded.in_out,unit=excluded.unit,whatsapp=excluded.whatsapp,email=excluded.email,login_date=excluded.login_date,device_registration=excluded.device_registration,login_location=excluded.login_location,profile_url=excluded.profile_url,updated_at=excluded.updated_at`);
      const now = new Date().toISOString();
      await env.DB.batch(rows.map(r => stmt.bind(String(r.nik||""),String(r.amo||""),String(r.wh||""),String(r.chanel||""),String(r.nik_leader||""),String(r.leader||""),String(r.region||""),String(r.name_sr||r.name||""),String(r.position||""),String(r.in_out||""),String(r.unit||""),String(r.sr_whatsapp||r.whatsapp||""),String(r.email||"").trim().toLowerCase(),String(r.login_date||""),String(r.device_registration||""),String(r.login_location||""),cleanProfileUrl(r.profile_url),now)));
      return jsonWithCors({ success:true, synced:rows.length });
    } catch (e) { return jsonWithCors({ success:false, message:e.message }, 500); }
  }

  if (url.pathname === "/api/org-structure") {
    try {
      const { users, source } = await getAllOrgUsers(env);
      let permissions = {};
      try { const pr = await env.DB.prepare("SELECT value FROM org_settings WHERE key='permissions_map'").first(); if (pr?.value) permissions = JSON.parse(pr.value); } catch (_) {}
      return jsonWithCors({ success:true, source, users, permissions }, 200, getCacheHeader(url, 60));
    } catch (e) { return jsonWithCors({ success:false, source:"D1", users:[], error:e.message }, 500); }
  }

  if (url.pathname === "/api/org-structure/permissions") {
    try {
      if (!env?.DB) return jsonWithCors({ success:false, message:"Database D1 tidak tersedia." }, 500);
      if (m === "GET") { const r = await env.DB.prepare("SELECT value FROM org_settings WHERE key='permissions_map'").first(); return jsonWithCors({ success:true, permissions:r?.value?JSON.parse(r.value):{} }); }
      if (m === "POST") {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ success:false, message:"Unauthorized" }, 401);
        await env.DB.prepare(`CREATE TABLE IF NOT EXISTS org_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)`).run();
        const b = await request.json(), perms = (b && typeof b.permissions === "object" && b.permissions !== null) ? b.permissions : {};
        await env.DB.prepare(`INSERT OR REPLACE INTO org_settings (key,value,updated_at) VALUES ('permissions_map',?,?)`).bind(JSON.stringify(perms), new Date().toISOString()).run();
        return jsonWithCors({ success:true, message:"Hak akses tersimpan ke Cloudflare D1!" });
      }
    } catch (e) { return jsonWithCors({ success:false, message:e.message }, 500); }
  }

  if (url.pathname === "/api/org-structure/delete" && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ success:false, message:"Unauthorized" }, 401);
      const b = await request.json().catch(() => ({})), nik = String(b.originalNik || b.nik || "").trim();
      if (!nik) return jsonWithCors({ success:false, message:"NIK wajib diisi." }, 400);
      const res = await env.DB.prepare("DELETE FROM org_users WHERE nik=?").bind(nik).run();
      if (!res.meta?.changes) return jsonWithCors({ success:false, message:`User ${nik} tidak ditemukan.` }, 404);
      return jsonWithCors({ success:true, deleted:res.meta.changes, message:`User ${nik} berhasil dihapus permanen dari D1!` });
    } catch (e) { return jsonWithCors({ success:false, message:e.message }, 500); }
  }

  if ((url.pathname === "/api/org-structure/update" || url.pathname === "/api/org-structure/add") && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ success:false, message:"Unauthorized" }, 401);
      await ensureOrgEmailCol(env);
      const b = await request.json(), isAdd = url.pathname.endsWith("/add"), nik = String(b.nik||"").trim(), orig = String(b.originalNik||nik).trim();
      if (isAdd ? !nik : !orig) return jsonWithCors({ success:false, message:"NIK wajib diisi." }, 400);
      if (isAdd) {
        if (await env.DB.prepare("SELECT nik FROM org_users WHERE nik=?").bind(nik).first()) return jsonWithCors({ success:false, message:`NIK ${nik} sudah terdaftar!` }, 409);
        const isSup = ["HOD","SPV-WS","SPV-RT","AREA MANAGER","CHIEF ADMIN","FMS"].includes(normKey(b.position)) ? 1 : 0;
        await env.DB.prepare(`INSERT INTO org_users (nik,amo,wh,chanel,nik_leader,leader,region,name,position,in_out,unit,whatsapp,email,login_date,device_registration,login_location,profile_url,face_descriptor,allowed_regions,is_supervisor_or_above,targets_2027) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
          .bind(nik,String(b.amo||"").trim(),String(b.wh||"").trim(),String(b.chanel||"").trim(),String(b.nik_leader||"").trim(),String(b.leader||"").trim(),String(b.region||"").trim(),String(b.name_sr||b.name||"").trim(),String(b.position||"").trim(),String(b.in_out||"").trim(),String(b.unit||"").trim(),String(b.sr_whatsapp||b.whatsapp||"").trim(),String(b.email||"").trim().toLowerCase(),String(b.login_date||"").trim(),String(b.device_registration||"").trim(),String(b.login_location||"").trim(),cleanProfileUrl(b.profile_url),String(b.face_descriptor||"").trim(),String(b.region||"").trim(),isSup,parseTargets(b.targets_2027)).run();
        return jsonWithCors({ success:true, message:"User baru berhasil ditambahkan ke Cloudflare D1!" });
      }
      const ex = await env.DB.prepare("SELECT * FROM org_users WHERE nik=?").bind(orig).first();
      if (!ex) return jsonWithCors({ success:false, message:"User tidak ditemukan." }, 404);
      const pick = (k, exK = k) => (b[k] !== undefined ? String(b[k] ?? "").trim() : String(ex[exK] ?? ""));
      const nextEmail = b.email !== undefined ? String(b.email ?? "").trim().toLowerCase() : String(ex.email ?? "");
      const nextProfile = b.profile_url !== undefined ? cleanProfileUrl(b.profile_url) : cleanProfileUrl(ex.profile_url);
      const nextTargets = b.targets_2027 !== undefined ? parseTargets(b.targets_2027) : String(ex.targets_2027 || "{}");
      await env.DB.prepare(`UPDATE org_users SET nik=?,amo=?,wh=?,chanel=?,nik_leader=?,leader=?,region=?,name=?,position=?,in_out=?,unit=?,whatsapp=?,email=?,login_date=?,device_registration=?,login_location=?,profile_url=?,face_descriptor=?,targets_2027=?,updated_at=CURRENT_TIMESTAMP WHERE nik=?`)
        .bind(nik||orig,pick("amo"),pick("wh"),pick("chanel"),pick("nik_leader"),pick("leader"),pick("region"),(b.name_sr!==undefined||b.name!==undefined)?String(b.name_sr??b.name??"").trim():String(ex.name??""),pick("position"),pick("in_out"),pick("unit"),(b.sr_whatsapp!==undefined||b.whatsapp!==undefined)?String(b.sr_whatsapp??b.whatsapp??"").trim():String(ex.whatsapp??""),nextEmail,pick("login_date"),pick("device_registration"),pick("login_location"),nextProfile,pick("face_descriptor"),nextTargets,orig).run();
      return jsonWithCors({ success:true, message:"Berhasil diperbarui di Cloudflare D1!" });
    } catch (e) { return jsonWithCors({ success:false, message:e.message }, 500); }
  }

  return null;
}