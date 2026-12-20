const DEFAULT_CALLSHEET_81_HEADERS = [
  "Id", "Customer", "Company", "Amo", "WH", "CH", "REG", "Nama SR", "Nik", "WK",
  "Cycle", "CODE", "CAT CH", "Address", "PROV", "KAB", "KEC", "KEL", "Channel", "Leader",
  "Latitude", "Longitude", "Latlong Wh", "Latlong Reg", "Latlong", "Chn", "Kpp Status", "Package", "Favorit", "Linkage Wholesaler",
  "Phone", "Virtual OTP", "Salesman OTP", "OTP Status", "KTP", "KTP ID", "Profile", "urlprofile", "Latlong Update", "Phone Validation",
  "Outlet Status", "Temporary Program", "Alocattion Program", "MDM NUMBER", "MDM", "CM TGT", "CM ACT", "EC TGT", "EC ACT", "TSPM PACK",
  "PARTNER PACK", "TOTAL PACK", "TSPM", "PARTNER", "COUNT JUARA 3 SKU L2M", "TGT VOL JUARA", "ACT VOL JUARA", "ECD 20", "ESSE CHANGE 20", "ESSE CHANGE JUICY 20",
  "ESSE DOUBLE POP 16", "ECD PINEAPPLE 20", "EDP LOLLY 16", "JUARA 3SKU L2M STATUS", "TSPM ACTIVE OUTLET", "TGT SKU ACTIVE", "ACT SKU ACTIVE", "JUARA HISTORY L2M", "BRAND AVAILABILITY", "JUARA KLIK GREEN GRAPE 12",
  "JUARA KLIK BERRY 12", "Reward Sakti Total", "Reward Retail Sakti 1", "Reward Retail Sakti 2", "Qty Reward Retail Sakti 1", "Qty Reward Sakti 2", "tabledata", "chartcontribute", "Trigger_WA", "OTP_Kirim",
  "OTP_Balasan"
];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization"
};

function jsonWithCors(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json"
    }
  });
}

function isAuthorizedAdmin(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const expected = (env && env.ADMIN_API_TOKEN)
    ? String(env.ADMIN_API_TOKEN).trim()
    : "QMAPS_SYNC_2027";
  return auth === `Bearer ${expected}`;
}

