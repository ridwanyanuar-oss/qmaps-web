
import { jsonWithCors, normKey, cleanProfileUrl } from "../utils.js";
import { getAllOrgUsers } from "../db.js";

export async function handleAuthLocation(request, env, url, p, m) {
  if (url.pathname === "/api/login" && m === "POST") {
    try {
      const { userId, password, lat, lng, deviceId } = await request.json();
      const cu = normKey(userId), cp = normKey(password), nz = cp.replace(/^0+/, "");
      if (!cp) return jsonWithCors({ success:false, message:"NIK wajib diisi untuk verifikasi." });
      const { users:allUsers, source } = await getAllOrgUsers(env);
      const matched = allUsers.find(u => { const un = normKey(u.nik), ur = normKey(u.region); return un && (un === cp || (nz && un.replace(/^0+/,"") === nz)) && (!cu || ur === cu); });
      if (!matched) return jsonWithCors({ success:false, message:"Your credential is not valid." });
      const nw = new Date(Date.now() + 8 * 36e5), todayStr = `${String(nw.getUTCDate()).padStart(2,"0")}/${String(nw.getUTCMonth()+1).padStart(2,"0")}/${nw.getUTCFullYear()}`;
      const locStr = (lat!==null&&lng!==null&&lat!==""&&lng!==""&&!isNaN(Number(lat))) ? `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}` : (matched.login_location || "GPS Belum Terkunci");
      const devStr = String(deviceId || matched.device_registration || "WEB-APP").substring(0, 7);
      try { await env.DB.prepare(`UPDATE org_users SET login_date=?,device_registration=?,login_location=?,updated_at=CURRENT_TIMESTAMP WHERE nik=?`).bind(todayStr, devStr, locStr, matched.nik).run(); } catch (_) {}
      matched.login_date = todayStr; matched.device_registration = devStr; matched.login_location = locStr;
      const pos = normKey(matched.position), allSr = allUsers.filter(u => { const x = normKey(u.position); return ["SR-RT","SR-WS","SR-MO","SR"].includes(x) || x.startsWith("SR-"); });
      let vis = allSr, isSup = false;
      if (["AREA MANAGER","CHIEF ADMIN","FMS"].includes(pos)) isSup = true;
      else if (pos === "HOD") { isSup = true; vis = allSr.filter(s => normKey(s.wh) === normKey(matched.wh)); }
      else if (pos === "SPV-WS" || pos === "SPV-RT") { isSup = true; vis = allSr.filter(s => (matched.nik && normKey(s.nik_leader)===normKey(matched.nik)) || (matched.name_sr && normKey(s.leader)===normKey(matched.name_sr)) || (matched.region && normKey(s.leader)===normKey(matched.region))); }
      else vis = allSr.filter(s => normKey(s.region) === normKey(matched.region));
      const allowedRegions = [...new Set(vis.map(s => normKey(s.region)).filter(Boolean))];
      if (!allowedRegions.length && matched.region) allowedRegions.push(normKey(matched.region));
      const srPoints = isSup ? vis.map(sr => { let sLat=null, sLng=null; if (sr.login_location?.includes(",")) { const [a,b] = sr.login_location.split(",").map(v => parseFloat(v.trim())); if (!isNaN(a)&&!isNaN(b)&&(a||b)) { sLat=a; sLng=b; } } return { region:sr.region, name:sr.name_sr, nik:sr.nik, position:sr.position, wh:sr.wh, leader:sr.leader, unit:sr.unit||"MOTOR", profileUrl:cleanProfileUrl(sr.profile_url), loginDate:sr.login_date||"Belum Login", isLoggedIn:String(sr.login_date||"").startsWith(todayStr), lat:sLat, lng:sLng }; }) : [];
      const orgUsers = allUsers.map(u => ({ amo:u.amo, nik:u.nik, name:u.name_sr||u.region, position:u.position, region:u.region, wh:u.wh, nikLeader:u.nik_leader, leader:u.leader, email:u.email||"", photoUrl:cleanProfileUrl(u.profile_url), loginDate:u.login_date||"", isLoggedIn:String(u.login_date||"").startsWith(todayStr) }));
      return jsonWithCors({ success:true, message:`Verifikasi berhasil via ${source}!`, user:{ amo:matched.amo||"-", wh:matched.wh||"-", position:matched.position||"-", region:normKey(matched.region), nik:matched.nik, name:matched.name_sr||matched.region, unit:matched.unit||"MOTOR", profileUrl:cleanProfileUrl(matched.profile_url), face_descriptor:matched.face_descriptor?String(matched.face_descriptor):"", whatsapp:matched.sr_whatsapp||"-", email:matched.email||"", loginDate:todayStr, deviceId:devStr, loginLocation:locStr, isSupervisorOrAbove:isSup, allowedRegions }, srPoints, orgUsers });
    } catch (e) { return jsonWithCors({ success:false, message:e.message }, 500); }
  }

  if (url.pathname === "/api/update-location" && m === "POST") {
    try {
      const { region, lat, lng, deviceId } = await request.json(), cr = normKey(region);
      if (!cr || lat === null || lng === null || isNaN(Number(lat))) return jsonWithCors({ success:false });
      const nw = new Date(Date.now() + 8 * 36e5), todayStr = `${String(nw.getUTCDate()).padStart(2,"0")}/${String(nw.getUTCMonth()+1).padStart(2,"0")}/${nw.getUTCFullYear()}`;
      const locStr = `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`, devStr = String(deviceId||"WEB-APP").substring(0,7);
      try { await env.DB.prepare(`UPDATE org_users SET login_date=?,device_registration=?,login_location=?,updated_at=CURRENT_TIMESTAMP WHERE UPPER(region)=?`).bind(todayStr, devStr, locStr, cr).run(); } catch (_) {}
      return jsonWithCors({ success:true, loginLocation:locStr, loginDate:todayStr });
    } catch (e) { return jsonWithCors({ success:false, message:e.message }, 500); }
  }

  return null;
}
