// =========================================================================
// QMAPS CLOUDFLARE WORKER (worker.js) — COMPACT + CM EC + DEP STOCK STATUS
// =========================================================================
const SALES_DETAIL_HEADERS = ["No","Org. Code","Org. Name","From W/H","Ws. Name","Region","Sales Man","Sales Man Name","Sales Date","Sales Time","Customer Code","Customer Name","Channel(High)","Channel(Mid)","Channel(Low)","Prod. Code","Batch No.","Prod. Name","Virtual Customer","Virtual Customer Name","Remark","Sales Qty.","Sales Price"];
const CORS_HEADERS = { "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Methods":"GET, POST, PUT, DELETE, OPTIONS", "Access-Control-Allow-Headers":"Content-Type, Authorization, X-Token" };
const __tablesReady = new Set();

const jsonWithCors = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers:{ ...CORS_HEADERS, "Content-Type":"application/json", ...extra } });
const getCacheHeader = (url, sec = 60) => ({ "Cache-Control":(url.searchParams.has("_t") || url.searchParams.get("refresh") === "1") ? "no-store" : `public, max-age=${sec}` });
const isAuthorizedAdmin = (req, env) => (req.headers.get("Authorization") || "").trim() === `Bearer ${env?.ADMIN_API_TOKEN ? String(env.ADMIN_API_TOKEN).trim() : "QMAPS_SYNC_2027"}`;
const normKey = v => String(v || "").trim().toUpperCase();
const normalizeKeyName = k => String(k || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const cleanProfileUrl = raw => {
  const s = String(raw ?? "").trim();
  if (!s || /^https?:\/\/lh3\.googleusercontent\.com\/d\/?$/i.test(s)) return "";
  const m = s.match(/\/d\/([a-zA-Z0-9_-]+)/) || s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return m ? `https://lh3.googleusercontent.com/d/${m[1]}` : s;
};
const toSalesNumber = v => { if (v === undefined || v === null || v === "") return 0; if (typeof v === "number") return Number.isFinite(v) ? v : 0; const n = Number(String(v).trim().replace(/,/g, "")); return Number.isFinite(n) ? n : 0; };
const getCurrentYmWita = () => { const d = new Date(Date.now() + 8 * 3600 * 1e3); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };
const getCutoffYmWita = (keep = 4) => { const n = new Date(Date.now() + 8 * 3600 * 1e3), d = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - Math.max(keep - 1, 0), 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };

function toDirectDriveDownloadUrl(raw) {
  const s = String(raw || "").trim();
  if (/drive\.google\.com/i.test(s)) {
    const id = (s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || s.match(/[?&]id=([a-zA-Z0-9_-]+)/) || [])[1] || "";
    if (id) return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;
  }
  return s;
}
function normSalesDate(val) {
  const s = String(val || "").trim().split(" ")[0];
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/); if (m) { const iso = `${m[1]}-${m[2].padStart(2,"0")}-${m[3].padStart(2,"0")}`; return { iso, ym:iso.slice(0,7) }; }
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/); if (m) { const iso = `${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`; return { iso, ym:iso.slice(0,7) }; }
  return { iso:s, ym:s.slice(0,7) };
}
function getIsoWeekFromDate(ds) {
  const m = normSalesDate(ds).iso.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return String(Math.ceil((((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1) / 7));
}
const normalizeSalesRowObj = raw => Array.isArray(raw) ? Object.fromEntries(SALES_DETAIL_HEADERS.map((h, i) => [h, raw[i] ?? ""])) : (raw && typeof raw === "object" ? raw : {});
const buildNormalizedKeyMap = obj => { const m = {}; for (const k of Object.keys(obj)) { const nk = normalizeKeyName(k); if (nk && m[nk] === undefined) m[nk] = obj[k]; } return m; };
const pickSalesField = (o, nm, cands, fb = "") => { for (const k of cands) { if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k]; const nk = normalizeKeyName(k); if (nm[nk] !== undefined && nm[nk] !== null && nm[nk] !== "") return nm[nk]; } return fb; };
const mapProductRowToQmaps = r => ({ "Prod. Code":r.prod_code||"", "Prod. Name":r.prod_name||"", "Pack/ Box":r.pack_box||"", "Stick":r.stick||"", "FACTORY":r.factory||"", "FAM":r.fam||"", "Prod. Status":r.prod_status||"Existing", "Brand Status":r.brand_status||"Active", "Brand Focus":r.brand_focus||"MEDIUM" });

async function ensureTable(env, name, ddl, idxs = []) {
  if (!env?.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
  if (__tablesReady.has(name)) return;
  await env.DB.prepare(ddl).run();
  for (const ix of idxs) await env.DB.prepare(ix).run();
  __tablesReady.add(name);
}
const ensureOrgEmailCol = async env => {
  if (!env?.DB || __tablesReady.has("org_users_email")) return;
  try { await env.DB.prepare(`ALTER TABLE org_users ADD COLUMN email TEXT DEFAULT ''`).run(); } catch (_) {}
  __tablesReady.add("org_users_email");
};
const ensureDepStockStatusTable = env => ensureTable(env, "dep_stock_status",
  `CREATE TABLE IF NOT EXISTS dep_stock_status (id INTEGER PRIMARY KEY AUTOINCREMENT, ws_code TEXT DEFAULT '', wh TEXT DEFAULT '', prod_code TEXT DEFAULT '', batch_no TEXT DEFAULT '', prod_name TEXT DEFAULT '', packs_per_box REAL DEFAULT 0, ret_prod REAL DEFAULT 0, sales_qty REAL DEFAULT 0, stock_out_trans REAL DEFAULT 0, ws_stock REAL DEFAULT 0, box_qty REAL DEFAULT 0, pack_qty REAL DEFAULT 0, total_pack_num REAL DEFAULT 0, avail_qty REAL DEFAULT 0, disuse_qty REAL DEFAULT 0, updated_at TEXT DEFAULT (datetime('now')))`,
  [`CREATE INDEX IF NOT EXISTS idx_dss_wh ON dep_stock_status(wh)`,`CREATE INDEX IF NOT EXISTS idx_dss_ws ON dep_stock_status(ws_code)`,`CREATE INDEX IF NOT EXISTS idx_dss_prod ON dep_stock_status(prod_code)`]
);
const ensureCmEcTable = env => ensureTable(env, "cm_ec",
  `CREATE TABLE IF NOT EXISTS cm_ec (id INTEGER PRIMARY KEY AUTOINCREMENT, sales_date TEXT DEFAULT '', sales_ym TEXT DEFAULT '', org_code TEXT DEFAULT '', org_name TEXT DEFAULT '', region_code TEXT DEFAULT '', employee_id TEXT DEFAULT '', employee_name TEXT DEFAULT '', tetap_outlet REAL DEFAULT 0, cm_tetap REAL DEFAULT 0, ec_tetap REAL DEFAULT 0, cm_dummy REAL DEFAULT 0, ec_dummy REAL DEFAULT 0, cm_total REAL DEFAULT 0, ec_total REAL DEFAULT 0, channel_high TEXT DEFAULT '', channel_mid TEXT DEFAULT '', channel_low TEXT DEFAULT '', sales_qty REAL DEFAULT 0, sales_price REAL DEFAULT 0, updated_at TEXT DEFAULT (datetime('now')))`,
  [`CREATE INDEX IF NOT EXISTS idx_cm_ec_ym ON cm_ec(sales_ym)`,`CREATE INDEX IF NOT EXISTS idx_cm_ec_date ON cm_ec(sales_date)`,`CREATE INDEX IF NOT EXISTS idx_cm_ec_reg ON cm_ec(region_code)`,`CREATE INDEX IF NOT EXISTS idx_cm_ec_emp ON cm_ec(employee_id)`]
);
const ensureCustDetailTable = env => ensureTable(env, "cust_detail",
  `CREATE TABLE IF NOT EXISTS cust_detail (id INTEGER PRIMARY KEY AUTOINCREMENT, amo TEXT DEFAULT '', ws_name TEXT DEFAULT '', region TEXT DEFAULT '', city TEXT DEFAULT '', md_region TEXT DEFAULT '', md_area TEXT DEFAULT '', customer TEXT DEFAULT '', company TEXT DEFAULT '', repre TEXT DEFAULT '', mdm_bp_no TEXT DEFAULT '', address TEXT DEFAULT '', phone TEXT DEFAULT '', ch TEXT DEFAULT '', cycle TEXT DEFAULT '', kpp_status TEXT DEFAULT '', package TEXT DEFAULT '', prov TEXT DEFAULT '', kab TEXT DEFAULT '', kec TEXT DEFAULT '', kel TEXT DEFAULT '', latlong TEXT DEFAULT '', leader_name TEXT DEFAULT '', sr_nik TEXT DEFAULT '', sr_name TEXT DEFAULT '', rtw TEXT DEFAULT '', profile TEXT DEFAULT '', virtual_otp TEXT DEFAULT '', salesman_otp TEXT DEFAULT '', otp_status TEXT DEFAULT '', ktp TEXT DEFAULT '', nik_ktp TEXT DEFAULT '', trigger_wa TEXT DEFAULT '', otp_kirim TEXT DEFAULT '', otp_balasan TEXT DEFAULT '', updated_at TEXT DEFAULT (datetime('now')))`,
  [`CREATE INDEX IF NOT EXISTS idx_cust_detail_amo_wh ON cust_detail(amo, ws_name)`,`CREATE INDEX IF NOT EXISTS idx_cust_detail_region ON cust_detail(region)`,`CREATE INDEX IF NOT EXISTS idx_cust_detail_customer ON cust_detail(customer)`]
);
const ensureOplanTargetsTable = env => ensureTable(env, "oplan_targets",
  `CREATE TABLE IF NOT EXISTS oplan_targets (target_key TEXT PRIMARY KEY, target_val INTEGER DEFAULT 0, updated_at TEXT DEFAULT (datetime('now')))`
);
const ensureRerouteProjectsTable = env => ensureTable(env, "reroute_projects",
  `CREATE TABLE IF NOT EXISTS reroute_projects (id INTEGER PRIMARY KEY AUTOINCREMENT, project_name TEXT NOT NULL UNIQUE, filters_json TEXT DEFAULT '{}', notes TEXT DEFAULT '', row_count INTEGER DEFAULT 0, rows_json TEXT DEFAULT '[]', created_by TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))`
);
const ensureProductsTable = env => ensureTable(env, "product_detail",
  `CREATE TABLE IF NOT EXISTS product_detail (prod_code TEXT PRIMARY KEY, prod_name TEXT NOT NULL, pack_box TEXT DEFAULT '', stick TEXT DEFAULT '', factory TEXT DEFAULT '', fam TEXT DEFAULT '', prod_status TEXT DEFAULT 'Existing', brand_status TEXT DEFAULT 'Active', brand_focus TEXT DEFAULT 'MEDIUM', updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`
);
const ensureSalesDetailTable = env => ensureTable(env, "sales_detail",
  `CREATE TABLE IF NOT EXISTS sales_detail (id INTEGER PRIMARY KEY AUTOINCREMENT, row_no TEXT, org_code TEXT, org_name TEXT, from_wh TEXT, ws_name TEXT, region TEXT, sales_man TEXT, sales_man_name TEXT, sales_date TEXT, sales_ym TEXT, sales_time TEXT, customer_code TEXT, customer_name TEXT, channel_high TEXT, channel_mid TEXT, channel_low TEXT, prod_code TEXT, batch_no TEXT, prod_name TEXT, virtual_customer TEXT, virtual_customer_name TEXT, remark TEXT, sales_qty REAL DEFAULT 0, sales_price REAL DEFAULT 0, updated_at TEXT DEFAULT (datetime('now')))`,
  [`CREATE INDEX IF NOT EXISTS idx_sales_detail_ym ON sales_detail(sales_ym)`,`CREATE INDEX IF NOT EXISTS idx_sales_detail_date ON sales_detail(sales_date)`,`CREATE INDEX IF NOT EXISTS idx_sales_detail_wh_reg ON sales_detail(ws_name, region)`,`CREATE INDEX IF NOT EXISTS idx_sales_detail_emp ON sales_detail(sales_man)`,`CREATE INDEX IF NOT EXISTS idx_sales_detail_cust ON sales_detail(customer_code)`]
);
const ensureSalesL3mSummaryTable = env => ensureTable(env, "sales_l3m_summary",
  `CREATE TABLE IF NOT EXISTS sales_l3m_summary (customer_code TEXT PRIMARY KEY, total_dates_l3m INTEGER DEFAULT 0, total_vol_l3m REAL DEFAULT 0, l3m_months_json TEXT DEFAULT '[]', window_label TEXT DEFAULT '', updated_at TEXT DEFAULT (datetime('now')))`
);
const ensureProgramDetailTable = env => ensureTable(env, "program_detail",
  `CREATE TABLE IF NOT EXISTS program_detail (uniq_id TEXT PRIMARY KEY, tanggal TEXT DEFAULT '', amo TEXT DEFAULT '', wh TEXT DEFAULT '', reg TEXT DEFAULT '', salesman TEXT DEFAULT '', program TEXT DEFAULT '', reward TEXT DEFAULT '', cust_id TEXT DEFAULT '', cust_name TEXT DEFAULT '', raw_json TEXT DEFAULT '[]')`,
  [`CREATE INDEX IF NOT EXISTS idx_program_detail_tanggal ON program_detail(tanggal)`,`CREATE INDEX IF NOT EXISTS idx_program_detail_filter ON program_detail(amo, wh, reg, program, reward)`]
);
const ensureStockReservationTable = async env => {
  await ensureTable(env, "stock_reservation",
    `CREATE TABLE IF NOT EXISTS stock_reservation (id INTEGER PRIMARY KEY AUTOINCREMENT, amo TEXT DEFAULT '', wh TEXT DEFAULT '', program_name TEXT DEFAULT '', gimmick_name TEXT DEFAULT '', reservation REAL DEFAULT 0, open_stock REAL DEFAULT 0, realization_total REAL DEFAULT 0, remaining_budget REAL DEFAULT 0, gap_input REAL DEFAULT 0, status TEXT DEFAULT '', balance TEXT DEFAULT '', input_status TEXT DEFAULT '', expired_date TEXT DEFAULT '', last_week_update REAL DEFAULT 0, reservation_date TEXT DEFAULT '', updated_at TEXT DEFAULT (datetime('now')))`,
    [`CREATE INDEX IF NOT EXISTS idx_srsv_amo_wh ON stock_reservation(amo, wh)`,`CREATE INDEX IF NOT EXISTS idx_srsv_program ON stock_reservation(program_name)`]
  );
  try { await env.DB.prepare(`ALTER TABLE stock_reservation ADD COLUMN expired_date TEXT DEFAULT ''`).run(); } catch (_) {}
};
const ensureDepStockWeeklyTable = async env => {
  await ensureTable(env, "dep_stock_weekly",
    `CREATE TABLE IF NOT EXISTS dep_stock_weekly (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT DEFAULT '', ym TEXT DEFAULT '', week TEXT DEFAULT '', amo TEXT DEFAULT '', wh TEXT DEFAULT '', program_name TEXT DEFAULT '', gimmick_name TEXT DEFAULT '', open_stock REAL DEFAULT 0, weekly_request REAL DEFAULT 0, stock_opname REAL DEFAULT 0, weekly_realization REAL DEFAULT 0, weekly_remaining REAL DEFAULT 0, weekly_return REAL DEFAULT 0, weekly_gap REAL DEFAULT 0, closing_stock REAL DEFAULT 0, status TEXT DEFAULT '', balance TEXT DEFAULT '', input_status TEXT DEFAULT '', updated_at TEXT DEFAULT (datetime('now')))`,
    [`CREATE INDEX IF NOT EXISTS idx_dsw_date ON dep_stock_weekly(date)`,`CREATE INDEX IF NOT EXISTS idx_dsw_ym_week ON dep_stock_weekly(ym, week)`,`CREATE INDEX IF NOT EXISTS idx_dsw_amo_wh ON dep_stock_weekly(amo, wh)`]
  );
  try { await env.DB.prepare(`ALTER TABLE dep_stock_weekly ADD COLUMN closing_stock REAL DEFAULT 0`).run(); } catch (_) {}
};
const ensureDepStockDailyTable = env => ensureTable(env, "dep_stock_daily",
  `CREATE TABLE IF NOT EXISTS dep_stock_daily (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT DEFAULT '', ym TEXT DEFAULT '', week TEXT DEFAULT '', amo TEXT DEFAULT '', wh TEXT DEFAULT '', region TEXT DEFAULT '', sr_name TEXT DEFAULT '', program_name TEXT DEFAULT '', gimmick_name TEXT DEFAULT '', request REAL DEFAULT 0, realization REAL DEFAULT 0, remaining REAL DEFAULT 0, return_qty REAL DEFAULT 0, gap REAL DEFAULT 0, status TEXT DEFAULT '', leader_name TEXT DEFAULT '', updated_at TEXT DEFAULT (datetime('now')))`,
  [`CREATE INDEX IF NOT EXISTS idx_dsd_date ON dep_stock_daily(date)`,`CREATE INDEX IF NOT EXISTS idx_dsd_ym_week ON dep_stock_daily(ym, week)`,`CREATE INDEX IF NOT EXISTS idx_dsd_amo_wh_reg ON dep_stock_daily(amo, wh, region)`]
);
const ensureDepStockMutationTable = env => ensureTable(env, "dep_stock_mutation",
  `CREATE TABLE IF NOT EXISTS dep_stock_mutation (id INTEGER PRIMARY KEY AUTOINCREMENT, pc TEXT NOT NULL, brand TEXT NOT NULL, from_wh TEXT NOT NULL, to_wh TEXT NOT NULL, bio REAL DEFAULT 0, pack INTEGER DEFAULT 0, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  [`CREATE INDEX IF NOT EXISTS idx_dsm_pc_brand ON dep_stock_mutation(pc, brand)`]
);

async function rebuildSalesL3mSummary(env) {
  await ensureProductsTable(env); await ensureSalesDetailTable(env); await ensureSalesL3mSummaryTable(env);
  const currentYm = getCurrentYmWita();
  const maxRow = await env.DB.prepare(`SELECT sales_ym AS max_ym FROM sales_detail WHERE sales_ym >= '2000-01' AND sales_ym < ? ORDER BY sales_ym DESC LIMIT 1`).bind(currentYm).first();
  const maxYm = String(maxRow?.max_ym || "").trim(), l3mMonths = [];
  if (/^\d{4}-\d{2}$/.test(maxYm)) { const [yy, mm] = maxYm.split("-").map(Number); for (let i = 2; i >= 0; i--) { const dt = new Date(Date.UTC(yy, mm - 1 - i, 1)); l3mMonths.push(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2,"0")}`); } }
  const windowLabel = l3mMonths.length ? `${l3mMonths[0]} s/d ${l3mMonths[l3mMonths.length - 1]}` : "", monthsJson = JSON.stringify(l3mMonths);
  const { results: prodRows } = await env.DB.prepare("SELECT prod_code, stick FROM product_detail").all();
  const stickMap = new Map(); (prodRows || []).forEach(p => { const k = normKey(p.prod_code); if (k) stickMap.set(k, Number(String(p.stick || "0").trim()) || 0); });
  const custMap = new Map();
  for (const ym of l3mMonths) {
    const { results } = await env.DB.prepare(`SELECT TRIM(customer_code) AS cust, UPPER(TRIM(prod_code)) AS prod, sales_date, SUM(COALESCE(sales_qty, 0)) AS qty FROM sales_detail WHERE sales_ym = ? AND customer_code != '' GROUP BY customer_code, prod_code, sales_date`).bind(ym).all();
    for (const r of results || []) {
      const cust = String(r.cust || "").trim(); if (!cust) continue;
      let e = custMap.get(cust); if (!e) { e = { vol:0, dates:new Set() }; custMap.set(cust, e); }
      if (r.sales_date) e.dates.add(r.sales_date);
      e.vol += ((Number(r.qty) || 0) * (stickMap.get(normKey(r.prod)) || 0)) / 1e4;
    }
  }
  await env.DB.prepare("DELETE FROM sales_l3m_summary").run();
  const stmt = env.DB.prepare(`INSERT INTO sales_l3m_summary (customer_code, total_dates_l3m, total_vol_l3m, l3m_months_json, window_label, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now'))`);
  const entries = [...custMap.entries()];
  for (let i = 0; i < entries.length; i += 100) await env.DB.batch(entries.slice(i, i + 100).map(([c, v]) => stmt.bind(c, v.dates.size, v.vol, monthsJson, windowLabel)));
  return { currentYm, l3mMonths, windowLabel, cachedRows:entries.length };
}

