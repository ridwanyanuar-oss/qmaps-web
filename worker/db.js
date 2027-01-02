import { cleanProfileUrl, normKey, normSalesDate, toSalesNumber, getCurrentYmWita } from "./utils.js";

const __tablesReady = new Set();

export async function ensureTable(env, name, ddl, idxs = []) {
  if (!env?.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
  if (__tablesReady.has(name)) return;
  await env.DB.prepare(ddl).run();
  for (const ix of idxs) await env.DB.prepare(ix).run();
  __tablesReady.add(name);
}

export const ensureOrgEmailCol = async env => {
  if (!env?.DB || __tablesReady.has("org_users_cols")) return;
  try { await env.DB.prepare(`ALTER TABLE org_users ADD COLUMN email TEXT DEFAULT ''`).run(); } catch (_) {}
  try { await env.DB.prepare(`ALTER TABLE org_users ADD COLUMN targets_2027 TEXT DEFAULT '{}'`).run(); } catch (_) {}
  __tablesReady.add("org_users_cols");
};

export const ensureDepStockStatusTable = async env => {
  await ensureTable(env, "dep_stock_status",
    `CREATE TABLE IF NOT EXISTS dep_stock_status (id INTEGER PRIMARY KEY AUTOINCREMENT, ws_code TEXT DEFAULT '', wh TEXT DEFAULT '', prod_code TEXT DEFAULT '', batch_no TEXT DEFAULT '', prod_name TEXT DEFAULT '', packs_per_box REAL DEFAULT 0, ret_prod REAL DEFAULT 0, sales_qty REAL DEFAULT 0, stock_out_trans REAL DEFAULT 0, ws_stock REAL DEFAULT 0, box_qty REAL DEFAULT 0, pack_qty REAL DEFAULT 0, total_pack_num REAL DEFAULT 0, avail_qty REAL DEFAULT 0, disuse_qty REAL DEFAULT 0, date TEXT DEFAULT '', updated_at TEXT DEFAULT (datetime('now')))`,
    [`CREATE INDEX IF NOT EXISTS idx_dss_wh ON dep_stock_status(wh)`,`CREATE INDEX IF NOT EXISTS idx_dss_ws ON dep_stock_status(ws_code)`,`CREATE INDEX IF NOT EXISTS idx_dss_prod ON dep_stock_status(prod_code)`]
  );
  if (!__tablesReady.has("dep_stock_status_date")) {
    try { await env.DB.prepare(`ALTER TABLE dep_stock_status ADD COLUMN date TEXT DEFAULT ''`).run(); } catch (_) {}
    try { await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_dss_date ON dep_stock_status(date)`).run(); } catch (_) {}
    __tablesReady.add("dep_stock_status_date");
  }
};

export const ensureCmEcTable = env => ensureTable(env, "cm_ec",
  `CREATE TABLE IF NOT EXISTS cm_ec (id INTEGER PRIMARY KEY AUTOINCREMENT, sales_date TEXT DEFAULT '', sales_ym TEXT DEFAULT '', org_code TEXT DEFAULT '', org_name TEXT DEFAULT '', region_code TEXT DEFAULT '', employee_id TEXT DEFAULT '', employee_name TEXT DEFAULT '', tetap_outlet REAL DEFAULT 0, cm_tetap REAL DEFAULT 0, ec_tetap REAL DEFAULT 0, cm_dummy REAL DEFAULT 0, ec_dummy REAL DEFAULT 0, cm_total REAL DEFAULT 0, ec_total REAL DEFAULT 0, channel_high TEXT DEFAULT '', channel_mid TEXT DEFAULT '', channel_low TEXT DEFAULT '', sales_qty REAL DEFAULT 0, sales_price REAL DEFAULT 0, updated_at TEXT DEFAULT (datetime('now')))`,
  [`CREATE INDEX IF NOT EXISTS idx_cm_ec_ym ON cm_ec(sales_ym)`,`CREATE INDEX IF NOT EXISTS idx_cm_ec_date ON cm_ec(sales_date)`,`CREATE INDEX IF NOT EXISTS idx_cm_ec_reg ON cm_ec(region_code)`,`CREATE INDEX IF NOT EXISTS idx_cm_ec_emp ON cm_ec(employee_id)`,`CREATE UNIQUE INDEX IF NOT EXISTS idx_cm_ec_uniq ON cm_ec(sales_date, org_code, region_code, employee_id, channel_high, channel_mid, channel_low)`]
);

export const ensureCustDetailTable = env => ensureTable(env, "cust_detail",
  `CREATE TABLE IF NOT EXISTS cust_detail (id INTEGER PRIMARY KEY AUTOINCREMENT, amo TEXT DEFAULT '', ws_name TEXT DEFAULT '', region TEXT DEFAULT '', city TEXT DEFAULT '', md_region TEXT DEFAULT '', md_area TEXT DEFAULT '', customer TEXT DEFAULT '', company TEXT DEFAULT '', repre TEXT DEFAULT '', mdm_bp_no TEXT DEFAULT '', address TEXT DEFAULT '', phone TEXT DEFAULT '', ch TEXT DEFAULT '', cycle TEXT DEFAULT '', kpp_status TEXT DEFAULT '', package TEXT DEFAULT '', prov TEXT DEFAULT '', kab TEXT DEFAULT '', kec TEXT DEFAULT '', kel TEXT DEFAULT '', latlong TEXT DEFAULT '', leader_name TEXT DEFAULT '', sr_nik TEXT DEFAULT '', sr_name TEXT DEFAULT '', rtw TEXT DEFAULT '', profile TEXT DEFAULT '', virtual_otp TEXT DEFAULT '', salesman_otp TEXT DEFAULT '', otp_status TEXT DEFAULT '', ktp TEXT DEFAULT '', nik_ktp TEXT DEFAULT '', trigger_wa TEXT DEFAULT '', otp_kirim TEXT DEFAULT '', otp_balasan TEXT DEFAULT '', updated_at TEXT DEFAULT (datetime('now')))`,
  [`CREATE INDEX IF NOT EXISTS idx_cust_detail_amo_wh ON cust_detail(amo, ws_name)`,`CREATE INDEX IF NOT EXISTS idx_cust_detail_region ON cust_detail(region)`,`CREATE INDEX IF NOT EXISTS idx_cust_detail_customer ON cust_detail(customer)`]
);

export const ensureOplanTargetsTable = env => ensureTable(env, "oplan_targets",
  `CREATE TABLE IF NOT EXISTS oplan_targets (target_key TEXT PRIMARY KEY, target_val INTEGER DEFAULT 0, updated_at TEXT DEFAULT (datetime('now')))`
);

export const ensureRerouteProjectsTable = env => ensureTable(env, "reroute_projects",
  `CREATE TABLE IF NOT EXISTS reroute_projects (id INTEGER PRIMARY KEY AUTOINCREMENT, project_name TEXT NOT NULL UNIQUE, filters_json TEXT DEFAULT '{}', notes TEXT DEFAULT '', row_count INTEGER DEFAULT 0, rows_json TEXT DEFAULT '[]', created_by TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))`
);

export const ensureProductsTable = env => ensureTable(env, "product_detail",
  `CREATE TABLE IF NOT EXISTS product_detail (prod_code TEXT PRIMARY KEY, prod_name TEXT NOT NULL, pack_box TEXT DEFAULT '', stick TEXT DEFAULT '', factory TEXT DEFAULT '', fam TEXT DEFAULT '', prod_status TEXT DEFAULT 'Existing', brand_status TEXT DEFAULT 'Active', brand_focus TEXT DEFAULT 'MEDIUM', updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`
);

export const ensureSalesDetailTable = env => ensureTable(env, "sales_detail",
  `CREATE TABLE IF NOT EXISTS sales_detail (id INTEGER PRIMARY KEY AUTOINCREMENT, row_no TEXT, org_code TEXT, org_name TEXT, from_wh TEXT, ws_name TEXT, region TEXT, sales_man TEXT, sales_man_name TEXT, sales_date TEXT, sales_ym TEXT, sales_time TEXT, customer_code TEXT, customer_name TEXT, channel_high TEXT, channel_mid TEXT, channel_low TEXT, prod_code TEXT, batch_no TEXT, prod_name TEXT, virtual_customer TEXT, virtual_customer_name TEXT, remark TEXT, sales_qty REAL DEFAULT 0, sales_price REAL DEFAULT 0, updated_at TEXT DEFAULT (datetime('now')))`,
  [`CREATE INDEX IF NOT EXISTS idx_sales_detail_ym ON sales_detail(sales_ym)`,`CREATE INDEX IF NOT EXISTS idx_sales_detail_date ON sales_detail(sales_date)`,`CREATE INDEX IF NOT EXISTS idx_sales_detail_wh_reg ON sales_detail(ws_name, region)`,`CREATE INDEX IF NOT EXISTS idx_sales_detail_emp ON sales_detail(sales_man)`,`CREATE INDEX IF NOT EXISTS idx_sales_detail_cust ON sales_detail(customer_code)`]
);

export const ensureSalesL3mSummaryTable = env => ensureTable(env, "sales_l3m_summary",
  `CREATE TABLE IF NOT EXISTS sales_l3m_summary (customer_code TEXT PRIMARY KEY, total_dates_l3m INTEGER DEFAULT 0, total_vol_l3m REAL DEFAULT 0, l3m_months_json TEXT DEFAULT '[]', window_label TEXT DEFAULT '', updated_at TEXT DEFAULT (datetime('now')))`
);

export const ensureProgramDetailTable = env => ensureTable(env, "program_detail",
  `CREATE TABLE IF NOT EXISTS program_detail (uniq_id TEXT PRIMARY KEY, tanggal TEXT DEFAULT '', amo TEXT DEFAULT '', wh TEXT DEFAULT '', reg TEXT DEFAULT '', salesman TEXT DEFAULT '', program TEXT DEFAULT '', reward TEXT DEFAULT '', cust_id TEXT DEFAULT '', cust_name TEXT DEFAULT '', raw_json TEXT DEFAULT '[]')`,
  [`CREATE INDEX IF NOT EXISTS idx_program_detail_tanggal ON program_detail(tanggal)`,`CREATE INDEX IF NOT EXISTS idx_program_detail_filter ON program_detail(amo, wh, reg, program, reward)`]
);

export const ensureStockReservationTable = async env => {
  await ensureTable(env, "stock_reservation",
    `CREATE TABLE IF NOT EXISTS stock_reservation (id INTEGER PRIMARY KEY AUTOINCREMENT, amo TEXT DEFAULT '', wh TEXT DEFAULT '', program_name TEXT DEFAULT '', gimmick_name TEXT DEFAULT '', reservation REAL DEFAULT 0, open_stock REAL DEFAULT 0, realization_total REAL DEFAULT 0, remaining_budget REAL DEFAULT 0, gap_input REAL DEFAULT 0, status TEXT DEFAULT '', balance TEXT DEFAULT '', input_status TEXT DEFAULT '', expired_date TEXT DEFAULT '', last_week_update REAL DEFAULT 0, reservation_date TEXT DEFAULT '', updated_at TEXT DEFAULT (datetime('now')))`,
    [`CREATE INDEX IF NOT EXISTS idx_srsv_amo_wh ON stock_reservation(amo, wh)`,`CREATE INDEX IF NOT EXISTS idx_srsv_program ON stock_reservation(program_name)`]
  );
  try { await env.DB.prepare(`ALTER TABLE stock_reservation ADD COLUMN expired_date TEXT DEFAULT ''`).run(); } catch (_) {}
};

export const ensureDepStockWeeklyTable = async env => {
  await ensureTable(env, "dep_stock_weekly",
    `CREATE TABLE IF NOT EXISTS dep_stock_weekly (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT DEFAULT '', ym TEXT DEFAULT '', week TEXT DEFAULT '', amo TEXT DEFAULT '', wh TEXT DEFAULT '', program_name TEXT DEFAULT '', gimmick_name TEXT DEFAULT '', open_stock REAL DEFAULT 0, weekly_request REAL DEFAULT 0, stock_opname REAL DEFAULT 0, weekly_realization REAL DEFAULT 0, weekly_remaining REAL DEFAULT 0, weekly_return REAL DEFAULT 0, weekly_gap REAL DEFAULT 0, closing_stock REAL DEFAULT 0, status TEXT DEFAULT '', balance TEXT DEFAULT '', input_status TEXT DEFAULT '', updated_at TEXT DEFAULT (datetime('now')))`,
    [`CREATE INDEX IF NOT EXISTS idx_dsw_date ON dep_stock_weekly(date)`,`CREATE INDEX IF NOT EXISTS idx_dsw_ym_week ON dep_stock_weekly(ym, week)`,`CREATE INDEX IF NOT EXISTS idx_dsw_amo_wh ON dep_stock_weekly(amo, wh)`]
  );
  try { await env.DB.prepare(`ALTER TABLE dep_stock_weekly ADD COLUMN closing_stock REAL DEFAULT 0`).run(); } catch (_) {}
};

export const ensureDepStockDailyTable = env => ensureTable(env, "dep_stock_daily",
  `CREATE TABLE IF NOT EXISTS dep_stock_daily (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT DEFAULT '', ym TEXT DEFAULT '', week TEXT DEFAULT '', amo TEXT DEFAULT '', wh TEXT DEFAULT '', region TEXT DEFAULT '', sr_name TEXT DEFAULT '', program_name TEXT DEFAULT '', gimmick_name TEXT DEFAULT '', request REAL DEFAULT 0, realization REAL DEFAULT 0, remaining REAL DEFAULT 0, return_qty REAL DEFAULT 0, gap REAL DEFAULT 0, status TEXT DEFAULT '', leader_name TEXT DEFAULT '', updated_at TEXT DEFAULT (datetime('now')))`,
  [`CREATE INDEX IF NOT EXISTS idx_dsd_date ON dep_stock_daily(date)`,`CREATE INDEX IF NOT EXISTS idx_dsd_ym_week ON dep_stock_daily(ym, week)`,`CREATE INDEX IF NOT EXISTS idx_dsd_amo_wh_reg ON dep_stock_daily(amo, wh, region)`]
);

export const ensureDepStockMutationTable = env => ensureTable(env, "dep_stock_mutation",
  `CREATE TABLE IF NOT EXISTS dep_stock_mutation (id INTEGER PRIMARY KEY AUTOINCREMENT, pc TEXT NOT NULL, brand TEXT NOT NULL, from_wh TEXT NOT NULL, to_wh TEXT NOT NULL, bio REAL DEFAULT 0, pack INTEGER DEFAULT 0, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  [`CREATE INDEX IF NOT EXISTS idx_dsm_pc_brand ON dep_stock_mutation(pc, brand)`]
);

export async function getAllOrgUsers(env) {
  await ensureOrgEmailCol(env);
  const { results } = await env.DB.prepare(`
    SELECT nik, amo, wh, COALESCE(chanel,'') AS chanel, COALESCE(nik_leader,'') AS nik_leader, COALESCE(leader,'') AS leader,
           region, name AS name_sr, position, COALESCE(in_out,'') AS in_out, unit, whatsapp AS sr_whatsapp,
           COALESCE(email,'') AS email, COALESCE(login_date,'') AS login_date, COALESCE(device_registration,'') AS device_registration,
           COALESCE(login_location,'') AS login_location, COALESCE(profile_url,'') AS profile_url, face_descriptor,
           COALESCE(targets_2027,'{}') AS targets_2027
    FROM org_users
    ORDER BY
      CASE WHEN UPPER(position) IN ('SR-WS','SR-MO','SR-RT') THEN 1 WHEN UPPER(position) IN ('HOD','SPV-WS','SPV-RT') THEN 2 WHEN UPPER(position)='AREA MANAGER' THEN 3 WHEN UPPER(position)='FMS' THEN 4 WHEN UPPER(position)='MD' THEN 5 WHEN UPPER(position)='CHIEF ADMIN' THEN 6 WHEN UPPER(position) LIKE 'ADMIN%' THEN 7 WHEN UPPER(position)='DRIVER' THEN 8 ELSE 9 END,
      CASE WHEN UPPER(wh) LIKE '%BANJARMASIN%' THEN 1 WHEN UPPER(wh) LIKE '%BATULICIN%' THEN 2 WHEN UPPER(wh) LIKE '%HULU SUNGAI%' THEN 3 ELSE 4 END,
      CASE WHEN UPPER(position)='SR-WS' THEN 1 WHEN UPPER(position)='SR-MO' THEN 2 WHEN UPPER(position)='SR-RT' THEN 3 ELSE 4 END,
      nik ASC
  `).all();
  return { users: (Array.isArray(results) ? results : []).map(u => ({ ...u, profile_url: cleanProfileUrl(u.profile_url) })), source: "D1" };
}

export async function rebuildSalesL3mSummary(env) {
  await ensureProductsTable(env); await ensureSalesDetailTable(env); await ensureSalesL3mSummaryTable(env);
  const currentYm = getCurrentYmWita(), [cy, cm] = currentYm.split("-").map(Number);
  const targetYms = [3, 2, 1].map(i => { const d = new Date(Date.UTC(cy, cm - 1 - i, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; });
  const { results: prodRows } = await env.DB.prepare("SELECT prod_code, stick FROM product_detail").all();
  const stickMap = new Map((prodRows || []).map(p => [normKey(p.prod_code), Number(String(p.stick || "0").trim()) || 0]));
  const custMap = new Map(), okYms = [];
  const addCust = (cust, dt, prod, qty) => {
    const c = String(cust || "").trim(); if (!c) return;
    let e = custMap.get(c); if (!e) { e = { vol: 0, dates: new Set() }; custMap.set(c, e); }
    if (dt) e.dates.add(dt);
    e.vol += ((Number(qty) || 0) * (stickMap.get(normKey(prod)) || 0)) / 1e4;
  };
  for (const ym of targetYms) {
    let used = false;
    if (env?.ARCHIVE_BUCKET) {
      try {
        const obj = await env.ARCHIVE_BUCKET.get(`archives/sales_detail/${ym}.json`);
        if (obj) {
          const j = await obj.json(), arr = Array.isArray(j) ? j : (j?.rows || j?.data || []);
          for (const s of arr) addCust(s.customer_code ?? s["Customer Code"], normSalesDate(s.sales_date ?? s["Sales Date"]).iso, s.prod_code ?? s["Prod. Code"], toSalesNumber(s.sales_qty ?? s["Sales Qty."] ?? s.qty));
          if (arr.length) { used = true; okYms.push(ym); }
        }
      } catch (_) {}
    }
    if (!used) {
      const { results } = await env.DB.prepare(`SELECT TRIM(customer_code) AS cust, UPPER(TRIM(prod_code)) AS prod, sales_date, SUM(COALESCE(sales_qty, 0)) AS qty FROM sales_detail WHERE sales_ym = ? AND customer_code != '' GROUP BY customer_code, prod_code, sales_date`).bind(ym).all();
      if (results?.length) {
        okYms.push(ym);
        for (const r of results) addCust(r.cust, r.sales_date, r.prod, r.qty);
      }
    }
  }
  const windowLabel = okYms.length ? `${okYms[0]} s/d ${okYms[okYms.length - 1]}` : "", monthsJson = JSON.stringify(okYms);
  await env.DB.prepare("DELETE FROM sales_l3m_summary").run();
  const stmt = env.DB.prepare(`INSERT INTO sales_l3m_summary (customer_code, total_dates_l3m, total_vol_l3m, l3m_months_json, window_label, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now'))`);
  const entries = [...custMap.entries()];
  for (let i = 0; i < entries.length; i += 100) await env.DB.batch(entries.slice(i, i + 100).map(([c, v]) => stmt.bind(c, v.dates.size, v.vol, monthsJson, windowLabel)));
  return { currentYm, l3mMonths: okYms, windowLabel, cachedRows: entries.length };
}

export async function getProgramDetailQtyColIndex(env) {
  const mr = await env.DB.prepare("SELECT raw_json FROM program_detail WHERE uniq_id = '__META_HEADERS__'").first();
  if (!mr?.raw_json) return 11;
  try {
    const hs = JSON.parse(mr.raw_json), n = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const i1 = hs.findIndex(h => { const k = n(h); return k === "QTYGIMMICKPK" || k === "QTYGIMMICK" || k.includes("QTYGIMMICK"); });
    if (i1 !== -1) return i1;
    const i2 = hs.findIndex(h => n(h).includes("QTY")); return i2 !== -1 ? i2 : 11;
  } catch (_) { return 11; }
}

async function recalcStockReservationByKey(env, wh, prog, gim, lastWeek = null) {
  const nWh = normKey(wh), nP = normKey(prog), nG = normKey(gim);
  const m = await env.DB.prepare(`SELECT * FROM stock_reservation WHERE UPPER(TRIM(wh))=? AND UPPER(TRIM(program_name))=? AND UPPER(TRIM(gimmick_name))=? LIMIT 1`).bind(nWh, nP, nG).first();
  if (!m) return;
  const agg = await env.DB.prepare(`SELECT COALESCE(SUM(weekly_realization),0) AS total_real, MAX(CAST(COALESCE(NULLIF(TRIM(week),''),'0') AS INTEGER)) AS max_week FROM dep_stock_weekly WHERE UPPER(TRIM(wh))=? AND UPPER(TRIM(program_name))=? AND UPPER(TRIM(gimmick_name))=?`).bind(nWh, nP, nG).first();
  const resv = toSalesNumber(m.reservation), open = toSalesNumber(m.open_stock), real = toSalesNumber(agg?.total_real || 0), rem = resv - real, gap = resv - (open + real);
  const lw = lastWeek !== null ? toSalesNumber(lastWeek) : toSalesNumber(agg?.max_week || m.last_week_update || 0);
  await env.DB.prepare(`UPDATE stock_reservation SET realization_total=?, remaining_budget=?, gap_input=?, status=?, balance=?, input_status=?, last_week_update=?, updated_at=datetime('now') WHERE id=?`)
    .bind(real, rem, gap, rem > 0 ? "Available" : "Out Of Stock", gap === 0 ? "Match" : "Need Balance", gap === 0 ? "Match" : gap > 0 ? "Less Input" : "Over Input", lw, m.id).run();
}

async function recalcWeeklyFromDaily(env, wh, week, prog, gim) {
  const nWh = normKey(wh), nWk = String(week || "").trim(), nP = normKey(prog), nG = normKey(gim);
  const w = await env.DB.prepare(`SELECT * FROM dep_stock_weekly WHERE UPPER(TRIM(wh))=? AND TRIM(week)=? AND UPPER(TRIM(program_name))=? AND UPPER(TRIM(gimmick_name))=? LIMIT 1`).bind(nWh, nWk, nP, nG).first();
  if (!w) return;
  const agg = await env.DB.prepare(`SELECT COALESCE(SUM(realization),0) AS total_real, COALESCE(SUM(return_qty),0) AS total_ret FROM dep_stock_daily WHERE UPPER(TRIM(wh))=? AND TRIM(week)=? AND UPPER(TRIM(program_name))=? AND UPPER(TRIM(gimmick_name))=?`).bind(nWh, nWk, nP, nG).first();
  const open = toSalesNumber(w.open_stock), req = toSalesNumber(w.weekly_request), real = toSalesNumber(agg?.total_real || 0), ret = toSalesNumber(agg?.total_ret || 0);
  const op = open - req + ret, rem = req - real, gap = ret === 0 ? req - (real + rem + ret) : ret - rem;
  await env.DB.prepare(`UPDATE dep_stock_weekly SET stock_opname=?, weekly_realization=?, weekly_remaining=?, weekly_return=?, weekly_gap=?, status=?, balance=?, input_status=?, updated_at=datetime('now') WHERE id=?`)
    .bind(op, real, rem, ret, gap, op + rem > 0 ? "Available" : "Out Of Stock", gap === 0 ? "Match" : "Need Balance", gap === 0 ? "Match" : gap < 0 ? "Less Input" : "Over Input", w.id).run();
  await recalcStockReservationByKey(env, wh, prog, gim, nWk);
}

export async function syncRealizationFromProgramDetail(env) {
  await ensureProgramDetailTable(env); await ensureStockReservationTable(env); await ensureDepStockWeeklyTable(env); await ensureDepStockDailyTable(env);
  const qtyIdx = await getProgramDetailQtyColIndex(env);
  const { results: pdRows } = await env.DB.prepare(`SELECT tanggal, amo, wh, reg, program, reward, raw_json FROM program_detail WHERE uniq_id != '__META_HEADERS__'`).all();
  const resMap = new Map(), dailyMap = new Map();
  for (const r of pdRows || []) {
    const wh = normKey(r.wh), reg = normKey(r.reg), prog = normKey(r.program), gim = normKey(r.reward), dt = normSalesDate(r.tanggal).iso;
    if (!wh && !reg) continue; let qty = 0; try { qty = toSalesNumber(JSON.parse(r.raw_json || "[]")[qtyIdx]); } catch (_) {}
    if (!qty) continue;
    resMap.set(`${wh}||${prog}||${gim}`, (resMap.get(`${wh}||${prog}||${gim}`) || 0) + qty);
    dailyMap.set(`${dt}||${wh}||${reg}||${prog}||${gim}`, (dailyMap.get(`${dt}||${wh}||${reg}||${prog}||${gim}`) || 0) + qty);
  }
  const { results: dsdRows } = await env.DB.prepare("SELECT * FROM dep_stock_daily").all();
  const dsdStmts = [], affWk = new Set();
  for (const d of dsdRows || []) {
    const k = `${normSalesDate(d.date).iso}||${normKey(d.wh)}||${normKey(d.region)}||${normKey(d.program_name)}||${normKey(d.gimmick_name)}`;
    if (!dailyMap.has(k)) continue;
    const rq = toSalesNumber(d.request), rt = toSalesNumber(d.return_qty), rl = toSalesNumber(dailyMap.get(k)), rm = rq - rl - rt, gp = rq - (rl + rm + rt);
    dsdStmts.push(env.DB.prepare(`UPDATE dep_stock_daily SET realization=?, remaining=?, gap=?, status=?, updated_at=datetime('now') WHERE id=?`).bind(rl, rm, gp, gp === 0 ? "Balance" : "Unbalance", d.id));
    affWk.add(`${d.wh}||${d.week}||${d.program_name}||${d.gimmick_name}`);
  }
  for (let i = 0; i < dsdStmts.length; i += 100) await env.DB.batch(dsdStmts.slice(i, i + 100));
  for (const wkKey of affWk) { const [wh, week, prog, gim] = wkKey.split("||"); await recalcWeeklyFromDaily(env, wh, week, prog, gim); }
  const { results: wkRows } = await env.DB.prepare(`SELECT wh, program_name, gimmick_name, week, open_stock, date, id FROM dep_stock_weekly`).all();
  const wkMap = new Map();
  for (const w of wkRows || []) {
    const k = `${normKey(w.wh)}||${normKey(w.program_name)}||${normKey(w.gimmick_name)}`, wn = toSalesNumber(w.week), cur = wkMap.get(k);
    if (!cur || wn > cur.maxWeek || (wn === cur.maxWeek && (String(w.date || "") > cur.date || (String(w.date || "") === cur.date && Number(w.id || 0) > cur.id))))
      wkMap.set(k, { maxWeek: wn, openStock: toSalesNumber(w.open_stock), date: String(w.date || ""), id: Number(w.id || 0) });
  }
  const { results: srRows } = await env.DB.prepare("SELECT * FROM stock_reservation").all();
  const srStmts = (srRows || []).map(s => {
    const k = `${normKey(s.wh)}||${normKey(s.program_name)}||${normKey(s.gimmick_name)}`, wi = wkMap.get(k);
    const real = resMap.has(k) ? toSalesNumber(resMap.get(k)) : 0, resv = toSalesNumber(s.reservation), op = wi ? wi.openStock : 0, rem = resv - real, gap = resv - (op + real);
    return env.DB.prepare(`UPDATE stock_reservation SET open_stock=?, realization_total=?, remaining_budget=?, gap_input=?, status=?, balance=?, input_status=?, last_week_update=?, updated_at=datetime('now') WHERE id=?`)
      .bind(op, real, rem, gap, rem > 0 ? "Available" : "Out Of Stock", gap === 0 ? "Match" : "Need Balance", gap === 0 ? "Match" : gap > 0 ? "Less Input" : "Over Input", wi ? wi.maxWeek : 0, s.id);
  });
  for (let i = 0; i < srStmts.length; i += 100) await env.DB.batch(srStmts.slice(i, i + 100));
  return { qtyColIndex: qtyIdx, updatedDaily: dsdStmts.length, updatedWeekly: affWk.size, updatedReservation: srStmts.length };
}