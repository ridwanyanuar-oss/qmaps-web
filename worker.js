export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1. Endpoint Sync Massal dari Google Sheets ke D1 (Batch Upsert)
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

    // 2. Endpoint Baca Data Cepat (< 50ms) untuk Peta & Inquiry
    if (url.pathname === "/api/customers") {
      const reg = url.searchParams.get("reg") || "";
      const wh = url.searchParams.get("wh") || "";
      const includeRaw = url.searchParams.get("includeRaw") === "1";
      const cols = includeRaw
        ? "*"
        : "id, customer, company, amo, wh, reg, nama_sr, nik, channel, latitude, longitude, kpp_status, phone, outlet_status";

      let query = `SELECT ${cols} FROM customers`;
      const params = [];
      const conds = [];
      if (reg && reg !== "ALL") { conds.push("reg = ?"); params.push(reg); }
      if (wh && wh !== "ALL") { conds.push("wh = ?"); params.push(wh); }
      if (conds.length > 0) query += " WHERE " + conds.join(" AND ");
      query += " LIMIT 5000";

      const { results } = await env.DB.prepare(query).bind(...params).all();
      return Response.json({ success: true, customers: results });
    }

    // 3. Endpoint Check-In Real-Time dari APK Mobile & Web
    if (url.pathname === "/api/checkin" && request.method === "POST") {
      const body = await request.json();
      await env.DB.prepare(
        "UPDATE customers SET outlet_status = 'Sukses', updated_at = ? WHERE id = ?"
      ).bind(new Date().toISOString(), body.customerId).run();
      return Response.json({ success: true });
    }

    // 4. Sajikan Halaman Web Portal dari Folder ./qmaps
    return env.ASSETS.fetch(request);
  }
};
