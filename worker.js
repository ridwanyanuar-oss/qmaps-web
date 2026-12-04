export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1. Endpoint Sync Massal dari Google Sheets ke D1 (Callsheet / Customers)
    if (url.pathname === "/api/sync/customers" && request.method === "POST") {
      const auth = request.headers.get("Authorization") || "";
      if (auth !== "Bearer QMAPS_SYNC_2027") {
        return Response.json({ success: false, message: "Unauthorized" }, { status: 401 });
      }
      const { rows } = await request.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        return Response.json({ success: true, inserted: 0 });
      }

      const stmt = env.DB.prepare(`
        INSERT OR REPLACE INTO customers 
        (id, customer, company, amo, wh, ch, reg, nama_sr, nik, channel, leader, latitude, longitude, kpp_status, phone, outlet_status, raw_json, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const now = new Date().toISOString();
      const batch = rows.map(r => stmt.bind(
        r.id || "", r.customer || "", r.company || "", r.amo || "", r.wh || "", r.ch || "", r.reg || "",
        r.nama_sr || "", r.nik || "", r.channel || "", r.leader || "",
        r.latitude !== null && r.latitude !== "" ? Number(r.latitude) : null,
        r.longitude !== null && r.longitude !== "" ? Number(r.longitude) : null,
        r.kpp_status || "", r.phone || "", r.outlet_status || "Belum",
        JSON.stringify(r.rawRow || []), now
      ));

      await env.DB.batch(batch);
      return Response.json({ success: true, inserted: rows.length });
    }

    // 2. Endpoint Baca Data Cepat (< 50ms) untuk Peta & Customer Inquiry
    if (url.pathname === "/api/customers") {
      const regionsParam = url.searchParams.get("regions") || "";
      const isAll = url.searchParams.get("all") === "1";
      const includeRaw = url.searchParams.get("includeRaw") === "1";
      const limit = Math.min(20000, parseInt(url.searchParams.get("limit") || "5000", 10));
      const offset = Math.max(0, parseInt(url.searchParams.get("offset") || "0", 10));

      const cols = includeRaw
        ? "*"
        : "id, customer, company, amo, wh, reg, nama_sr, nik, channel, latitude, longitude, kpp_status, phone, outlet_status";

      let query = `SELECT ${cols} FROM customers`;
      const params = [];

      if (!isAll && regionsParam) {
        const regList = regionsParam.split(",").map(s => s.trim().toUpperCase()).filter(Boolean);
        if (regList.length > 0) {
          const placeholders = regList.map(() => "?").join(",");
          query += ` WHERE reg IN (${placeholders})`;
          params.push(...regList);
        }
      }

      query += ` LIMIT ? OFFSET ?`;
      params.push(limit, offset);

      const { results } = await env.DB.prepare(query).bind(...params).all();
      const mapped = results.map(r => ({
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
        rawRow: includeRaw && r.raw_json ? JSON.parse(r.raw_json) : undefined
      }));

      return Response.json({ success: true, customers: mapped });
    }

    // 3. Endpoint Check-In Real-Time dari APK Mobile & Web
    if (url.pathname === "/api/checkin" && request.method === "POST") {
      const body = await request.json();
      await env.DB.prepare(
        "UPDATE customers SET outlet_status = 'Sukses', updated_at = ? WHERE id = ?"
      ).bind(new Date().toISOString(), body.customerId).run();
      return Response.json({ success: true });
    }

   // 3A. Endpoint Sync Massal Program Detail -> D1 (sales_detail)
    if (url.pathname === "/api/sync/sales-detail" && request.method === "POST") {
      try {
        const auth = request.headers.get("Authorization") || "";
        if (auth !== "Bearer QMAPS_SYNC_2027") {
          return Response.json({ success: false, message: "Unauthorized" }, { status: 401 });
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
        return Response.json({ success: true, inserted: rows ? rows.length : 0 });
      } catch (err) {
        return Response.json({ success: false, message: err.message }, { status: 500 });
      }
    }
    // 3B. Endpoint Baca Cepat Program Detail (< 50ms) dari D1
    if (url.pathname === "/api/sales-detail") {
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

      return Response.json({
        success: true,
        headers,
        rows,
        totalMatched,
        offset,
        nextOffset: offset + rows.length,
        hasMore: (offset + rows.length) < totalMatched,
        filterOptions
      });
    }

    // 4. Sajikan Halaman Web Portal dari Folder ./qmaps
    return env.ASSETS.fetch(request);
  }
};