async function archiveSalesMonthToR2(env, ym, deleteAfter = false) {
  if (!env?.ARCHIVE_BUCKET) return { ok:false, skipped:"Binding R2 (env.ARCHIVE_BUCKET) belum terhubung." };
  const targetYm = String(ym || "").trim(); if (!/^\d{4}-\d{2}$/.test(targetYm)) return { ok:false, message:"Parameter ym wajib format YYYY-MM." };
  const totalRows = Number((await env.DB.prepare("SELECT COUNT(*) AS total FROM sales_detail WHERE sales_ym = ?").bind(targetYm).first())?.total || 0);
  if (!totalRows) return { ok:true, ym:targetYm, archived:false, totalRows:0, message:"Tidak ada data di D1 untuk bulan ini." };
  const allRows = [];
  for (let off = 0; off < totalRows; off += 5000) {
    const { results } = await env.DB.prepare("SELECT * FROM sales_detail WHERE sales_ym = ? ORDER BY id ASC LIMIT 5000 OFFSET ?").bind(targetYm, off).all();
    if (!results?.length) break; allRows.push(...results);
  }
  if (allRows.length !== totalRows) return { ok:false, ym:targetYm, message:`Jumlah baris tidak cocok (${allRows.length} vs ${totalRows}).` };
  const r2Key = `archives/sales_detail/${targetYm}.json`;
  await env.ARCHIVE_BUCKET.put(r2Key, JSON.stringify({ ym:targetYm, archivedAt:new Date().toISOString(), rowCount:allRows.length, rows:allRows }), { httpMetadata:{ contentType:"application/json" } });
  let deletedFromD1 = 0; if (deleteAfter) deletedFromD1 = Number((await env.DB.prepare("DELETE FROM sales_detail WHERE sales_ym = ?").bind(targetYm).run())?.meta?.changes || 0);
  return { ok:true, ym:targetYm, archived:true, r2Key, archivedRows:allRows.length, deletedFromD1 };
}
async function archiveOneOldSalesMonthToR2(env, keep = 4) {
  if (!env?.ARCHIVE_BUCKET) return { ok:false, skipped:"Binding R2 (env.ARCHIVE_BUCKET) belum terhubung." };
  const cutoffYm = getCutoffYmWita(keep);
  const oldRow = await env.DB.prepare(`SELECT sales_ym FROM sales_detail WHERE sales_ym >= '2000-01' AND sales_ym < ? ORDER BY sales_ym ASC LIMIT 1`).bind(cutoffYm).first();
  const targetYm = String(oldRow?.sales_ym || "").trim();
  if (!targetYm) return { ok:true, cutoffYm, archived:false, message:"Tidak ada bulan lama yang perlu dipindah." };
  return { cutoffYm, ...await archiveSalesMonthToR2(env, targetYm, true) };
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
async function getProgramDetailQtyColIndex(env) {
  const mr = await env.DB.prepare("SELECT raw_json FROM program_detail WHERE uniq_id = '__META_HEADERS__'").first();
  if (!mr?.raw_json) return 11;
  try {
    const hs = JSON.parse(mr.raw_json), n = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const i1 = hs.findIndex(h => { const k = n(h); return k === "QTYGIMMICKPK" || k === "QTYGIMMICK" || k.includes("QTYGIMMICK"); });
    if (i1 !== -1) return i1;
    const i2 = hs.findIndex(h => n(h).includes("QTY")); return i2 !== -1 ? i2 : 11;
  } catch (_) { return 11; }
}
async function syncRealizationFromProgramDetail(env) {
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
      wkMap.set(k, { maxWeek:wn, openStock:toSalesNumber(w.open_stock), date:String(w.date || ""), id:Number(w.id || 0) });
  }
  const { results: srRows } = await env.DB.prepare("SELECT * FROM stock_reservation").all();
  const srStmts = (srRows || []).map(s => {
    const k = `${normKey(s.wh)}||${normKey(s.program_name)}||${normKey(s.gimmick_name)}`, wi = wkMap.get(k);
    const real = resMap.has(k) ? toSalesNumber(resMap.get(k)) : 0, resv = toSalesNumber(s.reservation), op = wi ? wi.openStock : 0, rem = resv - real, gap = resv - (op + real);
    return env.DB.prepare(`UPDATE stock_reservation SET open_stock=?, realization_total=?, remaining_budget=?, gap_input=?, status=?, balance=?, input_status=?, last_week_update=?, updated_at=datetime('now') WHERE id=?`)
      .bind(op, real, rem, gap, rem > 0 ? "Available" : "Out Of Stock", gap === 0 ? "Match" : "Need Balance", gap === 0 ? "Match" : gap > 0 ? "Less Input" : "Over Input", wi ? wi.maxWeek : 0, s.id);
  });
  for (let i = 0; i < srStmts.length; i += 100) await env.DB.batch(srStmts.slice(i, i + 100));
  return { qtyColIndex:qtyIdx, updatedDaily:dsdStmts.length, updatedWeekly:affWk.size, updatedReservation:srStmts.length };
}