// Helper: Ambil daftar user dari D1 (org_structure, otomatis fallback ke org_users jika < 50 baris, lalu ke /users-lvl.json)
async function getAllOrgUsers(request, env) {
  let dbUsers = [];
  try {
    if (env && env.DB) {
      const { results } = await env.DB.prepare(
        "SELECT * FROM org_structure ORDER BY amo ASC, wh ASC, position ASC, region ASC"
      ).all();

      if (Array.isArray(results) && results.length >= 50) {
        dbUsers = results;
      } else {
        // Fallback otomatis ke org_users yang berisi 59 data lengkap beserta face_descriptor
        const { results: orgUsersRows } = await env.DB.prepare(`
          SELECT nik, amo, wh,
                 '' AS chanel,
                 '' AS nik_leader,
                 '' AS leader,
                 region,
                 name AS name_sr,
                 position,
                 '' AS nik_driver,
                 '' AS driver,
                 '' AS in_out,
                 unit,
                 whatsapp AS sr_whatsapp,
                 '' AS login_date,
                 '' AS device_registration,
                 '' AS login_location,
                 profile_url,
                 face_descriptor
          FROM org_users
          ORDER BY amo ASC, wh ASC, position ASC, region ASC
        `).all();

        if (Array.isArray(orgUsersRows) && orgUsersRows.length > 0) {
          dbUsers = orgUsersRows;
        } else if (Array.isArray(results) && results.length > 0) {
          dbUsers = results;
        }
      }
    }
  } catch (_) {}

  if (dbUsers.length > 0) {
    return { users: dbUsers, source: "D1" };
  }

  // Fallback ke file statis users-lvl.json di folder ./qmaps
  try {
    if (env && env.ASSETS) {
      const assetUrl = new URL("/users-lvl.json", request.url);
      const assetRes = await env.ASSETS.fetch(new Request(assetUrl));
      if (assetRes.ok) {
        const rawJson = await assetRes.json();
        const arr = Array.isArray(rawJson)
          ? rawJson
          : (rawJson.users || rawJson.records || []);

        const normalized = arr.map(u => ({
          nik: String(u.nik ?? u.NIK ?? u.Nik ?? "").trim(),
          amo: String(u.amo ?? u.AMO ?? u.Amo ?? "").trim(),
          wh: String(u.wh ?? u.WH ?? u.Wh ?? "").trim(),
          chanel: String(u.chanel ?? u.channel ?? u.CH ?? "").trim(),
          nik_leader: String(u.nik_leader ?? u.nikLeader ?? u["NIK LEADER"] ?? "").trim(),
          leader: String(u.leader ?? u.LEADER ?? u.Leader ?? "").trim(),
          region: String(u.region ?? u.REG ?? u.reg ?? "").trim(),
          name_sr: String(u.name_sr ?? u.name ?? u.nama_sr ?? u["Nama SR"] ?? "").trim(),
          position: String(u.position ?? u.POSITION ?? u.Position ?? "").trim(),
          nik_driver: String(u.nik_driver ?? u.nikDriver ?? "").trim(),
          driver: String(u.driver ?? u.DRIVER ?? "").trim(),
          in_out: String(u.in_out ?? u.inOut ?? "").trim(),
          unit: String(u.unit ?? u.UNIT ?? "MOTOR").trim(),
          sr_whatsapp: String(u.sr_whatsapp ?? u.whatsapp ?? u.phone ?? "").trim(),
          login_date: String(u.login_date ?? u.loginDate ?? "").trim(),
          device_registration: String(u.device_registration ?? u.deviceId ?? "").trim(),
          login_location: String(u.login_location ?? u.loginLocation ?? "").trim(),
          profile_url: String(u.profile_url ?? u.photoUrl ?? u.urlprofile ?? "").trim()
        }));

        return { users: normalized, source: "ASSETS" };
      }
    }
  } catch (_) {}

  return { users: [], source: "NONE" };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Handle preflight CORS untuk semua endpoint /api/*
    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // 0A. GET /api/users/:nik -> Ambil data user & face_descriptor dari org_users
    if (url.pathname.startsWith("/api/users/") && url.pathname !== "/api/users/face" && request.method === "GET") {
      try {
        const nik = decodeURIComponent(url.pathname.replace("/api/users/", "").trim());
        if (!nik) {
          return jsonWithCors({ success: false, message: "NIK wajib diisi." }, 400);
        }

        const user = await env.DB.prepare(`
          SELECT nik, name, position, region, wh, amo, unit, whatsapp,
                 profile_url AS profileUrl, face_descriptor,
                 allowed_regions, is_supervisor_or_above, updated_at
          FROM org_users
          WHERE nik = ?
        `).bind(nik).first();

        if (!user) {
          return jsonWithCors({ success: false, message: "User tidak ditemukan." }, 404);
        }

        return jsonWithCors({ success: true, user }, 200);
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // 0B. POST /api/users/face -> Simpan/update face_descriptor & profile_url ke org_users
    if (url.pathname === "/api/users/face" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
        }

        const body = await request.json();
        const nik = String(body.nik || "").trim();
        const faceDescriptor = String(body.face_descriptor || "").trim();
        const profileUrl = body.profileUrl ? String(body.profileUrl).trim() : null;

        if (!nik || !faceDescriptor) {
          return jsonWithCors({ success: false, message: "nik dan face_descriptor wajib diisi." }, 400);
        }

        const result = await env.DB.prepare(`
          UPDATE org_users
          SET face_descriptor = ?,
              profile_url = COALESCE(?, profile_url),
              updated_at = CURRENT_TIMESTAMP
          WHERE nik = ?
        `).bind(faceDescriptor, profileUrl, nik).run();

        // Sinkronkan juga profile_url ke org_structure jika ada
        if (profileUrl) {
          try {
            await env.DB.prepare(
              "UPDATE org_structure SET profile_url = ? WHERE nik = ?"
            ).bind(profileUrl, nik).run();
          } catch (_) {}
        }

        return jsonWithCors({
          success: true,
          updated: result.meta?.changes || 0
        }, 200);
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // 1. Endpoint Sync Massal dari Google Sheets ke D1 (Callsheet / Customers)
    if (url.pathname === "/api/sync/customers" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
        }
        const { headers, rows } = await request.json();

        const stmt = env.DB.prepare(`
          INSERT OR REPLACE INTO customers 
          (id, customer, company, amo, wh, ch, reg, nama_sr, nik, channel, leader, latitude, longitude, kpp_status, phone, outlet_status, raw_json, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const now = new Date().toISOString();
        const batch = [];

        if (Array.isArray(headers) && headers.length > 0) {
          batch.push(stmt.bind("__META_HEADERS__", "", "", "", "", "", "", "", "", "", "", null, null, "", "", "", JSON.stringify(headers), now));
        }

        if (Array.isArray(rows) && rows.length > 0) {
          for (const r of rows) {
            const rawArr = Array.isArray(r.rawRow) ? r.rawRow : [];
            const full81Row = rawArr.length === 80
              ? [r.customer || (r.id && r.company ? `[${r.id}] ${r.company}` : r.id || ""), ...rawArr]
              : rawArr;

            batch.push(stmt.bind(
              r.id || "", r.customer || "", r.company || "", r.amo || "", r.wh || "", r.ch || "", r.reg || "",
              r.nama_sr || "", r.nik || "", r.channel || "", r.leader || "",
              r.latitude !== null && r.latitude !== "" ? Number(r.latitude) : null,
              r.longitude !== null && r.longitude !== "" ? Number(r.longitude) : null,
              r.kpp_status || "", r.phone || "", r.outlet_status || "Belum",
              JSON.stringify(full81Row), now
            ));
          }
        }

        if (batch.length > 0) await env.DB.batch(batch);
        return jsonWithCors({ success: true, inserted: Array.isArray(rows) ? rows.length : 0 });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // 2. Endpoint Baca Data Cepat (< 50ms) untuk Peta & Customer Inquiry (Identik 81 Kolom, Aman Pagination)
    if (url.pathname === "/api/customers") {
      try {
        const regionsParam = url.searchParams.get("regions") || "";
        const isAll = url.searchParams.get("all") === "1";
        const includeRaw = url.searchParams.get("includeRaw") === "1";
        const maxPerPage = includeRaw ? 1000 : 5000;
        const requestedLimit = parseInt(url.searchParams.get("limit") || (includeRaw ? "500" : "2000"), 10);
        const limit = Math.min(maxPerPage, Math.max(1, isNaN(requestedLimit) ? maxPerPage : requestedLimit));
        const offset = Math.max(0, parseInt(url.searchParams.get("offset") || "0", 10) || 0);

        const metaRow = includeRaw
          ? await env.DB.prepare("SELECT raw_json FROM customers WHERE id = '__META_HEADERS__'").first()
          : null;
        let activeHeaders = DEFAULT_CALLSHEET_81_HEADERS;
        if (metaRow && metaRow.raw_json) {
          try { activeHeaders = JSON.parse(metaRow.raw_json); } catch (_) {}
        }

        const cols = includeRaw
          ? "id, customer, company, amo, wh, reg, nama_sr, nik, channel, latitude, longitude, kpp_status, phone, outlet_status, raw_json"
          : "id, customer, company, amo, wh, reg, nama_sr, nik, channel, latitude, longitude, kpp_status, phone, outlet_status";

        const conds = ["id != '__META_HEADERS__'"];
        const params = [];

        if (!isAll && regionsParam) {
          const regList = regionsParam.split(",").map(s => s.trim().toUpperCase()).filter(Boolean);
          if (regList.length > 0) {
            const placeholders = regList.map(() => "?").join(",");
            conds.push(`UPPER(reg) IN (${placeholders})`);
            params.push(...regList);
          }
        }

        const whereSql = conds.join(" AND ");
        const query = `SELECT ${cols} FROM customers WHERE ${whereSql} ORDER BY id ASC LIMIT ? OFFSET ?`;

        const { results } = await env.DB.prepare(query).bind(...params, limit, offset).all();
        const rows = results || [];

        const mapped = rows.map(r => {
          let fullRow = undefined;
          if (includeRaw && r.raw_json) {
            try {
              const parsed = JSON.parse(r.raw_json);
              fullRow = Array.isArray(parsed) && parsed.length === 80
                ? [r.customer || (r.id && r.company ? `[${r.id}] ${r.company}` : r.id || ""), ...parsed]
                : parsed;
            } catch (_) {
              fullRow = [];
            }
          }
          return {
            id: r.id,
            customer: r.customer,
            name: r.company || r.customer || r.id,
            company: r.company,
            amo: r.amo,
            wh: r.wh,
            reg: r.reg,
            srName: r.nama_sr,
            srNik: r.nik,
            category: r.channel || "Outlet",
            channel: r.channel,
            lat: r.latitude,
            lng: r.longitude,
            kppStatus: r.kpp_status,
            phone: r.phone,
            status: r.outlet_status || "Belum",
            rawRow: fullRow
          };
        });

        const hasMore = rows.length === limit;

        return jsonWithCors({
          success: true,
          headers: activeHeaders,
          customers: mapped,
          offset,
          nextOffset: offset + rows.length,
          hasMore
        });
      } catch (err) {
        return jsonWithCors({
          success: false,
          headers: DEFAULT_CALLSHEET_81_HEADERS,
          customers: [],
          hasMore: false,
          warning: err.message
        }, 500);
      }
    }

    // 3. Endpoint Check-In Real-Time dari APK Mobile & Web
    if (url.pathname === "/api/checkin" && request.method === "POST") {
      try {
        const body = await request.json();
        if (env && env.DB) {
          await env.DB.prepare(
            "UPDATE customers SET outlet_status = 'Sukses', updated_at = ? WHERE id = ?"
          ).bind(new Date().toISOString(), body.customerId).run();
        }
        return jsonWithCors({ success: true });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // 3-BULK. Endpoint Bulk Edit Atribut Outlet dari Spatial Attribute Table (POST /api/customers/bulk-update)
    if (url.pathname === "/api/customers/bulk-update" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
        }

        const body = await request.json();
        const updates = Array.isArray(body.updates) ? body.updates : [];
        if (updates.length === 0) {
          return jsonWithCors({ success: false, message: "Tidak ada data yang diperbarui." }, 400);
        }

        const metaRow = await env.DB.prepare("SELECT raw_json FROM customers WHERE id = '__META_HEADERS__'").first();
        const activeHeaders = metaRow && metaRow.raw_json
          ? JSON.parse(metaRow.raw_json)
          : DEFAULT_CALLSHEET_81_HEADERS;

        const { users: orgRows } = await getAllOrgUsers(request, env);
        const regLookup = {};
        for (const org of orgRows || []) {
          const rKey = String(org.region || "").trim().toUpperCase();
          if (rKey) regLookup[rKey] = org;
        }

        const now = new Date().toISOString();
        const stmts = [];

        for (const u of updates) {
          const idVal = String(u.id || u.Customer || u.Id || "").trim();
          if (!idVal) continue;

          const regVal = u.REG !== undefined && u.REG !== "-" ? String(u.REG).trim().toUpperCase() : null;
          const matchedOrg = regVal ? regLookup[regVal] : null;

          const whVal = u.WH !== undefined && u.WH !== "-" ? String(u.WH).trim() : (matchedOrg?.wh || null);
          const amoVal = (u.Amo ?? u.AMO) !== undefined && (u.Amo ?? u.AMO) !== "-" ? String(u.Amo ?? u.AMO).trim() : (matchedOrg?.amo || null);
          const compVal = (u.Company ?? u.COMPANY) !== undefined && (u.Company ?? u.COMPANY) !== "-" ? String(u.Company ?? u.COMPANY).trim() : null;
          const chVal = (u.CH ?? u.Channel ?? u.CHANNEL ?? u["CAT CH"]) !== undefined && (u.CH ?? u.Channel ?? u.CHANNEL ?? u["CAT CH"]) !== "-"
            ? String(u.CH ?? u.Channel ?? u.CHANNEL ?? u["CAT CH"]).trim()
            : null;
          const kppVal = (u["Kpp Status"] ?? u["KPP STATUS"]) !== undefined && (u["Kpp Status"] ?? u["KPP STATUS"]) !== "-"
            ? String(u["Kpp Status"] ?? u["KPP STATUS"]).trim()
            : null;
          const statusVal = (u["Outlet Status"] ?? u["OUTLET STATUS"]) !== undefined && (u["Outlet Status"] ?? u["OUTLET STATUS"]) !== "-"
            ? String(u["Outlet Status"] ?? u["OUTLET STATUS"]).trim()
            : null;
          const srNameVal = (u["Nama SR"] ?? u["NAMA SR"]) !== undefined && (u["Nama SR"] ?? u["NAMA SR"]) !== "-"
            ? String(u["Nama SR"] ?? u["NAMA SR"]).trim()
            : (matchedOrg?.name_sr || null);
          const nikVal = (u.Nik ?? u.NIK) !== undefined && (u.Nik ?? u.NIK) !== "-"
            ? String(u.Nik ?? u.NIK).trim()
            : (matchedOrg?.nik || null);
          const leaderVal = (u.Leader ?? u.LEADER) !== undefined && (u.Leader ?? u.LEADER) !== "-"
            ? String(u.Leader ?? u.LEADER).trim()
            : (matchedOrg?.leader || null);
          const phoneVal = (u.Phone ?? u.PHONE) !== undefined && (u.Phone ?? u.PHONE) !== "-"
            ? String(u.Phone ?? u.PHONE).trim()
            : null;
          const rawLat = u.Latitude ?? u.LAT;
          const rawLng = u.Longitude ?? u.LONG;
          const latVal = rawLat !== undefined && rawLat !== "" && rawLat !== "-" && !isNaN(Number(rawLat)) ? Number(rawLat) : null;
          const lngVal = rawLng !== undefined && rawLng !== "" && rawLng !== "-" && !isNaN(Number(rawLng)) ? Number(rawLng) : null;

          const ordered81Values = activeHeaders.map(h => (u[h] !== undefined && u[h] !== null ? String(u[h]) : ""));
          const rawJsonStr = ordered81Values.length >= 80 ? JSON.stringify(ordered81Values) : null;

          stmts.push(
            env.DB.prepare(`
              UPDATE customers
              SET reg = COALESCE(?, reg),
                  wh = COALESCE(?, wh),
                  amo = COALESCE(?, amo),
                  company = COALESCE(?, company),
                  channel = COALESCE(?, channel),
                  kpp_status = COALESCE(?, kpp_status),
                  outlet_status = COALESCE(?, outlet_status),
                  nama_sr = COALESCE(?, nama_sr),
                  nik = COALESCE(?, nik),
                  leader = COALESCE(?, leader),
                  phone = COALESCE(?, phone),
                  latitude = COALESCE(?, latitude),
                  longitude = COALESCE(?, longitude),
                  raw_json = COALESCE(?, raw_json),
                  updated_at = ?
              WHERE id = ? OR customer = ?
            `).bind(
              regVal, whVal, amoVal, compVal, chVal,
              kppVal, statusVal, srNameVal, nikVal, leaderVal, phoneVal,
              latVal, lngVal, rawJsonStr, now,
              idVal, idVal
            )
          );
        }

        if (stmts.length > 0) {
          await env.DB.batch(stmts);
        }

        return jsonWithCors({ success: true, updated: stmts.length });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // 3A. Endpoint Sync Massal Program Detail -> D1 (sales_detail)
    if (url.pathname === "/api/sync/sales-detail" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
        }
        const { headers, rows } = await request.json();
        const stmt = env.DB.prepare(`
          INSERT OR REPLACE INTO sales_detail
          (uniq_id, tanggal, amo, wh, reg, salesman, program, reward, cust_id, cust_name, raw_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const batch = [];
        if (Array.isArray(headers) && headers.length > 0) {
          batch.push(stmt.bind("__META_HEADERS__", "", "", "", "", "", "", "", "", "", JSON.stringify(headers)));
        }
        if (Array.isArray(rows)) {
          for (const r of rows) {
            batch.push(stmt.bind(
              String(r.uniq_id || ""), String(r.tanggal || ""), String(r.amo || ""),
              String(r.wh || ""), String(r.reg || ""), String(r.salesman || ""),
              String(r.program || ""), String(r.reward || ""), String(r.cust_id || ""),
              String(r.cust_name || ""), JSON.stringify(r.rawRow || [])
            ));
          }
        }

        if (batch.length > 0) await env.DB.batch(batch);
        return jsonWithCors({ success: true, inserted: rows ? rows.length : 0 });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // 3B. Endpoint Baca Cepat Program Detail (< 50ms) dari D1
    if (url.pathname === "/api/sales-detail") {
      try {
        const amo = (url.searchParams.get("amo") || "ALL").toUpperCase();
        const wh = (url.searchParams.get("wh") || "ALL").toUpperCase();
        const reg = (url.searchParams.get("region") || "ALL").toUpperCase();
        const salesMan = (url.searchParams.get("salesMan") || "").trim().toUpperCase();
        const program = (url.searchParams.get("program") || "ALL").toUpperCase();
        const reward = (url.searchParams.get("reward") || "ALL").toUpperCase();
        const custId = (url.searchParams.get("custId") || "").trim().toUpperCase();
        const custName = (url.searchParams.get("custName") || "").trim().toUpperCase();
        const dateFrom = (url.searchParams.get("dateFrom") || "").trim();
        const dateTo = (url.searchParams.get("dateTo") || "").trim();
        const offset = Math.max(0, parseInt(url.searchParams.get("offset") || "0", 10));
        const limit = Math.min(5000, Math.max(1, parseInt(url.searchParams.get("limit") || "5000", 10)));

        const conds = ["uniq_id != '__META_HEADERS__'"];
        const params = [];

        if (amo !== "ALL") { conds.push("amo = ?"); params.push(amo); }
        if (wh !== "ALL") { conds.push("wh = ?"); params.push(wh); }
        if (reg !== "ALL") { conds.push("reg = ?"); params.push(reg); }
        if (program !== "ALL") { conds.push("program = ?"); params.push(program); }
        if (reward !== "ALL") { conds.push("reward = ?"); params.push(reward); }
        if (dateFrom) { conds.push("tanggal >= ?"); params.push(dateFrom); }
        if (dateTo) { conds.push("tanggal <= ?"); params.push(dateTo); }
        if (salesMan) { conds.push("salesman LIKE ?"); params.push(`%${salesMan}%`); }
        if (custId) { conds.push("cust_id LIKE ?"); params.push(`%${custId}%`); }
        if (custName) { conds.push("cust_name LIKE ?"); params.push(`%${custName}%`); }

        const whereSql = "WHERE " + conds.join(" AND ");

        const metaRow = await env.DB.prepare("SELECT raw_json FROM sales_detail WHERE uniq_id = '__META_HEADERS__'").first();
        const headers = metaRow && metaRow.raw_json ? JSON.parse(metaRow.raw_json) : [];

        const countRes = await env.DB.prepare(`SELECT COUNT(*) as total FROM sales_detail ${whereSql}`).bind(...params).first();
        const totalMatched = Number(countRes?.total || 0);

        const dataRes = await env.DB.prepare(
          `SELECT raw_json FROM sales_detail ${whereSql} ORDER BY tanggal ASC, amo ASC, wh ASC, reg ASC LIMIT ? OFFSET ?`
        ).bind(...params, limit, offset).all();

        const rows = (dataRes.results || []).map(item => JSON.parse(item.raw_json || "[]"));

        let filterOptions = null;
        if (offset === 0) {
          const [amos, whs, regs, progs, rews] = await Promise.all([
            env.DB.prepare("SELECT DISTINCT amo FROM sales_detail WHERE amo != '' AND uniq_id != '__META_HEADERS__' ORDER BY amo").all(),
            env.DB.prepare("SELECT DISTINCT wh FROM sales_detail WHERE wh != '' AND uniq_id != '__META_HEADERS__' ORDER BY wh").all(),
            env.DB.prepare("SELECT DISTINCT reg FROM sales_detail WHERE reg != '' AND uniq_id != '__META_HEADERS__' ORDER BY reg").all(),
            env.DB.prepare("SELECT DISTINCT program FROM sales_detail WHERE program != '' AND uniq_id != '__META_HEADERS__' ORDER BY program").all(),
            env.DB.prepare("SELECT DISTINCT reward FROM sales_detail WHERE reward != '' AND uniq_id != '__META_HEADERS__' ORDER BY reward").all()
          ]);
          filterOptions = {
            amo: (amos.results || []).map(r => r.amo),
            wh: (whs.results || []).map(r => r.wh),
            region: (regs.results || []).map(r => r.reg),
            program: (progs.results || []).map(r => r.program),
            reward: (rews.results || []).map(r => r.reward)
          };
        }

        return jsonWithCors({
          success: true,
          headers,
          rows,
          totalMatched,
          offset,
          nextOffset: offset + rows.length,
          hasMore: (offset + rows.length) < totalMatched,
          filterOptions
        });
      } catch (err) {
        return jsonWithCors({ success: true, headers: [], rows: [], totalMatched: 0, hasMore: false, warning: err.message });
      }
    }

    // 4A. Endpoint Sync Sheet 'Lvl' -> D1 (org_structure) [Bersihkan data lama dulu]
    if (url.pathname === "/api/sync/org-structure" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
        }
        const { rows } = await request.json();
        if (!Array.isArray(rows) || rows.length === 0) {
          return jsonWithCors({ success: true, synced: 0 });
        }

        const delStmt = env.DB.prepare("DELETE FROM org_structure");
        const stmt = env.DB.prepare(`
          INSERT OR REPLACE INTO org_structure
          (nik, amo, wh, chanel, nik_leader, leader, region, name_sr, position, nik_driver, driver, in_out, unit, sr_whatsapp, login_date, device_registration, login_location, profile_url, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const now = new Date().toISOString();
        const batch = [
          delStmt,
          ...rows.map(r => stmt.bind(
            String(r.nik || ""),
            String(r.amo || ""),
            String(r.wh || ""),
            String(r.chanel || ""),
            String(r.nik_leader || ""),
            String(r.leader || ""),
            String(r.region || ""),
            String(r.name_sr || ""),
            String(r.position || ""),
            String(r.nik_driver || ""),
            String(r.driver || ""),
            String(r.in_out || ""),
            String(r.unit || ""),
            String(r.sr_whatsapp || ""),
            String(r.login_date || ""),
            String(r.device_registration || ""),
            String(r.login_location || ""),
            String(r.profile_url || ""),
            now
          ))
        ];
        await env.DB.batch(batch);
        return jsonWithCors({ success: true, synced: rows.length });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // 4B. Endpoint Baca Data Organization Structure + Permissions dari D1
    if (url.pathname === "/api/org-structure") {
      const { users } = await getAllOrgUsers(request, env);
      let permissions = {};
      try {
        if (env && env.DB) {
          const permRow = await env.DB.prepare(
            "SELECT value FROM org_settings WHERE key = 'permissions_map'"
          ).first();
          if (permRow && permRow.value) {
            permissions = JSON.parse(permRow.value);
          }
        }
      } catch (_) {}

      return jsonWithCors({
        success: true,
        users,
        permissions
      }, 200);
    }

    // 4B-PERM. Endpoint Baca & Simpan Hak Akses Menu ke D1 (hemat kuota: 1 baris JSON)
    if (url.pathname === "/api/org-structure/permissions") {
      try {
        if (!env || !env.DB) {
          return jsonWithCors({ success: false, message: "Database D1 tidak tersedia." }, 500);
        }

        if (request.method === "GET") {
          const row = await env.DB.prepare(
            "SELECT value FROM org_settings WHERE key = 'permissions_map'"
          ).first();
          const permissions = row && row.value ? JSON.parse(row.value) : {};
          return jsonWithCors({ success: true, permissions }, 200);
        }

        if (request.method === "POST") {
          if (!isAuthorizedAdmin(request, env)) {
            return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
          }

          await env.DB.prepare(`
            CREATE TABLE IF NOT EXISTS org_settings (
              key TEXT PRIMARY KEY,
              value TEXT,
              updated_at TEXT
            )
          `).run();

          const body = await request.json();
          const permissions = body && typeof body.permissions === "object" && body.permissions !== null
            ? body.permissions
            : {};

          await env.DB.prepare(`
            INSERT OR REPLACE INTO org_settings (key, value, updated_at)
            VALUES ('permissions_map', ?, ?)
          `).bind(JSON.stringify(permissions), new Date().toISOString()).run();

          return jsonWithCors({
            success: true,
            message: "Hak akses tersimpan ke Cloudflare D1!"
          }, 200);
        }
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // 4C. Endpoint Login & Verifikasi User (D1 dengan Fallback ke org_users / users-lvl.json)
    if (url.pathname === "/api/login" && request.method === "POST") {
      try {
        const { userId, password, lat, lng, deviceId } = await request.json();
        const cleanUser = String(userId || "").trim().toUpperCase();
        const cleanPass = String(password || "").trim().toUpperCase();
        const cleanNoZero = cleanPass.replace(/^0+/, "");

        if (!cleanPass) {
          return jsonWithCors({ success: false, message: "NIK wajib diisi untuk verifikasi." });
        }

        const { users: allUsers, source } = await getAllOrgUsers(request, env);

        const matched = allUsers.find(u => {
          const uNik = String(u.nik || "").trim().toUpperCase();
          const uReg = String(u.region || "").trim().toUpperCase();
          const nikMatch = uNik && (uNik === cleanPass || (cleanNoZero !== "" && uNik.replace(/^0+/, "") === cleanNoZero));
          return nikMatch && (!cleanUser || uReg === cleanUser);
        });

        if (!matched) {
          return jsonWithCors({ success: false, message: "Your credential is not valid." });
        }

        const nowWita = new Date(Date.now() + 8 * 3600000);
        const dd = String(nowWita.getUTCDate()).padStart(2, "0");
        const mm = String(nowWita.getUTCMonth() + 1).padStart(2, "0");
        const yyyy = nowWita.getUTCFullYear();
        const todayStr = `${dd}/${mm}/${yyyy}`;

        const hasGps = lat !== null && lng !== null && lat !== "" && lng !== "" && !isNaN(Number(lat));
        const locStr = hasGps ? `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}` : (matched.login_location || "GPS Belum Terkunci");
        const devStr = String(deviceId || matched.device_registration || "WEB-APP").substring(0, 7);

        if (source === "D1" && env && env.DB) {
          try {
            await env.DB.prepare(`
              UPDATE org_structure
              SET login_date = ?, device_registration = ?, login_location = ?
              WHERE nik = ?
            `).bind(todayStr, devStr, locStr, matched.nik).run();
          } catch (_) {}
        }

        matched.login_date = todayStr;
        matched.device_registration = devStr;
        matched.login_location = locStr;

        // Ambil face_descriptor dari tabel org_users bila tersedia
        let faceDescriptor = matched.face_descriptor ? String(matched.face_descriptor) : "";
        if (!faceDescriptor && env && env.DB) {
          try {
            const faceRow = await env.DB.prepare(
              "SELECT face_descriptor FROM org_users WHERE nik = ?"
            ).bind(matched.nik).first();
            if (faceRow && faceRow.face_descriptor) {
              faceDescriptor = String(faceRow.face_descriptor);
            }
          } catch (_) {}
        }

        const pos = String(matched.position || "").trim().toUpperCase();
        const allSr = allUsers.filter(u => {
          const p = String(u.position || "").trim().toUpperCase();
          return p === "SR-RT" || p === "SR-WS" || p === "SR-MO" || p === "SR" || p.startsWith("SR-");
        });

        let visibleSr = [];
        let isSupervisorOrAbove = false;

        if (pos === "AREA MANAGER" || pos === "CHIEF ADMIN" || pos === "FMS") {
          isSupervisorOrAbove = true;
          visibleSr = allSr;
        } else if (pos === "HOD") {
          isSupervisorOrAbove = true;
          visibleSr = allSr.filter(sr => String(sr.wh || "").toUpperCase() === String(matched.wh || "").toUpperCase());
        } else if (pos === "SPV-WS" || pos === "SPV-RT") {
          isSupervisorOrAbove = true;
          visibleSr = allSr.filter(sr =>
            (matched.nik && String(sr.nik_leader || "").toUpperCase() === String(matched.nik || "").toUpperCase()) ||
            (matched.name_sr && String(sr.leader || "").toUpperCase() === String(matched.name_sr || "").toUpperCase()) ||
            (matched.region && String(sr.leader || "").toUpperCase() === String(matched.region || "").toUpperCase())
          );
        } else {
          isSupervisorOrAbove = false;
          visibleSr = allSr.filter(sr => String(sr.region || "").toUpperCase() === String(matched.region || "").toUpperCase());
        }

        const allowedRegions = Array.from(new Set(visibleSr.map(s => String(s.region || "").toUpperCase()).filter(Boolean)));
        if (allowedRegions.length === 0 && matched.region) {
          allowedRegions.push(String(matched.region).toUpperCase());
        }

        const srPoints = isSupervisorOrAbove ? visibleSr.map(sr => {
          let sLat = null, sLng = null;
          if (sr.login_location && sr.login_location.includes(",")) {
            const parts = sr.login_location.split(",");
            const pLat = parseFloat(parts[0].trim());
            const pLng = parseFloat(parts[1].trim());
            if (!isNaN(pLat) && !isNaN(pLng) && (pLat !== 0 || pLng !== 0)) {
              sLat = pLat;
              sLng = pLng;
            }
          }
          return {
            region: sr.region,
            name: sr.name_sr,
            nik: sr.nik,
            position: sr.position,
            wh: sr.wh,
            leader: sr.leader,
            unit: sr.unit || "MOTOR",
            profileUrl: sr.profile_url || "",
            loginDate: sr.login_date || "Belum Login",
            isLoggedIn: String(sr.login_date || "").startsWith(todayStr),
            lat: sLat,
            lng: sLng
          };
        }) : [];

        const orgUsers = allUsers.map(u => ({
          amo: u.amo,
          nik: u.nik,
          name: u.name_sr || u.region,
          position: u.position,
          region: u.region,
          wh: u.wh,
          nikLeader: u.nik_leader,
          leader: u.leader,
          nikDriver: u.nik_driver || "",
          driver: u.driver || "",
          photoUrl: u.profile_url || "",
          loginDate: u.login_date || "",
          isLoggedIn: String(u.login_date || "").startsWith(todayStr)
        }));

        return jsonWithCors({
          success: true,
          message: `Verifikasi berhasil via ${source}!`,
          user: {
            amo: matched.amo || "-",
            wh: matched.wh || "-",
            position: matched.position || "-",
            region: String(matched.region || "").toUpperCase(),
            nik: matched.nik,
            name: matched.name_sr || matched.region,
            unit: matched.unit || "MOTOR",
            profileUrl: matched.profile_url || "",
            face_descriptor: faceDescriptor,
            whatsapp: matched.sr_whatsapp || "-",
            loginDate: todayStr,
            deviceId: devStr,
            loginLocation: locStr,
            isSupervisorOrAbove,
            allowedRegions
          },
          srPoints,
          orgUsers
        });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // 4D. Endpoint Update GPS Location ke D1 (POST /api/update-location)
    if (url.pathname === "/api/update-location" && request.method === "POST") {
      try {
        const { region, lat, lng, deviceId } = await request.json();
        const cleanReg = String(region || "").trim().toUpperCase();
        if (!cleanReg || lat === null || lng === null || isNaN(Number(lat))) {
          return jsonWithCors({ success: false });
        }

        const nowWita = new Date(Date.now() + 8 * 3600000);
        const todayStr = `${String(nowWita.getUTCDate()).padStart(2, "0")}/${String(nowWita.getUTCMonth() + 1).padStart(2, "0")}/${nowWita.getUTCFullYear()}`;
        const locStr = `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
        const devStr = String(deviceId || "WEB-APP").substring(0, 7);

        if (env && env.DB) {
          try {
            await env.DB.prepare(`
              UPDATE org_structure
              SET login_date = ?, device_registration = ?, login_location = ?
              WHERE UPPER(region) = ?
            `).bind(todayStr, devStr, locStr, cleanReg).run();
          } catch (_) {}
        }

        return jsonWithCors({ success: true, loginLocation: locStr, loginDate: todayStr });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // 4E. Endpoint Edit 1 Baris Organization Structure -> D1 (POST /api/org-structure/update)
    if (url.pathname === "/api/org-structure/update" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
        }

        const body = await request.json();
        const originalNik = String(body.originalNik || body.nik || "").trim();
        const newNik = String(body.nik || originalNik).trim();

        if (!originalNik) {
          return jsonWithCors({ success: false, message: "NIK tidak boleh kosong." }, 400);
        }

        await env.DB.prepare(`
          UPDATE org_structure
          SET nik = ?, amo = ?, wh = ?, chanel = ?, nik_leader = ?, leader = ?,
              region = ?, name_sr = ?, position = ?, nik_driver = ?, driver = ?,
              in_out = ?, unit = ?, sr_whatsapp = ?
          WHERE nik = ?
        `).bind(
          newNik,
          String(body.amo || "").trim(),
          String(body.wh || "").trim(),
          String(body.chanel || "").trim(),
          String(body.nik_leader || "").trim(),
          String(body.leader || "").trim(),
          String(body.region || "").trim(),
          String(body.name_sr || "").trim(),
          String(body.position || "").trim(),
          String(body.nik_driver || "").trim(),
          String(body.driver || "").trim(),
          String(body.in_out || "").trim(),
          String(body.unit || "").trim(),
          String(body.sr_whatsapp || "").trim(),
          originalNik
        ).run();

        // Sinkronkan perubahan dasar ke org_users juga
        try {
          await env.DB.prepare(`
            UPDATE org_users
            SET nik = ?, name = ?, position = ?, region = ?, wh = ?, amo = ?, unit = ?, whatsapp = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE nik = ?
          `).bind(
            newNik,
            String(body.name_sr || "").trim(),
            String(body.position || "").trim(),
            String(body.region || "").trim(),
            String(body.wh || "").trim(),
            String(body.amo || "").trim(),
            String(body.unit || "").trim(),
            String(body.sr_whatsapp || "").trim(),
            originalNik
          ).run();
        } catch (_) {}

        return jsonWithCors({ success: true, message: "Berhasil diperbarui di Cloudflare D1!" });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // 4F. Endpoint Tambah User Baru Organization Structure -> D1 (POST /api/org-structure/add)
    if (url.pathname === "/api/org-structure/add" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
        }

        const body = await request.json();
        const nik = String(body.nik || "").trim();
        if (!nik) {
          return jsonWithCors({ success: false, message: "NIK wajib diisi." }, 400);
        }

        const existing = await env.DB.prepare("SELECT nik FROM org_structure WHERE nik = ?").bind(nik).first();
        if (existing) {
          return jsonWithCors({ success: false, message: `NIK ${nik} sudah terdaftar di database!` }, 409);
        }

        await env.DB.prepare(`
          INSERT INTO org_structure
          (nik, amo, wh, chanel, nik_leader, leader, region, name_sr, position, nik_driver, driver, in_out, unit, sr_whatsapp, login_date, device_registration, login_location, profile_url)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', '', '')
        `).bind(
          nik,
          String(body.amo || "").trim(),
          String(body.wh || "").trim(),
          String(body.chanel || "").trim(),
          String(body.nik_leader || "").trim(),
          String(body.leader || "").trim(),
          String(body.region || "").trim(),
          String(body.name_sr || "").trim(),
          String(body.position || "").trim(),
          String(body.nik_driver || "").trim(),
          String(body.driver || "").trim(),
          String(body.in_out || "").trim(),
          String(body.unit || "").trim(),
          String(body.sr_whatsapp || "").trim()
        ).run();

        // Sinkronkan user baru ke org_users juga
        try {
          const posUpper = String(body.position || "").trim().toUpperCase();
          const isSup = ["HOD", "SPV-WS", "SPV-RT", "AREA MANAGER", "CHIEF ADMIN", "FMS"].includes(posUpper) ? 1 : 0;
          await env.DB.prepare(`
            INSERT OR REPLACE INTO org_users
            (nik, name, position, region, wh, amo, unit, whatsapp, profile_url, face_descriptor, allowed_regions, is_supervisor_or_above)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
          `).bind(
            nik,
            String(body.name_sr || "").trim(),
            String(body.position || "").trim(),
            String(body.region || "").trim(),
            String(body.wh || "").trim(),
            String(body.amo || "").trim(),
            String(body.unit || "").trim(),
            String(body.sr_whatsapp || "").trim(),
            String(body.region || "").trim(),
            isSup
          ).run();
        } catch (_) {}

        return jsonWithCors({ success: true, message: "User baru berhasil ditambahkan ke Cloudflare D1!" });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // 4G. Endpoint AI Generatif (Multi-Model Cloudflare Workers AI + Gemini Fallback)
    if (url.pathname === "/api/smallville-chat" && request.method === "POST") {
      try {
        const body = await request.json();
        const prompt = String(body?.prompt || "").trim();
        if (!prompt) {
          return jsonWithCors({ error: "Prompt kosong" }, 400);
        }

        const errors = [];

        // 1. Coba Google Gemini API jika key aktif & memiliki kuota
        if (env && env.GEMINI_API_KEY) {
          try {
            const cleanKey = String(env.GEMINI_API_KEY).trim();
            const geminiRes = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(cleanKey)}`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  contents: [{ parts: [{ text: prompt }] }],
                  generationConfig: { temperature: 0.7, maxOutputTokens: 500 }
                })
              }
            );
            if (geminiRes.ok) {
              const data = await geminiRes.json();
              const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
              if (reply) return jsonWithCors({ reply, provider: "gemini" }, 200);
            } else {
              errors.push(`Gemini HTTP ${geminiRes.status}`);
            }
          } catch (e) {
            errors.push(`Gemini: ${e.message}`);
          }
        }

        // 2. Cloudflare Workers AI (Gratis • Multi-Model Fallback + Anti [object Object])
        if (env && env.AI) {
          const cfModels = [
            "@cf/meta/llama-3.1-8b-instruct-fast",
            "@cf/meta/llama-3.1-8b-instruct",
            "@cf/meta/llama-3-8b-instruct"
          ];

          for (const modelId of cfModels) {
            try {
              const cfResult = await env.AI.run(modelId, {
                messages: [
                  {
                    role: "system",
                    content: "Kamu adalah asisten AI cerdas berbahasa Indonesia. Jawab langsung sesuai instruksi dan format yang diminta tanpa teks pembuka atau penutup tambahan."
                  },
                  { role: "user", content: prompt }
                ],
                temperature: 0.5,
                max_tokens: 600
              });

              const rawCf = cfResult?.response ?? cfResult?.result?.response ?? "";
              const cfReply = (typeof rawCf === "object" && rawCf !== null)
                ? JSON.stringify(rawCf)
                : String(rawCf).trim();

              if (cfReply && cfReply !== "{}") {
                return jsonWithCors({ reply: cfReply, provider: modelId }, 200);
              }
            } catch (e) {
              errors.push(`${modelId}: ${e.message}`);
            }
          }
        } else {
          errors.push("Binding env.AI belum terhubung");
        }

        return jsonWithCors(
          { error: errors.join(" | ") || "Layanan AI tidak merespons" },
          502
        );
      } catch (err) {
        return jsonWithCors({ error: err.message }, 500);
      }
    }

    // 5. Sajikan Halaman Web Portal dari Folder ./qmaps
    if (env && env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  }
};