async function getAllOrgUsers(env) {
  await ensureOrgEmailCol(env);
  const { results } = await env.DB.prepare(`
    SELECT nik, amo, wh, COALESCE(chanel,'') AS chanel, COALESCE(nik_leader,'') AS nik_leader, COALESCE(leader,'') AS leader,
           region, name AS name_sr, position, COALESCE(in_out,'') AS in_out, unit, whatsapp AS sr_whatsapp,
           COALESCE(email,'') AS email, COALESCE(login_date,'') AS login_date, COALESCE(device_registration,'') AS device_registration,
           COALESCE(login_location,'') AS login_location, COALESCE(profile_url,'') AS profile_url, face_descriptor
    FROM org_users
    ORDER BY
      CASE WHEN UPPER(position) IN ('SR-WS','SR-MO','SR-RT') THEN 1 WHEN UPPER(position) IN ('HOD','SPV-WS','SPV-RT') THEN 2 WHEN UPPER(position)='AREA MANAGER' THEN 3 WHEN UPPER(position)='FMS' THEN 4 WHEN UPPER(position)='MD' THEN 5 WHEN UPPER(position)='CHIEF ADMIN' THEN 6 WHEN UPPER(position) LIKE 'ADMIN%' THEN 7 WHEN UPPER(position)='DRIVER' THEN 8 ELSE 9 END,
      CASE WHEN UPPER(wh) LIKE '%BANJARMASIN%' THEN 1 WHEN UPPER(wh) LIKE '%BATULICIN%' THEN 2 WHEN UPPER(wh) LIKE '%HULU SUNGAI%' THEN 3 ELSE 4 END,
      CASE WHEN UPPER(position)='SR-WS' THEN 1 WHEN UPPER(position)='SR-MO' THEN 2 WHEN UPPER(position)='SR-RT' THEN 3 ELSE 4 END,
      nik ASC
  `).all();
  const users = (Array.isArray(results) ? results : []).map(u => ({ ...u, profile_url: cleanProfileUrl(u.profile_url) }));
  return { users, source:"D1" };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), p = url.pathname.replace(/\/+$/, ""), m = request.method;
    if (m === "OPTIONS" && url.pathname.startsWith("/api/")) return new Response(null, { status:204, headers:CORS_HEADERS });

    // PROXY PDF
    if (p === "/api/proxy-pdf" && m === "GET") {
      try {
        const tgt = (url.searchParams.get("url") || "").trim();
        if (!tgt || !/^https?:\/\//i.test(tgt)) return jsonWithCors({ ok:false, success:false, message:"Parameter url tidak valid." }, 400);
        const up = await fetch(toDirectDriveDownloadUrl(tgt), { redirect:"follow", headers:{ "User-Agent":"Mozilla/5.0" } });
        if (!up.ok) return jsonWithCors({ ok:false, success:false, message:`Upstream HTTP ${up.status}` }, up.status);
        return new Response(await up.arrayBuffer(), { status:200, headers:{ ...CORS_HEADERS, "Content-Type":up.headers.get("Content-Type")||"application/pdf", "Cache-Control":"no-store" } });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 502); }
    }

    // DEP. STOCK STATUS (SYNC + QUERY)
    const isDssSync = p === "/api/sync/dep_stock_status" || p === "/api/sync/dep-stock-status";
    const isDssApi = p === "/api/dep_stock_status" || p === "/api/dep-stock-status";
    if (isDssSync && m === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureDepStockStatusTable(env);
        const body = await request.json().catch(() => ({})), rows = Array.isArray(body.rows) ? body.rows : [];
        if (body.replace_all === true && rows.length) await env.DB.prepare("DELETE FROM dep_stock_status").run();
        if (!rows.length) return jsonWithCors({ ok:true, success:true, inserted:0 });
        const stmt = env.DB.prepare(`INSERT INTO dep_stock_status (ws_code,wh,prod_code,batch_no,prod_name,packs_per_box,ret_prod,sales_qty,stock_out_trans,ws_stock,box_qty,pack_qty,total_pack_num,avail_qty,disuse_qty,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`);
        let inserted = 0;
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100).map(raw => {
            const r = raw && typeof raw === "object" ? raw : {}, nm = buildNormalizedKeyMap(r);
            const f = (...ks) => String(pickSalesField(r, nm, ks, "")).trim();
            const n = (...ks) => toSalesNumber(pickSalesField(r, nm, ks, 0));
            return stmt.bind(f("Ws.","ws_code","Ws"),f("Wh","wh","Warehouse"),f("Prod. Code","prod_code"),f("Batch","batch_no","Batch No."),f("Prod. Name","prod_name"),n("Packs per Box","packs_per_box"),n("Ret. Prod.","ret_prod"),n("Sales","sales_qty"),n("Stock-out Trans.","stock_out_trans"),n("Ws. Stock","ws_stock"),n("Box","box_qty"),n("Pack","pack_qty"),n("Total Pack Num.","total_pack_num"),n("Avail Qty.","avail_qty"),n("Disuse Qty.","disuse_qty"));
          });
          if (batch.length) { await env.DB.batch(batch); inserted += batch.length; }
        }
        return jsonWithCors({ ok:true, success:true, inserted });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message, error:e.message }, 500); }
    }
    if (isDssApi && m === "GET") {
      try {
        await ensureDepStockStatusTable(env);
        const q = url.searchParams, wh = (q.get("wh")||q.get("ws_name")||"").trim(), ws = (q.get("ws")||q.get("ws_code")||"").trim();
        const pc = (q.get("prod_code")||"").trim(), pn = (q.get("prod_name")||"").trim(), bt = (q.get("batch")||"").trim();
        const limit = Math.min(Math.max(Number(q.get("limit")||10000), 1), 100000), offset = Math.max(Number(q.get("offset")||0), 0);
        const where = [], binds = [];
        if (wh && wh.toUpperCase()!=="ALL") { where.push("UPPER(wh)=UPPER(?)"); binds.push(wh); }
        if (ws && ws.toUpperCase()!=="ALL") { where.push("ws_code=?"); binds.push(ws); }
        if (pc) { where.push("UPPER(prod_code) LIKE UPPER(?)"); binds.push(`%${pc}%`); }
        if (pn) { where.push("UPPER(prod_name) LIKE UPPER(?)"); binds.push(`%${pn}%`); }
        if (bt) { where.push("UPPER(batch_no) LIKE UPPER(?)"); binds.push(`%${bt}%`); }
        const wsSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
        const total = Number((await env.DB.prepare(`SELECT COUNT(*) AS total FROM dep_stock_status ${wsSql}`).bind(...binds).first())?.total || 0);
        const { results } = await env.DB.prepare(`SELECT ws_code AS "Ws.",wh AS "Wh",prod_code AS "Prod. Code",batch_no AS "Batch",prod_name AS "Prod. Name",packs_per_box AS "Packs per Box",ret_prod AS "Ret. Prod.",sales_qty AS "Sales",stock_out_trans AS "Stock-out Trans.",ws_stock AS "Ws. Stock",box_qty AS "Box",pack_qty AS "Pack",total_pack_num AS "Total Pack Num.",avail_qty AS "Avail Qty.",disuse_qty AS "Disuse Qty.",updated_at FROM dep_stock_status ${wsSql} ORDER BY ws_code ASC, prod_code ASC, id ASC LIMIT ? OFFSET ?`).bind(...binds, limit, offset).all();
        const rows = results || [];
        return jsonWithCors({ ok:true, success:true, total, count:rows.length, offset, limit, nextOffset:offset+rows.length, hasMore:offset+rows.length<total, rows }, 200, getCacheHeader(url, 30));
      } catch (e) { return jsonWithCors({ ok:false, success:false, error:e.message }, 500); }
    }

    // CM EC REPORT (SYNC + QUERY WITH ORG_USERS JOIN)
    const isCmEcSync = p === "/api/sync/cm_ec" || p === "/api/sync/cm-ec";
    const isCmEcApi = p === "/api/cm_ec" || p === "/api/cm-ec";
    if (isCmEcSync && m === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureCmEcTable(env);
        const body = await request.json().catch(() => ({})), rows = Array.isArray(body.rows) ? body.rows : [];
        const rYm = String(body.replace_ym || "").trim(), rRng = Array.isArray(body.replace_range) ? body.replace_range : null;
        if (body.replace_all === true && rows.length) await env.DB.prepare("DELETE FROM cm_ec").run();
        else if (rYm) await env.DB.prepare("DELETE FROM cm_ec WHERE sales_ym=?").bind(rYm).run();
        else if (rRng?.length === 2 && rRng[0] && rRng[1]) await env.DB.prepare("DELETE FROM cm_ec WHERE sales_date>=? AND sales_date<=?").bind(String(rRng[0]).trim(), String(rRng[1]).trim()).run();
        if (!rows.length) return jsonWithCors({ ok:true, success:true, inserted:0 });
        const stmt = env.DB.prepare(`INSERT INTO cm_ec (sales_date,sales_ym,org_code,org_name,region_code,employee_id,employee_name,tetap_outlet,cm_tetap,ec_tetap,cm_dummy,ec_dummy,cm_total,ec_total,channel_high,channel_mid,channel_low,sales_qty,sales_price,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`);
        let inserted = 0;
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100).map(raw => {
            const r = raw && typeof raw === "object" ? raw : {}, nm = buildNormalizedKeyMap(r);
            const dt = normSalesDate(pickSalesField(r, nm, ["Sales Date","sales_date","Date"]));
            const f = (...ks) => String(pickSalesField(r, nm, ks, "")).trim();
            const n = (...ks) => toSalesNumber(pickSalesField(r, nm, ks, 0));
            const cmT = n("CM(Tetap)(1)","cm_tetap","CM Tetap(1)"), ecT = n("EC(Tetap)(2)","ec_tetap","EC Tetap(2)");
            const cmD = n("CM(Dummy)(3)","cm_dummy","CM Dum(3)"), ecD = n("EC(Dummy)(4)","ec_dummy","EC Dum(4)");
            const cmTot = n("CM Total (1+3)","cm_total","CM Total") || (cmT + cmD);
            const ecTot = n("EC Total (2+4)","ec_total","EC Total") || (ecT + ecD);
            return stmt.bind(dt.iso,dt.ym,f("Org. Code","org_code"),f("Org. Name","org_name"),f("Region Code","region_code","Reg","Region"),f("Employee ID","employee_id","Emp. ID","nik"),f("Employee Name","employee_name"),n("Tetap outlet","tetap_outlet","Outlet Tetap"),cmT,ecT,cmD,ecD,cmTot,ecTot,f("Channel(High)","channel_high"),f("Channel(Mid)","channel_mid"),f("Channel(Low)","channel_low","Ch. Low"),n("Sales Qty.","sales_qty","Vol Pack"),n("Sales Price","sales_price"));
          });
          if (batch.length) { await env.DB.batch(batch); inserted += batch.length; }
        }
        return jsonWithCors({ ok:true, success:true, inserted });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message, error:e.message }, 500); }
    }
    if (isCmEcApi && m === "GET") {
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
        const cRes = incTot ? await env.DB.prepare(`SELECT COUNT(*) AS total ${fromSql} ${wsSql}`).bind(...binds).first() : null;
        const dRes = await env.DB.prepare(`
          SELECT c.sales_date AS "Sales Date",
                 COALESCE(NULLIF(TRIM(u.amo),''),c.org_name,'') AS "Amo",
                 COALESCE(NULLIF(TRIM(u.wh),''),'') AS "Wh",
                 c.region_code AS "Reg",
                 c.employee_id AS "Emp. ID",
                 c.employee_name AS "Employee Name",
                 c.tetap_outlet AS "Outlet Tetap",
                 c.cm_tetap AS "CM Tetap(1)",
                 c.ec_tetap AS "EC Tetap(2)",
                 c.cm_dummy AS "CM Dum(3)",
                 c.ec_dummy AS "EC Dum(4)",
                 c.cm_total AS "CM Total",
                 c.ec_total AS "EC Total",
                 CASE WHEN c.cm_total>0 THEN ROUND((c.ec_total*100.0)/c.cm_total,0) ELSE 0 END AS "EC/CM %",
                 CASE WHEN LOWER(TRIM(COALESCE(c.channel_mid,'')))='wholesaler' THEN 'WS' ELSE 'NON WS' END AS "Ch",
                 c.channel_low AS "Ch. Low",
                 c.sales_qty AS "Vol Pack",
                 c.sales_price AS "Sales Price",
                 c.org_code AS "Org. Code",
                 c.org_name AS "Org. Name",
                 c.channel_high AS "Channel(High)",
                 c.channel_mid AS "Channel(Mid)",
                 c.region_code AS "Region",
                 c.cm_total AS "Callmade",
                 c.ec_total AS "Effective Call"
          ${fromSql} ${wsSql}
          ORDER BY c.sales_date DESC, c.region_code ASC, c.id DESC
          LIMIT ? OFFSET ?
        `).bind(...binds, limit, offset).all();
        const rows = dRes.results || [], total = cRes ? Number(cRes.total || 0) : null;
        return jsonWithCors({ ok:true, success:true, total, count:rows.length, offset, limit, nextOffset:offset+rows.length, hasMore:total!==null?(offset+rows.length<total):(rows.length===limit), rows }, 200, getCacheHeader(url, 30));
      } catch (e) { return jsonWithCors({ ok:false, success:false, error:e.message }, 500); }
    }

    // DEP. STOCK MUTATION (CLOUDFLARE D1 — REPLACE-ALL)
    if (p === "/api/dep_stock_mutation" || p === "/api/dep-stock-mutation") {
      try {
        await ensureDepStockMutationTable(env);
        if (m === "GET") {
          const { results } = await env.DB.prepare("SELECT pc, brand, from_wh, to_wh, bio, pack, updated_at FROM dep_stock_mutation ORDER BY id ASC").all();
          return jsonWithCors({ ok:true, success:true, rows:results || [] }, 200, { "Cache-Control":"no-store" });
        }
        if (m === "PUT" || m === "POST") {
          if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
          const body = await request.json().catch(() => ({})), rows = Array.isArray(body.rows) ? body.rows : [];
          const stmts = [env.DB.prepare("DELETE FROM dep_stock_mutation")];
          for (const r of rows) {
            if (!r?.brand || !r?.from_wh || !r?.to_wh) continue;
            stmts.push(env.DB.prepare("INSERT INTO dep_stock_mutation (pc, brand, from_wh, to_wh, bio, pack, updated_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))")
              .bind(String(r.pc || "2026").trim(), String(r.brand).trim(), String(r.from_wh).trim(), String(r.to_wh).trim(), Number(r.bio) || 0, Math.round(Number(r.pack) || 0)));
          }
          await env.DB.batch(stmts);
          return jsonWithCors({ ok:true, success:true, saved:stmts.length - 1 }, 200);
        }
        return jsonWithCors({ ok:false, success:false, message:"Method not allowed" }, 405);
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }

    // CUST DETAIL
    const isCustSync = p === "/api/sync/cust_detail" || p === "/api/sync/cust-detail";
    const isCustApi = p === "/api/cust_detail" || p === "/api/cust-detail";
    const isCustItem = p.startsWith("/api/cust_detail/") || p.startsWith("/api/cust-detail/");
    const custBind = (r, nm) => {
      const g = (...ks) => String(pickSalesField(r, nm, ks, "")).trim();
      return [g("Amo","amo"),g("Ws. Name","ws_name","WH"),g("Region","region","REG"),g("City","city"),g("MD Region","md_region"),g("MD Area","md_area"),g("Customer","customer"),g("Company","company"),g("Repre.","repre"),g("MDM BP No.","mdm_bp_no"),g("Address","address"),g("Phone","phone"),g("Ch","ch","CH"),g("Cycle","cycle"),g("Kpp Status","kpp_status"),g("Package","package"),g("Prov","prov"),g("Kab","kab"),g("Kec","kec"),g("Kel","kel"),g("Latlong","latlong"),g("Leader Name","leader_name","Leader"),g("SR Nik","sr_nik","Nik"),g("SR Name","sr_name","Nama SR"),g("RTW","rtw"),g("Profile","profile"),g("Virtual OTP","virtual_otp"),g("Salesman OTP","salesman_otp"),g("OTP Status","otp_status"),g("Ktp","ktp","KTP"),g("Nik Ktp","nik_ktp","KTP ID"),g("Trigger_WA","trigger_wa"),g("OTP_Kirim","otp_kirim"),g("OTP_Balasan","otp_balasan")];
    };
    if (isCustSync && m === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureCustDetailTable(env); const body = await request.json(), rows = Array.isArray(body.rows) ? body.rows : [];
        if (body.replace_all === true && rows.length > 0) await env.DB.prepare("DELETE FROM cust_detail").run();
        const stmt = env.DB.prepare(`INSERT INTO cust_detail (amo,ws_name,region,city,md_region,md_area,customer,company,repre,mdm_bp_no,address,phone,ch,cycle,kpp_status,package,prov,kab,kec,kel,latlong,leader_name,sr_nik,sr_name,rtw,profile,virtual_otp,salesman_otp,otp_status,ktp,nik_ktp,trigger_wa,otp_kirim,otp_balasan,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`);
        let inserted = 0; for (let i = 0; i < rows.length; i += 100) { const b = rows.slice(i, i + 100).map(r => stmt.bind(...custBind(r || {}, buildNormalizedKeyMap(r || {})))); await env.DB.batch(b); inserted += b.length; }
        return jsonWithCors({ ok:true, success:true, inserted });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }
    if (isCustApi && m === "GET") {
      try {
        await ensureCustDetailTable(env); const q = url.searchParams, conds = [], binds = [];
        const add = (col, v) => { const x = (v || "").trim().toUpperCase(); if (x && x !== "ALL") { conds.push(`UPPER(${col})=?`); binds.push(x); } };
        add("amo", q.get("amo")); add("ws_name", q.get("ws_name") || q.get("wh")); add("region", q.get("region")); add("ch", q.get("ch"));
        const mode = (q.get("mode") || "").trim().toLowerCase(), cols = mode === "map" ? "customer,company,region,ch,kpp_status,latlong,profile" : "*";
        const { results } = await env.DB.prepare(`SELECT ${cols} FROM cust_detail ${conds.length ? "WHERE " + conds.join(" AND ") : ""} ORDER BY id ASC`).bind(...binds).all();
        return jsonWithCors({ ok:true, success:true, mode:mode||"full", rows:results||[] }, 200, getCacheHeader(url, mode === "map" ? 60 : 0));
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }
    if (isCustApi && m === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureCustDetailTable(env); const r = await request.json();
        const res = await env.DB.prepare(`INSERT INTO cust_detail (amo,ws_name,region,city,md_region,md_area,customer,company,repre,mdm_bp_no,address,phone,ch,cycle,kpp_status,package,prov,kab,kec,kel,latlong,leader_name,sr_nik,sr_name,rtw,profile,virtual_otp,salesman_otp,otp_status,ktp,nik_ktp,trigger_wa,otp_kirim,otp_balasan,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`).bind(...custBind(r || {}, buildNormalizedKeyMap(r || {}))).run();
        return jsonWithCors({ ok:true, success:true, id:res.meta?.last_row_id || null });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }
    if (isCustItem && (m === "PUT" || m === "DELETE")) {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureCustDetailTable(env); const idNum = Number(p.replace(/^\/api\/(cust_detail|cust-detail)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok:false, success:false, message:"ID tidak valid." }, 400);
        if (!await env.DB.prepare("SELECT id FROM cust_detail WHERE id=?").bind(idNum).first()) return jsonWithCors({ ok:false, success:false, message:"Data customer tidak ditemukan." }, 404);
        if (m === "DELETE") { await env.DB.prepare("DELETE FROM cust_detail WHERE id=?").bind(idNum).run(); return jsonWithCors({ ok:true, success:true, deletedId:idNum }); }
        const r = await request.json();
        await env.DB.prepare(`UPDATE cust_detail SET amo=?,ws_name=?,region=?,city=?,md_region=?,md_area=?,customer=?,company=?,repre=?,mdm_bp_no=?,address=?,phone=?,ch=?,cycle=?,kpp_status=?,package=?,prov=?,kab=?,kec=?,kel=?,latlong=?,leader_name=?,sr_nik=?,sr_name=?,rtw=?,profile=?,virtual_otp=?,salesman_otp=?,otp_status=?,ktp=?,nik_ktp=?,trigger_wa=?,otp_kirim=?,otp_balasan=?,updated_at=datetime('now') WHERE id=?`).bind(...custBind(r || {}, buildNormalizedKeyMap(r || {})), idNum).run();
        return jsonWithCors({ ok:true, success:true, id:idNum });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }

    // OPLAN TARGETS
    if (p === "/api/oplan_targets") {
      try {
        await ensureOplanTargetsTable(env);
        if (m === "GET") {
          const { results } = await env.DB.prepare("SELECT target_key, target_val FROM oplan_targets").all(), targets = {};
          for (const r of results || []) targets[String(r.target_key || "")] = Number(r.target_val) || 0;
          return jsonWithCors({ ok:true, success:true, targets }, 200, { "Cache-Control":"no-store" });
        }
        if (m === "POST" || m === "PUT") {
          if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
          const body = await request.json(), stmt = env.DB.prepare(`INSERT INTO oplan_targets (target_key, target_val, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(target_key) DO UPDATE SET target_val=excluded.target_val, updated_at=datetime('now')`);
          let entries = [];
          if (body?.targets && typeof body.targets === "object" && !Array.isArray(body.targets)) entries = Object.entries(body.targets).map(([k, v]) => [normKey(k), Math.max(0, Math.round(Number(v) || 0))]).filter(([k]) => k);
          else if (Array.isArray(body?.rows)) entries = body.rows.map(r => [normKey(r?.target_key || r?.key), Math.max(0, Math.round(Number(r?.target_val ?? r?.val ?? 0) || 0))]).filter(([k]) => k);
          else { const k = normKey(body?.target_key || body?.key); if (!k) return jsonWithCors({ ok:false, success:false, message:"target_key wajib diisi." }, 400); await stmt.bind(k, Math.max(0, Math.round(Number(body?.target_val ?? body?.val ?? 0) || 0))).run(); return jsonWithCors({ ok:true, success:true, target_key:k }); }
          if (!entries.length) return jsonWithCors({ ok:false, success:false, message:"targets kosong." }, 400);
          for (let i = 0; i < entries.length; i += 100) await env.DB.batch(entries.slice(i, i + 100).map(([k, v]) => stmt.bind(k, v)));
          return jsonWithCors({ ok:true, success:true, saved:entries.length });
        }
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }

    // REROUTE PROJECTS
    const isRerouteApi = p === "/api/reroute_projects" || p === "/api/reroute-projects";
    const isRerouteItem = p.startsWith("/api/reroute_projects/") || p.startsWith("/api/reroute-projects/");
    if (isRerouteApi && m === "GET") {
      try { await ensureRerouteProjectsTable(env); const { results } = await env.DB.prepare(`SELECT id,project_name,filters_json,notes,row_count,created_by,created_at,updated_at FROM reroute_projects ORDER BY updated_at DESC, id DESC`).all(); return jsonWithCors({ ok:true, success:true, projects:results||[] }); }
      catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }
    if (isRerouteApi && m === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureRerouteProjectsTable(env); const b = await request.json(), name = String(b.project_name || "").trim();
        if (!name) return jsonWithCors({ ok:false, success:false, message:"Nama Project wajib diisi." }, 400);
        if (await env.DB.prepare("SELECT id FROM reroute_projects WHERE UPPER(TRIM(project_name))=UPPER(TRIM(?)) LIMIT 1").bind(name).first()) return jsonWithCors({ ok:false, success:false, message:`Nama Project "${name}" sudah ada.` }, 409);
        const rows = Array.isArray(b.rows) ? b.rows : [];
        const res = await env.DB.prepare(`INSERT INTO reroute_projects (project_name,filters_json,notes,row_count,rows_json,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,datetime('now'),datetime('now'))`).bind(name, JSON.stringify(b.filters||{}), String(b.notes||"").trim(), rows.length, JSON.stringify(rows), String(b.created_by||"").trim()).run();
        return jsonWithCors({ ok:true, success:true, id:res.meta?.last_row_id||null, project_name:name, row_count:rows.length });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }
    if (isRerouteItem) {
      try {
        await ensureRerouteProjectsTable(env); const idNum = Number(p.replace(/^\/api\/(reroute_projects|reroute-projects)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok:false, success:false, message:"ID tidak valid." }, 400);
        const ex = await env.DB.prepare("SELECT * FROM reroute_projects WHERE id=?").bind(idNum).first();
        if (!ex) return jsonWithCors({ ok:false, success:false, message:"Project tidak ditemukan." }, 404);
        if (m === "GET") {
          let rows = [], filters = {}; try { rows = JSON.parse(ex.rows_json || "[]"); } catch (_) {} try { filters = JSON.parse(ex.filters_json || "{}"); } catch (_) {}
          return jsonWithCors({ ok:true, success:true, project:{ id:ex.id, project_name:ex.project_name, notes:ex.notes||"", row_count:Number(ex.row_count||rows.length), filters, rows, created_by:ex.created_by||"", created_at:ex.created_at, updated_at:ex.updated_at } });
        }
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        if (m === "DELETE") { await env.DB.prepare("DELETE FROM reroute_projects WHERE id=?").bind(idNum).run(); return jsonWithCors({ ok:true, success:true, deletedId:idNum }); }
        if (m === "PUT") {
          const b = await request.json(), name = String(b.project_name ?? ex.project_name).trim();
          if (!name) return jsonWithCors({ ok:false, success:false, message:"Nama Project tidak boleh kosong." }, 400);
          if (await env.DB.prepare("SELECT id FROM reroute_projects WHERE UPPER(TRIM(project_name))=UPPER(TRIM(?)) AND id!=? LIMIT 1").bind(name, idNum).first()) return jsonWithCors({ ok:false, success:false, message:`Nama Project "${name}" sudah dipakai.` }, 409);
          const rows = Array.isArray(b.rows) ? b.rows : null, notes = b.notes !== undefined ? String(b.notes||"").trim() : (ex.notes||"");
          if (rows !== null) await env.DB.prepare(`UPDATE reroute_projects SET project_name=?,notes=?,row_count=?,rows_json=?,updated_at=datetime('now') WHERE id=?`).bind(name, notes, rows.length, JSON.stringify(rows), idNum).run();
          else await env.DB.prepare(`UPDATE reroute_projects SET project_name=?,notes=?,updated_at=datetime('now') WHERE id=?`).bind(name, notes, idNum).run();
          return jsonWithCors({ ok:true, success:true, id:idNum, project_name:name, row_count:rows!==null?rows.length:ex.row_count });
        }
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }

    // PRODUCT DETAIL
    const isProdApi = p === "/api/product_detail" || p === "/api/products";
    const isProdBulk = p === "/api/product_detail/bulk" || p === "/api/products/bulk";
    const isProdSeed = p === "/api/product_detail/seed" || p === "/api/products/seed";
    const isProdItem = (p.startsWith("/api/product_detail/") || p.startsWith("/api/products/")) && !isProdBulk && !isProdSeed;
    const upsertProdSql = `INSERT INTO product_detail (prod_code,prod_name,pack_box,stick,factory,fam,prod_status,brand_status,brand_focus,updated_at) VALUES (?,?,?,?,?,?,?,?,?,datetime('now')) ON CONFLICT(prod_code) DO UPDATE SET prod_name=excluded.prod_name,pack_box=excluded.pack_box,stick=excluded.stick,factory=excluded.factory,fam=excluded.fam,prod_status=excluded.prod_status,brand_status=excluded.brand_status,brand_focus=excluded.brand_focus,updated_at=datetime('now')`;
    const prodBind = i => [String(i["Prod. Code"]||"").trim(),String(i["Prod. Name"]||"").trim(),String(i["Pack/ Box"]??"").trim(),String(i["Stick"]??"").trim(),String(i["FACTORY"]??i["Proper Factory"]??"").trim(),String(i["FAM"]??i["Brand Fam"]??"").trim(),String(i["Prod. Status"]||"Existing").trim(),String(i["Brand Status"]||"Active").trim(),String(i["Brand Focus"]||"MEDIUM").trim().toUpperCase()];
    if (isProdApi && m === "GET") { try { await ensureProductsTable(env); const { results } = await env.DB.prepare("SELECT prod_code,prod_name,pack_box,stick,factory,fam,prod_status,brand_status,brand_focus FROM product_detail ORDER BY rowid ASC").all(); return jsonWithCors((results||[]).map(mapProductRowToQmaps), 200, getCacheHeader(url, 60)); } catch (e) { return jsonWithCors({ success:false, error:e.message }, 500); } }
    if (isProdBulk && m === "POST") { try { await ensureProductsTable(env); const items = await request.json(); if (!Array.isArray(items)) return jsonWithCors({ ok:false, error:"Body harus array JSON." }, 400); const stmt = env.DB.prepare(upsertProdSql), batch = items.filter(i => i && String(i["Prod. Code"]||"").trim()).map(i => stmt.bind(...prodBind(i))); if (batch.length) await env.DB.batch(batch); return jsonWithCors({ ok:true, imported:batch.length }); } catch (e) { return jsonWithCors({ ok:false, error:e.message }, 500); } }
    if (isProdApi && m === "POST") { try { await ensureProductsTable(env); const i = await request.json(), code = String(i["Prod. Code"]||"").trim(); if (!code) return jsonWithCors({ ok:false, error:"Prod. Code wajib diisi." }, 400); await env.DB.prepare(upsertProdSql).bind(...prodBind(i)).run(); return jsonWithCors({ ok:true, code }); } catch (e) { return jsonWithCors({ ok:false, error:e.message }, 500); } }
    if (isProdItem && m === "PUT") { try { await ensureProductsTable(env); const code = decodeURIComponent(p.replace(/^\/api\/(product_detail|products)\//, "")).trim(); if (!code) return jsonWithCors({ ok:false, error:"Prod. Code wajib diisi." }, 400); const i = await request.json(), vals = prodBind(i); await env.DB.prepare(`UPDATE product_detail SET prod_name=?,pack_box=?,stick=?,factory=?,fam=?,prod_status=?,brand_status=?,brand_focus=?,updated_at=datetime('now') WHERE prod_code=?`).bind(...vals.slice(1), code).run(); return jsonWithCors({ ok:true, code }); } catch (e) { return jsonWithCors({ ok:false, error:e.message }, 500); } }
    if (isProdSeed && m === "GET") return jsonWithCors({ ok:false, error:"data/mapping-brand.json sudah dihapus. Gunakan /api/product_detail/bulk." }, 410);

    // CF PROXY (AUTO-DETECT CONTENT-TYPE FOR WORKER UPLOAD + ARRAYBUFFER)
    if (url.pathname.startsWith("/api/cf-proxy/")) {
      try {
        if (/\/d1\/database\/[^/]+\/query$/i.test(url.pathname) && m === "POST" && env?.DB) {
          const payload = await request.json().catch(() => null); if (!payload) return jsonWithCors({ success:false, errors:[{ message:"Body JSON tidak valid." }], result:[] }, 400);
          const sql = String(payload.sql || "").trim(), params = Array.isArray(payload.params) ? payload.params : [];
          if (!sql) return jsonWithCors({ success:false, errors:[{ message:"SQL kosong." }], result:[] }, 400);
          try { const out = await (params.length ? env.DB.prepare(sql).bind(...params) : env.DB.prepare(sql)).all(); return jsonWithCors({ result:[{ results:out?.results||[], success:true, meta:out?.meta||{} }], success:true, errors:[], messages:[] }, 200, { "Cache-Control":"no-store" }); }
          catch (de) { return jsonWithCors({ result:[], success:false, errors:[{ message:de.message }], messages:[] }, 400); }
        }
        const auth = request.headers.get("Authorization"); if (!auth) return jsonWithCors({ success:false, error:"Missing Authorization header" }, 401);
        const cfPath = url.pathname.replace("/api/cf-proxy", "");
        let ct = request.headers.get("Content-Type") || "";
        const rawBody = ["GET", "HEAD"].includes(m) ? undefined : await request.arrayBuffer();
        if (m === "PUT" && /\/workers\/scripts\/[^/]+$/i.test(cfPath) && !/(javascript|multipart\/form-data)/i.test(ct)) {
          const preview = rawBody ? new TextDecoder().decode(rawBody.slice(0, 80)) : "";
          ct = /^--/.test(preview.trimStart()) ? ct : "application/javascript";
        }
        if (!ct) ct = "application/json";
        const cfRes = await fetch(`https://api.cloudflare.com/client/v4${cfPath}${url.search}`, { method:m, headers:{ Authorization:auth, "Content-Type":ct }, body:rawBody });
        return new Response(await cfRes.text(), { status:cfRes.status, headers:{ ...CORS_HEADERS, "Content-Type":cfRes.headers.get("Content-Type")||"application/json" } });
      } catch (e) { return jsonWithCors({ success:false, error:e.message }, 502); }
    }

    // USERS, EMAIL & FACE
    const emailMatch = p.match(/^\/api\/users\/([^/]+)\/email$/);
    if (emailMatch && m === "POST") {
      try {
        await ensureOrgEmailCol(env);
        const nik = decodeURIComponent(emailMatch[1]).trim();
        const { email = "" } = await request.json().catch(() => ({}));
        const cleanEmail = String(email).trim().toLowerCase();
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
        const user = await env.DB.prepare(`SELECT nik,name,position,region,wh,amo,unit,whatsapp,COALESCE(email,'') AS email,COALESCE(profile_url,'') AS profileUrl,face_descriptor,allowed_regions,is_supervisor_or_above,updated_at FROM org_users WHERE nik=?`).bind(nik).first();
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

    // SALES DETAIL + L3M + R2 ARCHIVES
    const isSalesSync = p === "/api/sync/sales_detail" || p === "/api/sync/sales-detail";
    const isL3mRebuild = ["/api/sales_detail/rebuild_l3m_summary","/api/sales-detail/rebuild_l3m_summary","/api/sales_detail/rebuild-l3m-summary","/api/sales-detail/rebuild-l3m-summary"].includes(p);
    const isL3mGet = ["/api/sales_detail/l3m_summary","/api/sales-detail/l3m_summary","/api/sales_detail/l3m-summary","/api/sales-detail/l3m-summary"].includes(p);
    const isSalesApi = p === "/api/sales_detail" || p === "/api/sales-detail";
    if (isSalesSync && m === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureSalesDetailTable(env); const body = await request.json(), rows = Array.isArray(body.rows) ? body.rows : [];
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
    if (isL3mRebuild && m === "POST") { try { if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401); return jsonWithCors({ ok:true, success:true, ...await rebuildSalesL3mSummary(env) }); } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); } }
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
      try { if (!env?.ARCHIVE_BUCKET) return jsonWithCors({ ok:false, message:"Binding R2 belum terhubung." }, 500); const list = await env.ARCHIVE_BUCKET.list({ prefix:"archives/sales_detail/" }); return jsonWithCors({ ok:true, cutoffYm:getCutoffYmWita(4), files:(list.objects||[]).map(o => ({ key:o.key, ym:o.key.replace(/^archives\/sales_detail\//,"").replace(/\.json$/,""), sizeBytes:o.size, uploadedAt:o.uploaded })) }); }
      catch (e) { return jsonWithCors({ ok:false, message:e.message }, 500); }
    }
    if (p === "/api/sales_detail/archive" && m === "POST") {
      try { if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, message:"Unauthorized" }, 401); const b = await request.json().catch(()=>({})), ym = String(b.ym||"").trim(), res = ym ? await archiveSalesMonthToR2(env, ym, b.delete_after_archive===true) : await archiveOneOldSalesMonthToR2(env, Number(b.keep_months||4)); return jsonWithCors(res, res.ok?200:500); }
      catch (e) { return jsonWithCors({ ok:false, message:e.message }, 500); }
    }
    if (p.startsWith("/api/sales_detail/archive/") && m === "GET") {
      try { if (!env?.ARCHIVE_BUCKET) return jsonWithCors({ ok:false, message:"Binding R2 belum terhubung." }, 500); const ym = p.replace("/api/sales_detail/archive/","").trim(); if (!/^\d{4}-\d{2}$/.test(ym)) return jsonWithCors({ ok:false, message:"Format ym harus YYYY-MM." }, 400); const obj = await env.ARCHIVE_BUCKET.get(`archives/sales_detail/${ym}.json`); if (!obj) return jsonWithCors({ ok:false, message:`Arsip ${ym} tidak ditemukan.` }, 404); return new Response(obj.body, { status:200, headers:{ ...CORS_HEADERS, "Content-Type":"application/json" } }); }
      catch (e) { return jsonWithCors({ ok:false, message:e.message }, 500); }
    }

    // PROGRAM DETAIL
    const isPdSync = p === "/api/sync/program_detail" || p === "/api/sync/program-detail";
    const isPdApi = p === "/api/program_detail" || p === "/api/program-detail";
    const isPdItem = p.startsWith("/api/program_detail/") || p.startsWith("/api/program-detail/");
    if (isPdSync && m === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureProgramDetailTable(env); const b = await request.json(), hs = Array.isArray(b.headers)?b.headers:[], rows = Array.isArray(b.rows)?b.rows:[];
        const stmt = env.DB.prepare(`INSERT OR REPLACE INTO program_detail (uniq_id,tanggal,amo,wh,reg,salesman,program,reward,cust_id,cust_name,raw_json) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
        if (hs.length) await stmt.bind("__META_HEADERS__","","","","","","","","","",JSON.stringify(hs)).run();
        let inserted = 0; for (let i = 0; i < rows.length; i += 100) { const batch = rows.slice(i, i + 100).map(r => stmt.bind(String(r.uniq_id||""),String(r.tanggal||""),normKey(r.amo),normKey(r.wh),normKey(r.reg),normKey(r.salesman),normKey(r.program),normKey(r.reward),String(r.cust_id||"").trim(),normKey(r.cust_name),JSON.stringify(Array.isArray(r.rawRow)?r.rawRow:[]))); await env.DB.batch(batch); inserted += batch.length; }
        let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok:true, success:true, inserted, realizationSync });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }
    if (isPdApi && m === "GET") {
      try {
        await ensureProgramDetailTable(env); const q = url.searchParams, conds = ["uniq_id != '__META_HEADERS__'"], params = [];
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
        await ensureProgramDetailTable(env); const uid = decodeURIComponent(p.replace(/^\/api\/(program_detail|program-detail)\//, "")).trim();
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

    // STOCK RESERVATION
    const isSrSync = p === "/api/sync/stock_reservation" || p === "/api/sync/stock-reservation";
    const isSrApi = p === "/api/stock_reservation" || p === "/api/stock-reservation";
    const isSrItem = p.startsWith("/api/stock_reservation/") || p.startsWith("/api/stock-reservation/");
    if (isSrSync && m === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureStockReservationTable(env); const b = await request.json(), rows = Array.isArray(b.rows)?b.rows:[];
        if (b.replace_all === true && rows.length) await env.DB.prepare("DELETE FROM stock_reservation").run();
        const stmt = env.DB.prepare(`INSERT INTO stock_reservation (amo,wh,program_name,gimmick_name,reservation,open_stock,realization_total,remaining_budget,gap_input,status,balance,input_status,expired_date,last_week_update,reservation_date,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`);
        let inserted = 0;
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100).map(r => stmt.bind(String(r.amo??r.Amo??"").trim(),String(r.wh??r.Wh??"").trim(),String(r.program_name??r["Program Name"]??"").trim(),String(r.gimmick_name??r["Gimmick Name"]??"").trim(),toSalesNumber(r.reservation??r.Resevation??r.Reservation??0),toSalesNumber(r.open_stock??r["Open Stock"]??0),toSalesNumber(r.realization_total??r["Realization Total"]??0),toSalesNumber(r.remaining_budget??r["Remaining Budget"]??0),toSalesNumber(r.gap_input??r["Gap Input"]??0),String(r.status??r.Status??"").trim(),String(r.balance??r.Balance??"").trim(),String(r.input_status??r["Input Status"]??"").trim(),String(r.expired_date??r["Expired Date"]??"").trim(),toSalesNumber(r.last_week_update??r["Last Week Update"]??0),String(r.reservation_date??r["Reservation Date"]??"").trim()));
          if (batch.length) { await env.DB.batch(batch); inserted += batch.length; }
        }
        let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok:true, success:true, inserted, realizationSync });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }
    if (isSrApi && m === "GET") {
      try {
        await ensureStockReservationTable(env); await ensureDepStockWeeklyTable(env); await ensureProgramDetailTable(env);
        const qtyIdx = await getProgramDetailQtyColIndex(env);
        const [srRes, wkRes, pdRes] = await Promise.all([env.DB.prepare("SELECT * FROM stock_reservation ORDER BY id ASC").all(), env.DB.prepare("SELECT wh,program_name,gimmick_name,week,open_stock,date,id FROM dep_stock_weekly").all(), env.DB.prepare("SELECT wh,program,reward,raw_json FROM program_detail WHERE uniq_id!='__META_HEADERS__'").all()]);
        const wkMap = new Map(), realMap = new Map();
        for (const w of wkRes.results||[]) { const k = `${normKey(w.wh)}||${normKey(w.program_name)}||${normKey(w.gimmick_name)}`, wn = toSalesNumber(w.week), cur = wkMap.get(k); if (!cur || wn > cur.maxWeek || (wn === cur.maxWeek && (String(w.date||"") > cur.date || (String(w.date||"") === cur.date && Number(w.id||0) > cur.id)))) wkMap.set(k, { maxWeek:wn, openStock:toSalesNumber(w.open_stock), date:String(w.date||""), id:Number(w.id||0) }); }
        for (const pd of pdRes.results||[]) { const k = `${normKey(pd.wh)}||${normKey(pd.program)}||${normKey(pd.reward)}`; let q = 0; try { q = toSalesNumber(JSON.parse(pd.raw_json||"[]")[qtyIdx]); } catch (_) {} if (q) realMap.set(k, (realMap.get(k)||0)+q); }
        const rows = (srRes.results||[]).map(s => { const k = `${normKey(s.wh)}||${normKey(s.program_name)}||${normKey(s.gimmick_name)}`, wi = wkMap.get(k), resv = toSalesNumber(s.reservation), op = wi?wi.openStock:0, rl = realMap.has(k)?toSalesNumber(realMap.get(k)):0, rem = resv-rl, gap = resv-(op+rl); return { ...s, open_stock:op, realization_total:rl, remaining_budget:rem, gap_input:gap, status:rem>0?"Available":"Out Of Stock", balance:gap===0?"Match":"Need Balance", input_status:gap===0?"Match":gap>0?"Less Input":"Over Input", last_week_update:wi?wi.maxWeek:0 }; });
        return jsonWithCors({ ok:true, success:true, rows });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }
    if ((isSrApi && m === "POST") || (isSrItem && m === "PUT")) {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureStockReservationTable(env); const r = await request.json();
        const vals = [String(r.amo??"").trim(),String(r.wh??"").trim(),String(r.program_name??"").trim(),String(r.gimmick_name??"").trim(),toSalesNumber(r.reservation),toSalesNumber(r.open_stock),toSalesNumber(r.realization_total),toSalesNumber(r.remaining_budget),toSalesNumber(r.gap_input),String(r.status??"").trim(),String(r.balance??"").trim(),String(r.input_status??"").trim(),String(r.expired_date??"").trim(),toSalesNumber(r.last_week_update),String(r.reservation_date??"").trim()];
        let id = null;
        if (m === "POST") id = (await env.DB.prepare(`INSERT INTO stock_reservation (amo,wh,program_name,gimmick_name,reservation,open_stock,realization_total,remaining_budget,gap_input,status,balance,input_status,expired_date,last_week_update,reservation_date,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`).bind(...vals).run()).meta?.last_row_id || null;
        else { id = Number(p.replace(/^\/api\/(stock_reservation|stock-reservation)\//, "").trim()); if (!id) return jsonWithCors({ ok:false, success:false, message:"ID tidak valid." }, 400); await env.DB.prepare(`UPDATE stock_reservation SET amo=?,wh=?,program_name=?,gimmick_name=?,reservation=?,open_stock=?,realization_total=?,remaining_budget=?,gap_input=?,status=?,balance=?,input_status=?,expired_date=?,last_week_update=?,reservation_date=?,updated_at=datetime('now') WHERE id=?`).bind(...vals, id).run(); }
        let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok:true, success:true, id, realizationSync });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }

    // DEP. STOCK WEEKLY
    const isDswSync = p === "/api/sync/dep_stock_weekly" || p === "/api/sync/dep-stock-weekly";
    const isDswApi = p === "/api/dep_stock_weekly" || p === "/api/dep-stock-weekly";
    const isDswItem = p.startsWith("/api/dep_stock_weekly/") || p.startsWith("/api/dep-stock-weekly/");
    if (isDswSync && m === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureDepStockWeeklyTable(env); const b = await request.json(), rows = Array.isArray(b.rows)?b.rows:[];
        if (b.replace_all === true && rows.length) await env.DB.prepare("DELETE FROM dep_stock_weekly").run();
        const stmt = env.DB.prepare(`INSERT INTO dep_stock_weekly (date,ym,week,amo,wh,program_name,gimmick_name,open_stock,weekly_request,stock_opname,weekly_realization,weekly_remaining,weekly_return,weekly_gap,closing_stock,status,balance,input_status,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`);
        let inserted = 0;
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100).map(r => { const dt = normSalesDate(r.date??r.DATE??r.Date??""); return stmt.bind(dt.iso,dt.ym,String(r.week??r.Week??"").trim(),String(r.amo??r.Amo??"").trim(),String(r.wh??r.Wh??"").trim(),String(r.program_name??r["Program Name"]??"").trim(),String(r.gimmick_name??r["Gimmick Name"]??"").trim(),toSalesNumber(r.open_stock??r["Open Stock"]??0),toSalesNumber(r.weekly_request??r["Weekly Request"]??0),toSalesNumber(r.stock_opname??r["Stock Opname"]??0),toSalesNumber(r.weekly_realization??r["Weekly Realization"]??0),toSalesNumber(r.weekly_remaining??r["Weekly Remaining"]??0),toSalesNumber(r.weekly_return??r["Weekly Return"]??0),toSalesNumber(r.weekly_gap??r["Weekly Gap"]??0),toSalesNumber(r.closing_stock??r["Closing Stock"]??0),String(r.status??r.Status??"").trim(),String(r.balance??r.Balance??"").trim(),String(r.input_status??r["Input Status"]??"").trim()); });
          if (batch.length) { await env.DB.batch(batch); inserted += batch.length; }
        }
        let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok:true, success:true, inserted, realizationSync });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }
    if (isDswApi && m === "GET") {
      try {
        await ensureDepStockWeeklyTable(env); await ensureDepStockDailyTable(env); await ensureProgramDetailTable(env);
        const qtyIdx = await getProgramDetailQtyColIndex(env);
        const [wRes, dRes, pRes] = await Promise.all([env.DB.prepare("SELECT * FROM dep_stock_weekly ORDER BY CAST(COALESCE(NULLIF(TRIM(week),''),'0') AS INTEGER) DESC, wh ASC, status ASC, date DESC, id DESC LIMIT 10000").all(), env.DB.prepare("SELECT wh,week,program_name,gimmick_name,request,return_qty FROM dep_stock_daily").all(), env.DB.prepare("SELECT tanggal,wh,program,reward,raw_json FROM program_detail WHERE uniq_id!='__META_HEADERS__'").all()]);
        const reqM = new Map(), retM = new Map(), realM = new Map();
        for (const d of dRes.results||[]) { const k = `${normKey(d.wh)}||${String(Number(String(d.week||"").trim())||"")}||${normKey(d.program_name)}||${normKey(d.gimmick_name)}`, rq = toSalesNumber(d.request), rt = toSalesNumber(d.return_qty); if (rq) reqM.set(k,(reqM.get(k)||0)+rq); if (rt) retM.set(k,(retM.get(k)||0)+rt); }
        for (const pd of pRes.results||[]) { const wk = getIsoWeekFromDate(pd.tanggal); if (!wk) continue; const k = `${normKey(pd.wh)}||${wk}||${normKey(pd.program)}||${normKey(pd.reward)}`; let q = 0; try { q = toSalesNumber(JSON.parse(pd.raw_json||"[]")[qtyIdx]); } catch (_) {} if (q) realM.set(k,(realM.get(k)||0)+q); }
        const rows = (wRes.results||[]).map(w => { const k = `${normKey(w.wh)}||${String(Number(String(w.week||"").trim())||"")}||${normKey(w.program_name)}||${normKey(w.gimmick_name)}`, op0 = toSalesNumber(w.open_stock), rq = reqM.get(k)||0, rt = retM.get(k)||0, rl = realM.get(k)||0, op = op0-rq+rt, rm = rq-rl, gp = rt===0?rq-(rl+rm+rt):rt-rm; return { ...w, closing_stock:toSalesNumber(w.closing_stock), weekly_request:rq, stock_opname:op, weekly_realization:rl, weekly_remaining:rm, weekly_return:rt, weekly_gap:gp, status:(op+rm)>0?"Available":"Out Of Stock", balance:gp===0?"Match":"Need Balance", input_status:gp===0?"Match":gp<0?"Less Input":"Over Input" }; });
        return jsonWithCors({ ok:true, success:true, rows });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }
    if ((isDswApi && m === "POST") || (isDswItem && (m === "PUT" || m === "DELETE"))) {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureDepStockWeeklyTable(env); await ensureStockReservationTable(env);
        const idNum = m === "POST" ? 0 : Number(p.replace(/^\/api\/(dep_stock_weekly|dep-stock-weekly)\//, "").trim());
        if (m !== "POST" && !idNum) return jsonWithCors({ ok:false, success:false, message:"ID tidak valid." }, 400);
        if (m === "DELETE") {
          if (!await env.DB.prepare("SELECT id FROM dep_stock_weekly WHERE id=?").bind(idNum).first()) return jsonWithCors({ ok:false, success:false, message:"Data tidak ditemukan." }, 404);
          await env.DB.prepare("DELETE FROM dep_stock_weekly WHERE id=?").bind(idNum).run();
          let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
          return jsonWithCors({ ok:true, success:true, deletedId:idNum, realizationSync });
        }
        const r = await request.json(), dt = normSalesDate(r.date??""), wk = String(r.week??"").trim(), wh = String(r.wh??"").trim(), pn = String(r.program_name??"").trim(), gn = String(r.gimmick_name??"").trim();
        if (m === "POST" && (!wh || !wk || !pn || !gn)) return jsonWithCors({ ok:false, success:false, message:"Wh, Week, Program Name, dan Gimmick Name wajib diisi." }, 400);
        const dup = await env.DB.prepare(`SELECT id FROM dep_stock_weekly WHERE UPPER(TRIM(wh))=? AND TRIM(week)=? AND UPPER(TRIM(program_name))=? AND UPPER(TRIM(gimmick_name))=? ${m==="PUT"?"AND id!=?":""} LIMIT 1`).bind(...(m==="PUT"?[normKey(wh),wk,normKey(pn),normKey(gn),idNum]:[normKey(wh),wk,normKey(pn),normKey(gn)])).first();
        if (dup) return jsonWithCors({ ok:false, success:false, message:`Data duplikat (ID #${dup.id}).` }, 409);
        let id = idNum;
        if (m === "POST") id = (await env.DB.prepare(`INSERT INTO dep_stock_weekly (date,ym,week,amo,wh,program_name,gimmick_name,open_stock,weekly_request,stock_opname,weekly_realization,weekly_remaining,weekly_return,weekly_gap,closing_stock,status,balance,input_status,updated_at) VALUES (?,?,?,?,?,?,?,?,0,0,0,0,0,0,?,'','','',datetime('now'))`).bind(dt.iso,dt.ym,wk,String(r.amo??"").trim(),wh,pn,gn,toSalesNumber(r.open_stock),toSalesNumber(r.closing_stock)).run()).meta?.last_row_id || null;
        else await env.DB.prepare(`UPDATE dep_stock_weekly SET date=?,ym=?,week=?,amo=?,wh=?,program_name=?,gimmick_name=?,open_stock=?,closing_stock=?,updated_at=datetime('now') WHERE id=?`).bind(dt.iso,dt.ym,wk,String(r.amo??"").trim(),wh,pn,gn,toSalesNumber(r.open_stock),toSalesNumber(r.closing_stock),idNum).run();
        let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok:true, success:true, id, realizationSync });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }

    // DEP. STOCK DAILY
    const isDsdSync = p === "/api/sync/dep_stock_daily" || p === "/api/sync/dep-stock-daily";
    const isDsdApi = p === "/api/dep_stock_daily" || p === "/api/dep-stock-daily";
    const isDsdItem = p.startsWith("/api/dep_stock_daily/") || p.startsWith("/api/dep-stock-daily/");
    if (isDsdSync && m === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureDepStockDailyTable(env); const b = await request.json(), rows = Array.isArray(b.rows)?b.rows:[];
        if (b.replace_all === true && rows.length) await env.DB.prepare("DELETE FROM dep_stock_daily").run();
        const stmt = env.DB.prepare(`INSERT INTO dep_stock_daily (date,ym,week,amo,wh,region,sr_name,program_name,gimmick_name,request,realization,remaining,return_qty,gap,status,leader_name,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`);
        let inserted = 0;
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100).map(r => { const dt = normSalesDate(r.date??r.Date??r.DATE??""); return stmt.bind(dt.iso,dt.ym,String(r.week??r.Week??"").trim(),String(r.amo??r.Amo??"").trim(),String(r.wh??r.Wh??"").trim(),String(r.region??r.Region??"").trim(),String(r.sr_name??r["Sr Name"]??"").trim(),String(r.program_name??r["Program Name"]??"").trim(),String(r.gimmick_name??r["Gimmick Name"]??"").trim(),toSalesNumber(r.request??r.Request??0),toSalesNumber(r.realization??r.Realization??0),toSalesNumber(r.remaining??r.Remaining??0),toSalesNumber(r.return_qty??r.Return??0),toSalesNumber(r.gap??r.Gap??0),String(r.status??r.Status??"").trim(),String(r.leader_name??r["Leader Name"]??"").trim()); });
          if (batch.length) { await env.DB.batch(batch); inserted += batch.length; }
        }
        let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok:true, success:true, inserted, realizationSync });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }
    if (isDsdApi && m === "GET") { try { await ensureDepStockDailyTable(env); const { results } = await env.DB.prepare("SELECT * FROM dep_stock_daily ORDER BY date DESC, CAST(COALESCE(NULLIF(TRIM(week),''),'0') AS INTEGER) ASC, id DESC LIMIT 10000").all(); return jsonWithCors({ ok:true, success:true, rows:results||[] }); } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); } }
    if ((isDsdApi && m === "POST") || (isDsdItem && (m === "PUT" || m === "DELETE"))) {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
        await ensureDepStockDailyTable(env); await ensureDepStockWeeklyTable(env); await ensureStockReservationTable(env);
        const idNum = m === "POST" ? 0 : Number(p.replace(/^\/api\/(dep_stock_daily|dep-stock-daily)\//, "").trim());
        if (m !== "POST" && !idNum) return jsonWithCors({ ok:false, success:false, message:"ID tidak valid." }, 400);
        if (m === "DELETE") {
          if (!await env.DB.prepare("SELECT id FROM dep_stock_daily WHERE id=?").bind(idNum).first()) return jsonWithCors({ ok:false, success:false, message:"Data tidak ditemukan." }, 404);
          await env.DB.prepare("DELETE FROM dep_stock_daily WHERE id=?").bind(idNum).run();
          let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
          return jsonWithCors({ ok:true, success:true, deletedId:idNum, realizationSync });
        }
        const r = await request.json(), dt = normSalesDate(r.date??""), wk = String(r.week??"").trim(), wh = String(r.wh??"").trim(), reg = normKey(r.region), pn = String(r.program_name??"").trim(), gn = String(r.gimmick_name??"").trim();
        if (m === "POST" && (!reg || !wk || !pn || !gn)) return jsonWithCors({ ok:false, success:false, message:"Region, Week, Program Name, dan Gimmick Name wajib diisi." }, 400);
        const dup = await env.DB.prepare(`SELECT id FROM dep_stock_daily WHERE UPPER(TRIM(region))=? AND TRIM(week)=? AND UPPER(TRIM(program_name))=? AND UPPER(TRIM(gimmick_name))=? ${m==="PUT"?"AND id!=?":""} LIMIT 1`).bind(...(m==="PUT"?[reg,wk,normKey(pn),normKey(gn),idNum]:[reg,wk,normKey(pn),normKey(gn)])).first();
        if (dup) return jsonWithCors({ ok:false, success:false, message:`Data duplikat (ID #${dup.id}).` }, 409);
        const rq = toSalesNumber(r.request), rl = toSalesNumber(r.realization), rt = toSalesNumber(r.return_qty), rm = rq-rl-rt, gp = rq-(rl+rm+rt), st = gp===0?"Balance":"Unbalance";
        let id = idNum;
        if (m === "POST") id = (await env.DB.prepare(`INSERT INTO dep_stock_daily (date,ym,week,amo,wh,region,sr_name,program_name,gimmick_name,request,realization,remaining,return_qty,gap,status,leader_name,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`).bind(dt.iso,dt.ym,wk,String(r.amo??"").trim(),wh,reg,String(r.sr_name??"").trim(),pn,gn,rq,rl,rm,rt,gp,st,String(r.leader_name??"").trim()).run()).meta?.last_row_id || null;
        else await env.DB.prepare(`UPDATE dep_stock_daily SET date=?,ym=?,week=?,amo=?,wh=?,region=?,sr_name=?,program_name=?,gimmick_name=?,request=?,realization=?,remaining=?,return_qty=?,gap=?,status=?,leader_name=?,updated_at=datetime('now') WHERE id=?`).bind(dt.iso,dt.ym,wk,String(r.amo??"").trim(),wh,reg,String(r.sr_name??"").trim(),pn,gn,rq,rl,rm,rt,gp,st,String(r.leader_name??"").trim(),idNum).run();
        let realizationSync = null; try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok:true, success:true, id, realizationSync });
      } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }

    if (p === "/api/stock/sync-realization" && m === "POST") {
      try { if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401); return jsonWithCors({ ok:true, success:true, ...await syncRealizationFromProgramDetail(env) }); }
      catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
    }

    // ORG STRUCTURE, LOGIN, LOCATION, STUDIO CONFIG
    if (url.pathname === "/api/sync/org-structure" && m === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ success:false, message:"Unauthorized" }, 401);
        await ensureOrgEmailCol(env);
        const { rows } = await request.json(); if (!Array.isArray(rows) || !rows.length) return jsonWithCors({ success:true, synced:0 });
        const stmt = env.DB.prepare(`INSERT INTO org_users (nik,amo,wh,chanel,nik_leader,leader,region,name,position,in_out,unit,whatsapp,email,login_date,device_registration,login_location,profile_url,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(nik) DO UPDATE SET amo=excluded.amo,wh=excluded.wh,chanel=excluded.chanel,nik_leader=excluded.nik_leader,leader=excluded.leader,region=excluded.region,name=excluded.name,position=excluded.position,in_out=excluded.in_out,unit=excluded.unit,whatsapp=excluded.whatsapp,email=excluded.email,login_date=excluded.login_date,device_registration=excluded.device_registration,login_location=excluded.login_location,profile_url=excluded.profile_url,updated_at=excluded.updated_at`);
        const now = new Date().toISOString();
        await env.DB.batch(rows.map(r => stmt.bind(String(r.nik||""),String(r.amo||""),String(r.wh||""),String(r.chanel||""),String(r.nik_leader||""),String(r.leader||""),String(r.region||""),String(r.name_sr||r.name||""),String(r.position||""),String(r.in_out||""),String(r.unit||""),String(r.sr_whatsapp||r.whatsapp||""),String(r.email||"").trim().toLowerCase(),String(r.login_date||""),String(r.device_registration||""),String(r.login_location||""),cleanProfileUrl(r.profile_url),now)));
        return jsonWithCors({ success:true, synced:rows.length });
      } catch (e) { return jsonWithCors({ success:false, message:e.message }, 500); }
    }
    if (url.pathname === "/api/org-structure") {
      try {
        const { users, source } = await getAllOrgUsers(env); let permissions = {};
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
        const allowedRegions = [...new Set(vis.map(s => normKey(s.region)).filter(Boolean))]; if (!allowedRegions.length && matched.region) allowedRegions.push(normKey(matched.region));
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
    if ((url.pathname === "/api/org-structure/update" || url.pathname === "/api/org-structure/add") && m === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ success:false, message:"Unauthorized" }, 401);
        await ensureOrgEmailCol(env);
        const b = await request.json(), isAdd = url.pathname.endsWith("/add"), nik = String(b.nik||"").trim(), orig = String(b.originalNik||nik).trim();
        if (isAdd ? !nik : !orig) return jsonWithCors({ success:false, message:"NIK wajib diisi." }, 400);
        if (isAdd) {
          if (await env.DB.prepare("SELECT nik FROM org_users WHERE nik=?").bind(nik).first()) return jsonWithCors({ success:false, message:`NIK ${nik} sudah terdaftar!` }, 409);
          const isSup = ["HOD","SPV-WS","SPV-RT","AREA MANAGER","CHIEF ADMIN","FMS"].includes(normKey(b.position)) ? 1 : 0;
          await env.DB.prepare(`INSERT INTO org_users (nik,amo,wh,chanel,nik_leader,leader,region,name,position,in_out,unit,whatsapp,email,login_date,device_registration,login_location,profile_url,face_descriptor,allowed_regions,is_supervisor_or_above) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
            .bind(nik,String(b.amo||"").trim(),String(b.wh||"").trim(),String(b.chanel||"").trim(),String(b.nik_leader||"").trim(),String(b.leader||"").trim(),String(b.region||"").trim(),String(b.name_sr||b.name||"").trim(),String(b.position||"").trim(),String(b.in_out||"").trim(),String(b.unit||"").trim(),String(b.sr_whatsapp||b.whatsapp||"").trim(),String(b.email||"").trim().toLowerCase(),String(b.login_date||"").trim(),String(b.device_registration||"").trim(),String(b.login_location||"").trim(),cleanProfileUrl(b.profile_url),String(b.face_descriptor||"").trim(),String(b.region||"").trim(),isSup).run();
          return jsonWithCors({ success:true, message:"User baru berhasil ditambahkan ke Cloudflare D1!" });
        }
        const ex = await env.DB.prepare("SELECT * FROM org_users WHERE nik=?").bind(orig).first();
        if (!ex) return jsonWithCors({ success:false, message:"User tidak ditemukan." }, 404);
        const pick = (k, exK = k) => (b[k] !== undefined ? String(b[k] ?? "").trim() : String(ex[exK] ?? ""));
        const nextEmail = b.email !== undefined ? String(b.email ?? "").trim().toLowerCase() : String(ex.email ?? "");
        const nextProfile = b.profile_url !== undefined ? cleanProfileUrl(b.profile_url) : cleanProfileUrl(ex.profile_url);
        await env.DB.prepare(`UPDATE org_users SET nik=?,amo=?,wh=?,chanel=?,nik_leader=?,leader=?,region=?,name=?,position=?,in_out=?,unit=?,whatsapp=?,email=?,login_date=?,device_registration=?,login_location=?,profile_url=?,face_descriptor=?,updated_at=CURRENT_TIMESTAMP WHERE nik=?`)
          .bind(nik||orig,pick("amo"),pick("wh"),pick("chanel"),pick("nik_leader"),pick("leader"),pick("region"),(b.name_sr!==undefined||b.name!==undefined)?String(b.name_sr??b.name??"").trim():String(ex.name??""),pick("position"),pick("in_out"),pick("unit"),(b.sr_whatsapp!==undefined||b.whatsapp!==undefined)?String(b.sr_whatsapp??b.whatsapp??"").trim():String(ex.whatsapp??""),nextEmail,pick("login_date"),pick("device_registration"),pick("login_location"),nextProfile,pick("face_descriptor"),orig).run();
        return jsonWithCors({ success:true, message:"Berhasil diperbarui di Cloudflare D1!" });
      } catch (e) { return jsonWithCors({ success:false, message:e.message }, 500); }
    }
    if (url.pathname === "/api/studio-config") {
      try {
        if (m === "GET") { const r = await env.DB.prepare("SELECT config_json,updated_by,updated_at FROM studio_config WHERE config_key=?").bind("qmaps_studio_state_v4").first(); return jsonWithCors({ ok:true, config:r?JSON.parse(r.config_json):null, updatedBy:r?.updated_by||null, updatedAt:r?.updated_at||null }); }
        if (m === "POST") {
          const b = await request.json(), nik = String(b.nik||"").trim();
          if (nik !== "20210005") return jsonWithCors({ ok:false, error:"Akses ditolak: hanya NIK 20210005." }, 403);
          await env.DB.prepare(`INSERT INTO studio_config (config_key,config_json,updated_by,updated_at) VALUES (?,?,?,datetime('now')) ON CONFLICT(config_key) DO UPDATE SET config_json=excluded.config_json,updated_by=excluded.updated_by,updated_at=datetime('now')`).bind("qmaps_studio_state_v4", JSON.stringify(b.config||{}), nik).run();
          return jsonWithCors({ ok:true, savedAt:new Date().toISOString() });
        }
      } catch (e) { return jsonWithCors({ ok:false, error:e.message }, 500); }
    }

    if (env?.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not Found", { status:404 });
  }
};