var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker.js
var __defProp2 = Object.defineProperty;
var __name2 = /* @__PURE__ */ __name((target, value) => __defProp2(target, "name", { value, configurable: true }), "__name");
var __defProp22 = Object.defineProperty;
var __name22 = /* @__PURE__ */ __name2((target, value) => __defProp22(target, "name", { value, configurable: true }), "__name");

var DEFAULT_CALLSHEET_81_HEADERS = [
  "Id",
  "Customer",
  "Company",
  "Amo",
  "WH",
  "CH",
  "REG",
  "Nama SR",
  "Nik",
  "WK",
  "Cycle",
  "CODE",
  "CAT CH",
  "Address",
  "PROV",
  "KAB",
  "KEC",
  "KEL",
  "Channel",
  "Leader",
  "Latitude",
  "Longitude",
  "Latlong Wh",
  "Latlong Reg",
  "Latlong",
  "Chn",
  "Kpp Status",
  "Package",
  "Favorit",
  "Linkage Wholesaler",
  "Phone",
  "Virtual OTP",
  "Salesman OTP",
  "OTP Status",
  "KTP",
  "KTP ID",
  "Profile",
  "urlprofile",
  "Latlong Update",
  "Phone Validation",
  "Outlet Status",
  "Temporary Program",
  "Alocattion Program",
  "MDM NUMBER",
  "MDM",
  "CM TGT",
  "CM ACT",
  "EC TGT",
  "EC ACT",
  "TSPM PACK",
  "PARTNER PACK",
  "TOTAL PACK",
  "TSPM",
  "PARTNER",
  "COUNT JUARA 3 SKU L2M",
  "TGT VOL JUARA",
  "ACT VOL JUARA",
  "ECD 20",
  "ESSE CHANGE 20",
  "ESSE CHANGE JUICY 20",
  "ESSE DOUBLE POP 16",
  "ECD PINEAPPLE 20",
  "EDP LOLLY 16",
  "JUARA 3SKU L2M STATUS",
  "TSPM ACTIVE OUTLET",
  "TGT SKU ACTIVE",
  "ACT SKU ACTIVE",
  "JUARA HISTORY L2M",
  "BRAND AVAILABILITY",
  "JUARA KLIK GREEN GRAPE 12",
  "JUARA KLIK BERRY 12",
  "Reward Sakti Total",
  "Reward Retail Sakti 1",
  "Reward Retail Sakti 2",
  "Qty Reward Retail Sakti 1",
  "Qty Reward Retail Sakti 2",
  "tabledata",
  "chartcontribute",
  "Trigger_WA",
  "OTP_Kirim",
  "OTP_Balasan"
];

var SALES_DETAIL_HEADERS = [
  "No",
  "Org. Code",
  "Org. Name",
  "From W/H",
  "Ws. Name",
  "Region",
  "Sales Man",
  "Sales Man Name",
  "Sales Date",
  "Sales Time",
  "Customer Code",
  "Customer Name",
  "Channel(High)",
  "Channel(Mid)",
  "Channel(Low)",
  "Prod. Code",
  "Batch No.",
  "Prod. Name",
  "Virtual Customer",
  "Virtual Customer Name",
  "Remark",
  "Sales Qty.",
  "Sales Price"
];

var CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Token"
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
__name(jsonWithCors, "jsonWithCors");
__name2(jsonWithCors, "jsonWithCors");
__name22(jsonWithCors, "jsonWithCors");

function isAuthorizedAdmin(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const expected = env && env.ADMIN_API_TOKEN ? String(env.ADMIN_API_TOKEN).trim() : "QMAPS_SYNC_2027";
  return auth === `Bearer ${expected}`;
}
__name(isAuthorizedAdmin, "isAuthorizedAdmin");
__name2(isAuthorizedAdmin, "isAuthorizedAdmin");
__name22(isAuthorizedAdmin, "isAuthorizedAdmin");

function extractDriveFileId(rawUrl) {
  const s = String(rawUrl || "").trim();
  const mFile = s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (mFile) return mFile[1];
  const mId = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (mId) return mId[1];
  return "";
}
__name(extractDriveFileId, "extractDriveFileId");

function toDirectDriveDownloadUrl(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (/drive\.google\.com/i.test(s)) {
    const fileId = extractDriveFileId(s);
    if (fileId) {
      return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
    }
  }
  return s;
}
__name(toDirectDriveDownloadUrl, "toDirectDriveDownloadUrl");

async function ensureProductsTable(env) {
  if (!env || !env.DB) {
    throw new Error("Binding D1 (env.DB) tidak tersedia.");
  }
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS product_detail (
      prod_code TEXT PRIMARY KEY,
      prod_name TEXT NOT NULL,
      pack_box TEXT DEFAULT '',
      stick TEXT DEFAULT '',
      factory TEXT DEFAULT '',
      fam TEXT DEFAULT '',
      prod_status TEXT DEFAULT 'Existing',
      brand_status TEXT DEFAULT 'Active',
      brand_focus TEXT DEFAULT 'MEDIUM',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `).run();
}
__name(ensureProductsTable, "ensureProductsTable");
__name2(ensureProductsTable, "ensureProductsTable");
__name22(ensureProductsTable, "ensureProductsTable");

async function ensureSalesDetailTable(env) {
  if (!env || !env.DB) {
    throw new Error("Binding D1 (env.DB) tidak tersedia.");
  }
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS sales_detail (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      row_no TEXT,
      org_code TEXT,
      org_name TEXT,
      from_wh TEXT,
      ws_name TEXT,
      region TEXT,
      sales_man TEXT,
      sales_man_name TEXT,
      sales_date TEXT,
      sales_ym TEXT,
      sales_time TEXT,
      customer_code TEXT,
      customer_name TEXT,
      channel_high TEXT,
      channel_mid TEXT,
      channel_low TEXT,
      prod_code TEXT,
      batch_no TEXT,
      prod_name TEXT,
      virtual_customer TEXT,
      virtual_customer_name TEXT,
      remark TEXT,
      sales_qty REAL DEFAULT 0,
      sales_price REAL DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_sales_detail_ym ON sales_detail(sales_ym)`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_sales_detail_date ON sales_detail(sales_date)`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_sales_detail_wh_reg ON sales_detail(ws_name, region)`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_sales_detail_emp ON sales_detail(sales_man)`).run();
}
__name(ensureSalesDetailTable, "ensureSalesDetailTable");
__name2(ensureSalesDetailTable, "ensureSalesDetailTable");
__name22(ensureSalesDetailTable, "ensureSalesDetailTable");

async function ensureProgramDetailTable(env) {
  if (!env || !env.DB) {
    throw new Error("Binding D1 (env.DB) tidak tersedia.");
  }
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS program_detail (
      uniq_id TEXT PRIMARY KEY,
      tanggal TEXT DEFAULT '',
      amo TEXT DEFAULT '',
      wh TEXT DEFAULT '',
      reg TEXT DEFAULT '',
      salesman TEXT DEFAULT '',
      program TEXT DEFAULT '',
      reward TEXT DEFAULT '',
      cust_id TEXT DEFAULT '',
      cust_name TEXT DEFAULT '',
      raw_json TEXT DEFAULT '[]'
    )
  `).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_program_detail_tanggal ON program_detail(tanggal)`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_program_detail_filter ON program_detail(amo, wh, reg, program, reward)`).run();
}
__name(ensureProgramDetailTable, "ensureProgramDetailTable");

async function ensureStockReservationTable(env) {
  if (!env || !env.DB) {
    throw new Error("Binding D1 (env.DB) tidak tersedia.");
  }
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS stock_reservation (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amo TEXT DEFAULT '',
      wh TEXT DEFAULT '',
      program_name TEXT DEFAULT '',
      gimmick_name TEXT DEFAULT '',
      reservation REAL DEFAULT 0,
      open_stock REAL DEFAULT 0,
      realization_total REAL DEFAULT 0,
      remaining_budget REAL DEFAULT 0,
      gap_input REAL DEFAULT 0,
      status TEXT DEFAULT '',
      balance TEXT DEFAULT '',
      input_status TEXT DEFAULT '',
      expired_date TEXT DEFAULT '',
      last_week_update REAL DEFAULT 0,
      reservation_date TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `).run();
  try {
    await env.DB.prepare(`ALTER TABLE stock_reservation ADD COLUMN expired_date TEXT DEFAULT ''`).run();
  } catch (_) {}
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_srsv_amo_wh ON stock_reservation(amo, wh)`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_srsv_program ON stock_reservation(program_name)`).run();
}
__name(ensureStockReservationTable, "ensureStockReservationTable");

async function ensureDepStockWeeklyTable(env) {
  if (!env || !env.DB) {
    throw new Error("Binding D1 (env.DB) tidak tersedia.");
  }
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS dep_stock_weekly (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT DEFAULT '',
      ym TEXT DEFAULT '',
      week TEXT DEFAULT '',
      amo TEXT DEFAULT '',
      wh TEXT DEFAULT '',
      program_name TEXT DEFAULT '',
      gimmick_name TEXT DEFAULT '',
      open_stock REAL DEFAULT 0,
      weekly_request REAL DEFAULT 0,
      stock_opname REAL DEFAULT 0,
      weekly_realization REAL DEFAULT 0,
      weekly_remaining REAL DEFAULT 0,
      weekly_return REAL DEFAULT 0,
      weekly_gap REAL DEFAULT 0,
      closing_stock REAL DEFAULT 0,
      status TEXT DEFAULT '',
      balance TEXT DEFAULT '',
      input_status TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `).run();
  try {
    await env.DB.prepare(`ALTER TABLE dep_stock_weekly ADD COLUMN closing_stock REAL DEFAULT 0`).run();
  } catch (_) {}
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_dsw_date ON dep_stock_weekly(date)`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_dsw_ym_week ON dep_stock_weekly(ym, week)`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_dsw_amo_wh ON dep_stock_weekly(amo, wh)`).run();
}
__name(ensureDepStockWeeklyTable, "ensureDepStockWeeklyTable");

async function ensureDepStockDailyTable(env) {
  if (!env || !env.DB) {
    throw new Error("Binding D1 (env.DB) tidak tersedia.");
  }
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS dep_stock_daily (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT DEFAULT '',
      ym TEXT DEFAULT '',
      week TEXT DEFAULT '',
      amo TEXT DEFAULT '',
      wh TEXT DEFAULT '',
      region TEXT DEFAULT '',
      sr_name TEXT DEFAULT '',
      program_name TEXT DEFAULT '',
      gimmick_name TEXT DEFAULT '',
      request REAL DEFAULT 0,
      realization REAL DEFAULT 0,
      remaining REAL DEFAULT 0,
      return_qty REAL DEFAULT 0,
      gap REAL DEFAULT 0,
      status TEXT DEFAULT '',
      leader_name TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_dsd_date ON dep_stock_daily(date)`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_dsd_ym_week ON dep_stock_daily(ym, week)`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_dsd_amo_wh_reg ON dep_stock_daily(amo, wh, region)`).run();
}
__name(ensureDepStockDailyTable, "ensureDepStockDailyTable");

function normKey(v) {
  return String(v || "").trim().toUpperCase();
}
__name(normKey, "normKey");

function getIsoWeekFromDate(dateStr) {
  const iso = normSalesDate(dateStr).iso;
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return String(Math.ceil((((d - yearStart) / 86400000) + 1) / 7));
}
__name(getIsoWeekFromDate, "getIsoWeekFromDate");

async function recalcStockReservationByKey(env, wh, programName, gimmickName, lastWeek = null) {
  const nWh = normKey(wh);
  const nProg = normKey(programName);
  const nGim = normKey(gimmickName);

  const master = await env.DB.prepare(`
    SELECT * FROM stock_reservation
    WHERE UPPER(TRIM(wh)) = ? AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ?
    LIMIT 1
  `).bind(nWh, nProg, nGim).first();
  if (!master) return;

  const agg = await env.DB.prepare(`
    SELECT
      COALESCE(SUM(weekly_realization), 0) AS total_real,
      MAX(CAST(COALESCE(NULLIF(TRIM(week), ''), '0') AS INTEGER)) AS max_week
    FROM dep_stock_weekly
    WHERE UPPER(TRIM(wh)) = ? AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ?
  `).bind(nWh, nProg, nGim).first();

  const reservation = toSalesNumber(master.reservation);
  const openStock = toSalesNumber(master.open_stock);
  const realizationTotal = toSalesNumber(agg?.total_real || 0);
  const remainingBudget = reservation - realizationTotal;
  const gapInput = reservation - (openStock + realizationTotal);
  const status = remainingBudget > 0 ? "Available" : "Out Of Stock";
  const balance = gapInput === 0 ? "Match" : "Need Balance";
  const inputStatus = gapInput === 0 ? "Match" : gapInput > 0 ? "Less Input" : "Over Input";
  const lw = lastWeek !== null ? toSalesNumber(lastWeek) : toSalesNumber(agg?.max_week || master.last_week_update || 0);

  await env.DB.prepare(`
    UPDATE stock_reservation
    SET realization_total = ?,
        remaining_budget = ?,
        gap_input = ?,
        status = ?,
        balance = ?,
        input_status = ?,
        last_week_update = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).bind(
    realizationTotal,
    remainingBudget,
    gapInput,
    status,
    balance,
    inputStatus,
    lw,
    master.id
  ).run();
}
__name(recalcStockReservationByKey, "recalcStockReservationByKey");

async function recalcWeeklyFromDaily(env, wh, week, programName, gimmickName) {
  const nWh = normKey(wh);
  const nWeek = String(week || "").trim();
  const nProg = normKey(programName);
  const nGim = normKey(gimmickName);

  const wRow = await env.DB.prepare(`
    SELECT * FROM dep_stock_weekly
    WHERE UPPER(TRIM(wh)) = ? AND TRIM(week) = ?
      AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ?
    LIMIT 1
  `).bind(nWh, nWeek, nProg, nGim).first();
  if (!wRow) return;

  const agg = await env.DB.prepare(`
    SELECT
      COALESCE(SUM(realization), 0) AS total_real,
      COALESCE(SUM(return_qty), 0) AS total_ret
    FROM dep_stock_daily
    WHERE UPPER(TRIM(wh)) = ? AND TRIM(week) = ?
      AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ?
  `).bind(nWh, nWeek, nProg, nGim).first();

  const openStock = toSalesNumber(wRow.open_stock);
  const weeklyRequest = toSalesNumber(wRow.weekly_request);
  const weeklyRealization = toSalesNumber(agg?.total_real || 0);
  const weeklyReturn = toSalesNumber(agg?.total_ret || 0);
  const stockOpname = (openStock - weeklyRequest) + weeklyReturn;
  const weeklyRemaining = weeklyRequest - weeklyRealization;
  const weeklyGap = weeklyReturn === 0
    ? (weeklyRequest - (weeklyRealization + weeklyRemaining + weeklyReturn))
    : (weeklyReturn - weeklyRemaining);
  const status = (stockOpname + weeklyRemaining) > 0 ? "Available" : "Out Of Stock";
  const balance = weeklyGap === 0 ? "Match" : "Need Balance";
  const inputStatus = weeklyGap === 0 ? "Match" : (weeklyGap < 0 ? "Less Input" : "Over Input");

  await env.DB.prepare(`
    UPDATE dep_stock_weekly
    SET stock_opname = ?,
        weekly_realization = ?,
        weekly_remaining = ?,
        weekly_return = ?,
        weekly_gap = ?,
        status = ?,
        balance = ?,
        input_status = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).bind(
    stockOpname,
    weeklyRealization,
    weeklyRemaining,
    weeklyReturn,
    weeklyGap,
    status,
    balance,
    inputStatus,
    wRow.id
  ).run();

  await recalcStockReservationByKey(env, wh, programName, gimmickName, nWeek);
}
__name(recalcWeeklyFromDaily, "recalcWeeklyFromDaily");

async function getProgramDetailQtyColIndex(env) {
  const metaRow = await env.DB.prepare(
    "SELECT raw_json FROM program_detail WHERE uniq_id = '__META_HEADERS__'"
  ).first();
  if (!metaRow || !metaRow.raw_json) return 11;
  try {
    const headers = JSON.parse(metaRow.raw_json);
    const norm = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const idx = headers.findIndex((h) => {
      const k = norm(h);
      return k === "QTYGIMMICKPK" || k === "QTYGIMMICK" || k.includes("QTYGIMMICK");
    });
    if (idx !== -1) return idx;
    const qtyIdx = headers.findIndex((h) => norm(h).includes("QTY"));
    return qtyIdx !== -1 ? qtyIdx : 11;
  } catch (_) {
    return 11;
  }
}
__name(getProgramDetailQtyColIndex, "getProgramDetailQtyColIndex");

async function syncRealizationFromProgramDetail(env) {
  await ensureProgramDetailTable(env);
  await ensureStockReservationTable(env);
  await ensureDepStockWeeklyTable(env);
  await ensureDepStockDailyTable(env);

  const qtyIdx = await getProgramDetailQtyColIndex(env);
  const { results: pdRows } = await env.DB.prepare(`
    SELECT tanggal, amo, wh, reg, program, reward, raw_json
    FROM program_detail
    WHERE uniq_id != '__META_HEADERS__'
  `).all();

  const resMap = new Map();
  const dailyMap = new Map();

  for (const r of pdRows || []) {
    const wh = normKey(r.wh);
    const reg = normKey(r.reg);
    const prog = normKey(r.program);
    const gim = normKey(r.reward);
    const dt = normSalesDate(r.tanggal).iso;
    if (!wh && !reg) continue;

    let qty = 0;
    try {
      const arr = JSON.parse(r.raw_json || "[]");
      qty = toSalesNumber(arr[qtyIdx]);
    } catch (_) {
      qty = 0;
    }
    if (qty === 0) continue;

    const kRes = `${wh}||${prog}||${gim}`;
    resMap.set(kRes, (resMap.get(kRes) || 0) + qty);

    const kDaily = `${dt}||${wh}||${reg}||${prog}||${gim}`;
    dailyMap.set(kDaily, (dailyMap.get(kDaily) || 0) + qty);
  }

  // A. Update Dep. Stock Daily (Date + WH + Region + Program + Gimmick)
  const { results: dsdRows } = await env.DB.prepare("SELECT * FROM dep_stock_daily").all();
  const dsdStmts = [];
  const affectedWeeklyKeys = new Set();

  for (const d of dsdRows || []) {
    const dt = normSalesDate(d.date).iso;
    const key = `${dt}||${normKey(d.wh)}||${normKey(d.region)}||${normKey(d.program_name)}||${normKey(d.gimmick_name)}`;
    if (!dailyMap.has(key)) continue;

    const reqQty = toSalesNumber(d.request);
    const retQty = toSalesNumber(d.return_qty);
    const realQty = toSalesNumber(dailyMap.get(key));
    const remQty = reqQty - realQty - retQty;
    const gapQty = reqQty - (realQty + remQty + retQty);
    const status = gapQty === 0 ? "Balance" : "Unbalance";

    dsdStmts.push(
      env.DB.prepare(`
        UPDATE dep_stock_daily
        SET realization = ?, remaining = ?, gap = ?, status = ?, updated_at = datetime('now')
        WHERE id = ?
      `).bind(realQty, remQty, gapQty, status, d.id)
    );
    affectedWeeklyKeys.add(`${d.wh}||${d.week}||${d.program_name}||${d.gimmick_name}`);
  }

  for (let i = 0; i < dsdStmts.length; i += 100) {
    await env.DB.batch(dsdStmts.slice(i, i + 100));
  }

  // B. Cascade Update Dep. Stock Weekly dari agregasi Daily yang terdampak
  for (const wkKey of affectedWeeklyKeys) {
    const [wh, week, prog, gim] = wkKey.split("||");
    await recalcWeeklyFromDaily(env, wh, week, prog, gim);
  }

  // C. Update Stock Reservation langsung dari total Program Detail View & Open Stock terbaru Weekly
  const { results: wkAllRows } = await env.DB.prepare(`
    SELECT wh, program_name, gimmick_name, week, open_stock, date, id
    FROM dep_stock_weekly
  `).all();
  const weeklyMap = new Map();
  for (const w of wkAllRows || []) {
    const key = `${normKey(w.wh)}||${normKey(w.program_name)}||${normKey(w.gimmick_name)}`;
    const wkNum = toSalesNumber(w.week);
    const openVal = toSalesNumber(w.open_stock);
    const cur = weeklyMap.get(key);
    const isNewer =
      !cur ||
      wkNum > cur.maxWeek ||
      (wkNum === cur.maxWeek && String(w.date || "") > cur.date) ||
      (wkNum === cur.maxWeek && String(w.date || "") === cur.date && Number(w.id || 0) > cur.id);
    if (isNewer) {
      weeklyMap.set(key, {
        maxWeek: wkNum,
        openStock: openVal,
        date: String(w.date || ""),
        id: Number(w.id || 0)
      });
    }
  }

  const { results: srRows } = await env.DB.prepare("SELECT * FROM stock_reservation").all();
  const srStmts = [];

  for (const s of srRows || []) {
    const key = `${normKey(s.wh)}||${normKey(s.program_name)}||${normKey(s.gimmick_name)}`;
    const wkInfo = weeklyMap.get(key);
    const realTotal = resMap.has(key) ? toSalesNumber(resMap.get(key)) : 0;
    const reservation = toSalesNumber(s.reservation);
    const openStock = wkInfo ? wkInfo.openStock : 0;
    const lastWeekUpdate = wkInfo ? wkInfo.maxWeek : 0;
    const remainingBudget = reservation - realTotal;
    const gapInput = reservation - (openStock + realTotal);
    const status = remainingBudget > 0 ? "Available" : "Out Of Stock";
    const balance = gapInput === 0 ? "Match" : "Need Balance";
    const inputStatus = gapInput === 0 ? "Match" : gapInput > 0 ? "Less Input" : "Over Input";

    srStmts.push(
      env.DB.prepare(`
        UPDATE stock_reservation
        SET open_stock = ?,
            realization_total = ?,
            remaining_budget = ?,
            gap_input = ?,
            status = ?,
            balance = ?,
            input_status = ?,
            last_week_update = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).bind(openStock, realTotal, remainingBudget, gapInput, status, balance, inputStatus, lastWeekUpdate, s.id)
    );
  }

  for (let i = 0; i < srStmts.length; i += 100) {
    await env.DB.batch(srStmts.slice(i, i + 100));
  }

  return {
    qtyColIndex: qtyIdx,
    updatedDaily: dsdStmts.length,
    updatedWeekly: affectedWeeklyKeys.size,
    updatedReservation: srStmts.length
  };
}
__name(syncRealizationFromProgramDetail, "syncRealizationFromProgramDetail");

function normSalesDate(val) {
  const s = String(val || "").trim().split(" ")[0];
  const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymd) {
    const iso = `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
    return { iso, ym: iso.slice(0, 7) };
  }
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const iso = `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    return { iso, ym: iso.slice(0, 7) };
  }
  return { iso: s, ym: s.slice(0, 7) };
}
__name(normSalesDate, "normSalesDate");
__name2(normSalesDate, "normSalesDate");
__name22(normSalesDate, "normSalesDate");

function normalizeKeyName(k) {
  return String(k || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
__name(normalizeKeyName, "normalizeKeyName");

function normalizeSalesRowObj(raw) {
  if (Array.isArray(raw)) {
    const obj = {};
    for (let i = 0; i < SALES_DETAIL_HEADERS.length; i++) {
      obj[SALES_DETAIL_HEADERS[i]] = raw[i] ?? "";
    }
    return obj;
  }
  if (raw && typeof raw === "object") {
    return raw;
  }
  return {};
}
__name(normalizeSalesRowObj, "normalizeSalesRowObj");

function buildNormalizedKeyMap(obj) {
  const map = {};
  for (const k of Object.keys(obj)) {
    const nk = normalizeKeyName(k);
    if (nk && map[nk] === undefined) {
      map[nk] = obj[k];
    }
  }
  return map;
}
__name(buildNormalizedKeyMap, "buildNormalizedKeyMap");

function pickSalesField(rawObj, normMap, candidates, fallback = "") {
  for (let i = 0; i < candidates.length; i++) {
    const key = candidates[i];
    if (rawObj[key] !== undefined && rawObj[key] !== null && rawObj[key] !== "") {
      return rawObj[key];
    }
    const nk = normalizeKeyName(key);
    if (normMap[nk] !== undefined && normMap[nk] !== null && normMap[nk] !== "") {
      return normMap[nk];
    }
  }
  return fallback;
}
__name(pickSalesField, "pickSalesField");

function toSalesNumber(val) {
  if (val === undefined || val === null || val === "") return 0;
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  const cleaned = String(val).trim().replace(/,/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}
__name(toSalesNumber, "toSalesNumber");

function mapProductRowToQmaps(r) {
  return {
    "Prod. Code": r.prod_code || "",
    "Prod. Name": r.prod_name || "",
    "Pack/ Box": r.pack_box || "",
    "Stick": r.stick || "",
    "FACTORY": r.factory || "",
    "FAM": r.fam || "",
    "Prod. Status": r.prod_status || "Existing",
    "Brand Status": r.brand_status || "Active",
    "Brand Focus": r.brand_focus || "MEDIUM"
  };
}
__name(mapProductRowToQmaps, "mapProductRowToQmaps");
__name2(mapProductRowToQmaps, "mapProductRowToQmaps");
__name22(mapProductRowToQmaps, "mapProductRowToQmaps");

async function getAllOrgUsers(request, env) {
  if (!env || !env.DB) {
    throw new Error("Binding D1 (env.DB) tidak tersedia.");
  }
  const { results } = await env.DB.prepare(`
    SELECT nik, amo, wh,
           COALESCE(chanel, '') AS chanel,
           COALESCE(nik_leader, '') AS nik_leader,
           COALESCE(leader, '') AS leader,
           region,
           name AS name_sr,
           position,
           COALESCE(in_out, '') AS in_out,
           unit,
           whatsapp AS sr_whatsapp,
           COALESCE(login_date, '') AS login_date,
           COALESCE(device_registration, '') AS device_registration,
           COALESCE(login_location, '') AS login_location,
           profile_url,
           face_descriptor
    FROM org_users
    ORDER BY
      CASE
        WHEN UPPER(position) IN ('SR-WS', 'SR-MO', 'SR-RT') THEN 1
        WHEN UPPER(position) IN ('HOD', 'SPV-WS', 'SPV-RT') THEN 2
        WHEN UPPER(position) = 'AREA MANAGER' THEN 3
        WHEN UPPER(position) = 'FMS' THEN 4
        WHEN UPPER(position) = 'MD' THEN 5
        WHEN UPPER(position) = 'CHIEF ADMIN' THEN 6
        WHEN UPPER(position) LIKE 'ADMIN%' THEN 7
        WHEN UPPER(position) = 'DRIVER' THEN 8
        ELSE 9
      END,
      CASE
        WHEN UPPER(wh) LIKE '%BANJARMASIN%' THEN 1
        WHEN UPPER(wh) LIKE '%BATULICIN%' THEN 2
        WHEN UPPER(wh) LIKE '%HULU SUNGAI%' THEN 3
        ELSE 4
      END,
      CASE
        WHEN UPPER(position) = 'SR-WS' THEN 1
        WHEN UPPER(position) = 'SR-MO' THEN 2
        WHEN UPPER(position) = 'SR-RT' THEN 3
        ELSE 4
      END,
      nik ASC
  `).all();
  return { users: Array.isArray(results) ? results : [], source: "D1" };
}
__name(getAllOrgUsers, "getAllOrgUsers");
__name2(getAllOrgUsers, "getAllOrgUsers");
__name22(getAllOrgUsers, "getAllOrgUsers");

var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cleanPath = url.pathname.replace(/\/+$/, "");

    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // =========================================================================
    // PROXY PDF (GOOGLE DRIVE / EXTERNAL URL -> BYPASS CORS)
    // =========================================================================
    if (cleanPath === "/api/proxy-pdf" && request.method === "GET") {
      try {
        const rawTarget = (url.searchParams.get("url") || "").trim();
        if (!rawTarget || !/^https?:\/\//i.test(rawTarget)) {
          return jsonWithCors({ ok: false, success: false, message: "Parameter url tidak valid." }, 400);
        }
        const directUrl = toDirectDriveDownloadUrl(rawTarget);
        const upstream = await fetch(directUrl, {
          redirect: "follow",
          headers: {
            "User-Agent": "Mozilla/5.0"
          }
        });
        if (!upstream.ok) {
          return jsonWithCors({ ok: false, success: false, message: `Upstream HTTP ${upstream.status}` }, upstream.status);
        }
        const contentType = upstream.headers.get("Content-Type") || "application/pdf";
        const body = await upstream.arrayBuffer();
        return new Response(body, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            "Content-Type": contentType,
            "Cache-Control": "no-store"
          }
        });
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 502);
      }
    }

    // =========================================================================
    // PRODUCT DETAIL API
    // =========================================================================
    const isProductApi = cleanPath === "/api/product_detail" || cleanPath === "/api/products";
    const isProductBulkApi = cleanPath === "/api/product_detail/bulk" || cleanPath === "/api/products/bulk";
    const isProductSeedApi = cleanPath === "/api/product_detail/seed" || cleanPath === "/api/products/seed";
    const isProductItemApi =
      (cleanPath.startsWith("/api/product_detail/") && !isProductBulkApi && !isProductSeedApi) ||
      (cleanPath.startsWith("/api/products/") && !isProductBulkApi && !isProductSeedApi);

    if (isProductApi && request.method === "GET") {
      try {
        await ensureProductsTable(env);
        const { results } = await env.DB.prepare(
          "SELECT prod_code, prod_name, pack_box, stick, factory, fam, prod_status, brand_status, brand_focus FROM product_detail ORDER BY rowid ASC"
        ).all();
        const products = (results || []).map(mapProductRowToQmaps);
        return jsonWithCors(products, 200);
      } catch (err) {
        return jsonWithCors({ success: false, error: err.message }, 500);
      }
    }

    if (isProductBulkApi && request.method === "POST") {
      try {
        await ensureProductsTable(env);
        const items = await request.json();
        if (!Array.isArray(items)) {
          return jsonWithCors({ ok: false, error: "Body harus berupa array JSON." }, 400);
        }
        const stmt = env.DB.prepare(`
          INSERT INTO product_detail (
            prod_code, prod_name, pack_box, stick, factory, fam,
            prod_status, brand_status, brand_focus, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(prod_code) DO UPDATE SET
            prod_name = excluded.prod_name,
            pack_box = excluded.pack_box,
            stick = excluded.stick,
            factory = excluded.factory,
            fam = excluded.fam,
            prod_status = excluded.prod_status,
            brand_status = excluded.brand_status,
            brand_focus = excluded.brand_focus,
            updated_at = datetime('now')
        `);
        const batch = items
          .filter((i) => i && String(i["Prod. Code"] || "").trim() !== "")
          .map((i) =>
            stmt.bind(
              String(i["Prod. Code"] || "").trim(),
              String(i["Prod. Name"] || "").trim(),
              String(i["Pack/ Box"] ?? "").trim(),
              String(i["Stick"] ?? "").trim(),
              String(i["FACTORY"] ?? i["Proper Factory"] ?? "").trim(),
              String(i["FAM"] ?? i["Brand Fam"] ?? "").trim(),
              String(i["Prod. Status"] || "Existing").trim(),
              String(i["Brand Status"] || "Active").trim(),
              String(i["Brand Focus"] || "MEDIUM").trim().toUpperCase()
            )
          );
        if (batch.length > 0) {
          await env.DB.batch(batch);
        }
        return jsonWithCors({ ok: true, imported: batch.length }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, error: err.message }, 500);
      }
    }

    if (isProductSeedApi && request.method === "GET") {
      try {
        await ensureProductsTable(env);
        const seedUrl = `${url.origin}/data/mapping-brand.json?t=${Date.now()}`;
        const res = env && env.ASSETS ? await env.ASSETS.fetch(new Request(seedUrl)) : await fetch(seedUrl);
        if (!res.ok) {
          return jsonWithCors({ ok: false, error: `Gagal baca mapping-brand.json (HTTP ${res.status})` }, 404);
        }
        const raw = await res.json();
        let items = [];
        if (Array.isArray(raw)) {
          items = raw;
        } else if (raw && typeof raw === "object") {
          if (Array.isArray(raw.records)) items = raw.records;
          else if (Array.isArray(raw.data)) items = raw.data;
          else if (Array.isArray(raw.items)) items = raw.items;
          else if (Array.isArray(raw.rows)) items = raw.rows;
          else {
            items = Object.entries(raw)
              .filter(([_, m]) => m && typeof m === "object" && !Array.isArray(m))
              .map(([code, m]) => ({
                "Prod. Code": code,
                "Prod. Name": m.brand ?? m["Prod. Name"] ?? "",
                "Pack/ Box": m.pack_box ?? m["Pack/ Box"] ?? "",
                "Stick": m.sticks ?? m.Stick ?? "",
                "FACTORY": m.factory ?? m.FACTORY ?? "",
                "FAM": m.fam ?? m.FAM ?? "",
                "Prod. Status": m["Prod. Status"] ?? m.prod_status ?? "Existing",
                "Brand Status": m["Brand Status"] ?? m.brand_status ?? "Active",
                "Brand Focus": m["Brand Focus"] ?? m.brand_focus ?? "MEDIUM"
              }));
          }
        }
        await env.DB.prepare(
          "DELETE FROM product_detail WHERE prod_code IN ('records', 'data', 'items', 'rows', 'columns', 'headers', 'meta', 'updatedAt', 'version')"
        ).run();
        const stmt = env.DB.prepare(`
          INSERT INTO product_detail (
            prod_code, prod_name, pack_box, stick, factory, fam,
            prod_status, brand_status, brand_focus, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(prod_code) DO UPDATE SET
            prod_name = excluded.prod_name,
            pack_box = excluded.pack_box,
            stick = excluded.stick,
            factory = excluded.factory,
            fam = excluded.fam,
            prod_status = excluded.prod_status,
            brand_status = excluded.brand_status,
            brand_focus = excluded.brand_focus,
            updated_at = datetime('now')
        `);
        const batch = items
          .filter((i) => i && String(i["Prod. Code"] || "").trim() !== "")
          .map((i) =>
            stmt.bind(
              String(i["Prod. Code"] || "").trim(),
              String(i["Prod. Name"] || "").trim(),
              String(i["Pack/ Box"] ?? "").trim(),
              String(i["Stick"] ?? "").trim(),
              String(i["FACTORY"] ?? i["Proper Factory"] ?? "").trim(),
              String(i["FAM"] ?? i["Brand Fam"] ?? "").trim(),
              String(i["Prod. Status"] || "Existing").trim(),
              String(i["Brand Status"] || "Active").trim(),
              String(i["Brand Focus"] || "MEDIUM").trim().toUpperCase()
            )
          );
        if (batch.length > 0) await env.DB.batch(batch);
        return jsonWithCors({ ok: true, seeded: batch.length }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, error: err.message }, 500);
      }
    }

    if (isProductApi && request.method === "POST") {
      try {
        await ensureProductsTable(env);
        const i = await request.json();
        const code = String(i["Prod. Code"] || "").trim();
        if (!code) {
          return jsonWithCors({ ok: false, error: "Prod. Code wajib diisi." }, 400);
        }
        await env.DB.prepare(`
          INSERT INTO product_detail (
            prod_code, prod_name, pack_box, stick, factory, fam,
            prod_status, brand_status, brand_focus, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(prod_code) DO UPDATE SET
            prod_name = excluded.prod_name,
            pack_box = excluded.pack_box,
            stick = excluded.stick,
            factory = excluded.factory,
            fam = excluded.fam,
            prod_status = excluded.prod_status,
            brand_status = excluded.brand_status,
            brand_focus = excluded.brand_focus,
            updated_at = datetime('now')
        `).bind(
          code,
          String(i["Prod. Name"] || "").trim(),
          String(i["Pack/ Box"] ?? "").trim(),
          String(i["Stick"] ?? "").trim(),
          String(i["FACTORY"] ?? i["Proper Factory"] ?? "").trim(),
          String(i["FAM"] ?? i["Brand Fam"] ?? "").trim(),
          String(i["Prod. Status"] || "Existing").trim(),
          String(i["Brand Status"] || "Active").trim(),
          String(i["Brand Focus"] || "MEDIUM").trim().toUpperCase()
        ).run();
        return jsonWithCors({ ok: true, code }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, error: err.message }, 500);
      }
    }

    if (isProductItemApi && request.method === "PUT") {
      try {
        await ensureProductsTable(env);
        const code = decodeURIComponent(
          cleanPath.replace(/^\/api\/(product_detail|products)\//, "")
        ).trim();
        if (!code) {
          return jsonWithCors({ ok: false, error: "Prod. Code wajib diisi." }, 400);
        }
        const i = await request.json();
        await env.DB.prepare(`
          UPDATE product_detail SET
            prod_name = ?, pack_box = ?, stick = ?, factory = ?, fam = ?,
            prod_status = ?, brand_status = ?, brand_focus = ?, updated_at = datetime('now')
          WHERE prod_code = ?
        `).bind(
          String(i["Prod. Name"] || "").trim(),
          String(i["Pack/ Box"] ?? "").trim(),
          String(i["Stick"] ?? "").trim(),
          String(i["FACTORY"] ?? i["Proper Factory"] ?? "").trim(),
          String(i["FAM"] ?? i["Brand Fam"] ?? "").trim(),
          String(i["Prod. Status"] || "Existing").trim(),
          String(i["Brand Status"] || "Active").trim(),
          String(i["Brand Focus"] || "MEDIUM").trim().toUpperCase(),
          code
        ).run();
        return jsonWithCors({ ok: true, code }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, error: err.message }, 500);
      }
    }

    // =========================================================================
    // CLOUDFLARE API PROXY
    // =========================================================================
    if (url.pathname.startsWith("/api/cf-proxy/")) {
      try {
        const cfPath = url.pathname.replace("/api/cf-proxy", "") + url.search;
        const cfUrl = `https://api.cloudflare.com/client/v4${cfPath}`;
        const authHeader = request.headers.get("Authorization");
        if (!authHeader) {
          return jsonWithCors({ success: false, error: "Missing Authorization header" }, 401);
        }
        const cfRes = await fetch(cfUrl, {
          method: request.method,
          headers: {
            "Authorization": authHeader,
            "Content-Type": "application/json"
          },
          body: ["GET", "HEAD"].includes(request.method) ? void 0 : await request.text()
        });
        const data = await cfRes.text();
        return new Response(data, {
          status: cfRes.status,
          headers: {
            ...CORS_HEADERS,
            "Content-Type": "application/json"
          }
        });
      } catch (err) {
        return jsonWithCors({ success: false, error: err.message }, 502);
      }
    }

    // =========================================================================
    // USERS / FACE API
    // =========================================================================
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
        return jsonWithCors({
          success: true,
          updated: result.meta?.changes || 0
        }, 200);
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // =========================================================================
    // CUSTOMERS API
    // =========================================================================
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
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const batch = [];
        if (Array.isArray(headers) && headers.length > 0) {
          batch.push(stmt.bind("__META_HEADERS__", "", "", "", "", "", "", "", "", "", "", null, null, "", "", "", JSON.stringify(headers), now));
        }
        if (Array.isArray(rows) && rows.length > 0) {
          for (const r of rows) {
            const rawArr = Array.isArray(r.rawRow) ? r.rawRow : [];
            const full81Row = rawArr.length === 80 ? [r.customer || (r.id && r.company ? `[${r.id}] ${r.company}` : r.id || ""), ...rawArr] : rawArr;
            batch.push(stmt.bind(
              r.id || "",
              r.customer || "",
              r.company || "",
              r.amo || "",
              r.wh || "",
              r.ch || "",
              r.reg || "",
              r.nama_sr || "",
              r.nik || "",
              r.channel || "",
              r.leader || "",
              r.latitude !== null && r.latitude !== "" ? Number(r.latitude) : null,
              r.longitude !== null && r.longitude !== "" ? Number(r.longitude) : null,
              r.kpp_status || "",
              r.phone || "",
              r.outlet_status || "Belum",
              JSON.stringify(full81Row),
              now
            ));
          }
        }
        if (batch.length > 0) await env.DB.batch(batch);
        return jsonWithCors({ success: true, inserted: Array.isArray(rows) ? rows.length : 0 });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    if (url.pathname === "/api/customers") {
      try {
        const regionsParam = url.searchParams.get("regions") || "";
        const isAll = url.searchParams.get("all") === "1";
        const includeRaw = url.searchParams.get("includeRaw") === "1";
        const maxPerPage = includeRaw ? 1e3 : 5e3;
        const requestedLimit = parseInt(url.searchParams.get("limit") || (includeRaw ? "500" : "2000"), 10);
        const limit = Math.min(maxPerPage, Math.max(1, isNaN(requestedLimit) ? maxPerPage : requestedLimit));
        const offset = Math.max(0, parseInt(url.searchParams.get("offset") || "0", 10) || 0);
        const metaRow = includeRaw ? await env.DB.prepare("SELECT raw_json FROM customers WHERE id = '__META_HEADERS__'").first() : null;
        let activeHeaders = DEFAULT_CALLSHEET_81_HEADERS;
        if (metaRow && metaRow.raw_json) {
          try {
            activeHeaders = JSON.parse(metaRow.raw_json);
          } catch (_) {
          }
        }
        const cols = includeRaw
          ? "id, customer, company, amo, wh, reg, nama_sr, nik, channel, latitude, longitude, kpp_status, phone, outlet_status, raw_json"
          : "id, customer, company, amo, wh, reg, nama_sr, nik, channel, latitude, longitude, kpp_status, phone, outlet_status";
        const conds = ["id != '__META_HEADERS__'"];
        const params = [];
        if (!isAll && regionsParam) {
          const regList = regionsParam.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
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
        const mapped = rows.map((r) => {
          let fullRow = void 0;
          if (includeRaw && r.raw_json) {
            try {
              const parsed = JSON.parse(r.raw_json);
              fullRow = Array.isArray(parsed) && parsed.length === 80 ? [r.customer || (r.id && r.company ? `[${r.id}] ${r.company}` : r.id || ""), ...parsed] : parsed;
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

    if (url.pathname === "/api/checkin" && request.method === "POST") {
      try {
        const body = await request.json();
        if (env && env.DB) {
          await env.DB.prepare(
            "UPDATE customers SET outlet_status = 'Sukses', updated_at = ? WHERE id = ?"
          ).bind((/* @__PURE__ */ new Date()).toISOString(), body.customerId).run();
        }
        return jsonWithCors({ success: true });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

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
        const activeHeaders = metaRow && metaRow.raw_json ? JSON.parse(metaRow.raw_json) : DEFAULT_CALLSHEET_81_HEADERS;
        const { users: orgRows } = await getAllOrgUsers(request, env);
        const regLookup = {};
        for (const org of orgRows || []) {
          const rKey = String(org.region || "").trim().toUpperCase();
          if (rKey) regLookup[rKey] = org;
        }
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const stmts = [];
        for (const u of updates) {
          const idVal = String(u.id || u.Customer || u.Id || "").trim();
          if (!idVal) continue;
          const regVal = u.REG !== void 0 && u.REG !== "-" ? String(u.REG).trim().toUpperCase() : null;
          const matchedOrg = regVal ? regLookup[regVal] : null;
          const whVal = u.WH !== void 0 && u.WH !== "-" ? String(u.WH).trim() : matchedOrg?.wh || null;
          const amoVal = (u.Amo ?? u.AMO) !== void 0 && (u.Amo ?? u.AMO) !== "-" ? String(u.Amo ?? u.AMO).trim() : matchedOrg?.amo || null;
          const compVal = (u.Company ?? u.COMPANY) !== void 0 && (u.Company ?? u.COMPANY) !== "-" ? String(u.Company ?? u.COMPANY).trim() : null;
          const chVal = (u.CH ?? u.Channel ?? u.CHANNEL ?? u["CAT CH"]) !== void 0 && (u.CH ?? u.Channel ?? u.CHANNEL ?? u["CAT CH"]) !== "-" ? String(u.CH ?? u.Channel ?? u.CHANNEL ?? u["CAT CH"]).trim() : null;
          const kppVal = (u["Kpp Status"] ?? u["KPP STATUS"]) !== void 0 && (u["Kpp Status"] ?? u["KPP STATUS"]) !== "-" ? String(u["Kpp Status"] ?? u["KPP STATUS"]).trim() : null;
          const statusVal = (u["Outlet Status"] ?? u["OUTLET STATUS"]) !== void 0 && (u["Outlet Status"] ?? u["OUTLET STATUS"]) !== "-" ? String(u["Outlet Status"] ?? u["OUTLET STATUS"]).trim() : null;
          const srNameVal = (u["Nama SR"] ?? u["NAMA SR"]) !== void 0 && (u["Nama SR"] ?? u["NAMA SR"]) !== "-" ? String(u["Nama SR"] ?? u["NAMA SR"]).trim() : matchedOrg?.name_sr || null;
          const nikVal = (u.Nik ?? u.NIK) !== void 0 && (u.Nik ?? u.NIK) !== "-" ? String(u.Nik ?? u.NIK).trim() : matchedOrg?.nik || null;
          const leaderVal = (u.Leader ?? u.LEADER) !== void 0 && (u.Leader ?? u.LEADER) !== "-" ? String(u.Leader ?? u.LEADER).trim() : matchedOrg?.leader || null;
          const phoneVal = (u.Phone ?? u.PHONE) !== void 0 && (u.Phone ?? u.PHONE) !== "-" ? String(u.Phone ?? u.PHONE).trim() : null;
          const rawLat = u.Latitude ?? u.LAT;
          const rawLng = u.Longitude ?? u.LONG;
          const latVal = rawLat !== void 0 && rawLat !== "" && rawLat !== "-" && !isNaN(Number(rawLat)) ? Number(rawLat) : null;
          const lngVal = rawLng !== void 0 && rawLng !== "" && rawLng !== "-" && !isNaN(Number(rawLng)) ? Number(rawLng) : null;
          const ordered81Values = activeHeaders.map((h) => u[h] !== void 0 && u[h] !== null ? String(u[h]) : "");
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
              regVal, whVal, amoVal, compVal, chVal, kppVal, statusVal,
              srNameVal, nikVal, leaderVal, phoneVal, latVal, lngVal,
              rawJsonStr, now, idVal, idVal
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

    // =========================================================================
    // SALES DETAIL API
    // =========================================================================
    const isSyncSalesDetailApi = cleanPath === "/api/sync/sales_detail" || cleanPath === "/api/sync/sales-detail";
    const isSalesDetailBioSummaryApi =
      cleanPath === "/api/sales_detail/bio_summary" ||
      cleanPath === "/api/sales-detail/bio_summary" ||
      cleanPath === "/api/sales_detail/bio-summary" ||
      cleanPath === "/api/sales-detail/bio-summary";
    const isSalesDetailApi = cleanPath === "/api/sales_detail" || cleanPath === "/api/sales-detail";

    if (isSyncSalesDetailApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureSalesDetailTable(env);
        const body = await request.json();
        const rows = Array.isArray(body.rows) ? body.rows : [];
        const replaceYm = String(body.replace_ym || "").trim();
        const replaceRange = Array.isArray(body.replace_range) ? body.replace_range : null;

        if (rows.length === 0) {
          if (replaceYm) {
            await env.DB.prepare("DELETE FROM sales_detail WHERE sales_ym = ?").bind(replaceYm).run();
          } else if (replaceRange && replaceRange.length === 2 && replaceRange[0] && replaceRange[1]) {
            await env.DB.prepare(
              "DELETE FROM sales_detail WHERE sales_date >= ? AND sales_date <= ?"
            ).bind(String(replaceRange[0]).trim(), String(replaceRange[1]).trim()).run();
          }
          return jsonWithCors({ ok: true, success: true, inserted: 0, valid_rows: 0 }, 200);
        }

        const firstObj = normalizeSalesRowObj(rows[0]);
        const receivedKeys = Object.keys(firstObj);
        const preparedRows = rows.map((raw) => {
          const r = normalizeSalesRowObj(raw);
          const nm = buildNormalizedKeyMap(r);
          const dt = normSalesDate(pickSalesField(r, nm, ["Sales Date", "sales_date", "Date"]));
          const prodCode = String(pickSalesField(r, nm, ["Prod. Code", "prod_code", "Product Code"])).trim();
          const custCode = String(pickSalesField(r, nm, ["Customer Code", "customer_code", "Cust Code"])).trim();
          return {
            row_no: String(pickSalesField(r, nm, ["No", "row_no", "No."])).trim(),
            org_code: String(pickSalesField(r, nm, ["Org. Code", "org_code"])).trim(),
            org_name: String(pickSalesField(r, nm, ["Org. Name", "org_name"])).trim(),
            from_wh: String(pickSalesField(r, nm, ["From W/H", "from_wh", "From WH"])).trim(),
            ws_name: String(pickSalesField(r, nm, ["Ws. Name", "ws_name", "WH", "Warehouse"])).trim(),
            region: String(pickSalesField(r, nm, ["Region", "region", "REG"])).trim(),
            sales_man: String(pickSalesField(r, nm, ["Sales Man", "sales_man", "Salesman"])).trim(),
            sales_man_name: String(pickSalesField(r, nm, ["Sales Man Name", "sales_man_name"])).trim(),
            sales_date: dt.iso,
            sales_ym: dt.ym,
            sales_time: String(pickSalesField(r, nm, ["Sales Time", "sales_time"])).trim(),
            customer_code: custCode,
            customer_name: String(pickSalesField(r, nm, ["Customer Name", "customer_name", "Company"])).trim(),
            channel_high: String(pickSalesField(r, nm, ["Channel(High)", "channel_high"])).trim(),
            channel_mid: String(pickSalesField(r, nm, ["Channel(Mid)", "channel_mid", "CH"])).trim(),
            channel_low: String(pickSalesField(r, nm, ["Channel(Low)", "channel_low"])).trim(),
            prod_code: prodCode,
            batch_no: String(pickSalesField(r, nm, ["Batch No.", "batch_no", "Batch No"])).trim(),
            prod_name: String(pickSalesField(r, nm, ["Prod. Name", "prod_name", "Brand"])).trim(),
            virtual_customer: String(pickSalesField(r, nm, ["Virtual Customer", "virtual_customer"])).trim(),
            virtual_customer_name: String(pickSalesField(r, nm, ["Virtual Customer Name", "virtual_customer_name"])).trim(),
            remark: String(pickSalesField(r, nm, ["Remark", "remark"])).trim(),
            sales_qty: toSalesNumber(pickSalesField(r, nm, ["Sales Qty.", "sales_qty", "Sales Qty"], 0)),
            sales_price: toSalesNumber(pickSalesField(r, nm, ["Sales Price", "sales_price"], 0))
          };
        });

        const validRows = preparedRows.filter(
          (p) => p.prod_code !== "" || p.sales_date !== "" || p.customer_code !== ""
        ).length;

        if (validRows === 0) {
          return jsonWithCors({
            ok: false,
            success: false,
            error: "Semua baris terbaca kosong (prod_code, sales_date, dan customer_code kosong). Cek format JSON yang dikirim.",
            received_keys: receivedKeys,
            sample_row: firstObj
          }, 400);
        }

        if (replaceYm) {
          await env.DB.prepare("DELETE FROM sales_detail WHERE sales_ym = ?").bind(replaceYm).run();
        } else if (replaceRange && replaceRange.length === 2 && replaceRange[0] && replaceRange[1]) {
          await env.DB.prepare(
            "DELETE FROM sales_detail WHERE sales_date >= ? AND sales_date <= ?"
          ).bind(String(replaceRange[0]).trim(), String(replaceRange[1]).trim()).run();
        }

        const insertStmt = env.DB.prepare(`
          INSERT INTO sales_detail (
            row_no, org_code, org_name, from_wh, ws_name, region,
            sales_man, sales_man_name, sales_date, sales_ym, sales_time,
            customer_code, customer_name, channel_high, channel_mid, channel_low,
            prod_code, batch_no, prod_name, virtual_customer, virtual_customer_name,
            remark, sales_qty, sales_price
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const BATCH_SIZE = 100;
        let inserted = 0;
        for (let i = 0; i < preparedRows.length; i += BATCH_SIZE) {
          const chunk = preparedRows.slice(i, i + BATCH_SIZE);
          const stmts = chunk.map((r) =>
            insertStmt.bind(
              r.row_no, r.org_code, r.org_name, r.from_wh, r.ws_name, r.region,
              r.sales_man, r.sales_man_name, r.sales_date, r.sales_ym, r.sales_time,
              r.customer_code, r.customer_name, r.channel_high, r.channel_mid, r.channel_low,
              r.prod_code, r.batch_no, r.prod_name, r.virtual_customer, r.virtual_customer_name,
              r.remark, r.sales_qty, r.sales_price
            )
          );
          await env.DB.batch(stmts);
          inserted += chunk.length;
        }
        return jsonWithCors({
          ok: true,
          success: true,
          inserted,
          valid_rows: validRows,
          received_keys: receivedKeys
        }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, error: err.message }, 500);
      }
    }

    // GET /api/sales_detail/bio_summary — SUMIFS total BIO per Prod. Code & Year (2025, 2026, 2027)
    if (isSalesDetailBioSummaryApi && request.method === "GET") {
      try {
        await ensureProductsTable(env);
        await ensureSalesDetailTable(env);
        const { results } = await env.DB.prepare(`
          SELECT
            UPPER(TRIM(COALESCE(s.prod_code, ''))) AS prod_code,
            CASE
              WHEN LENGTH(TRIM(COALESCE(s.sales_ym, ''))) >= 4 THEN SUBSTR(TRIM(s.sales_ym), 1, 4)
              WHEN LENGTH(TRIM(COALESCE(s.sales_date, ''))) >= 4 THEN SUBSTR(TRIM(s.sales_date), 1, 4)
              ELSE ''
            END AS yr,
            SUM(
              (COALESCE(s.sales_qty, 0) * CAST(COALESCE(NULLIF(TRIM(p.stick), ''), 0) AS REAL)) / 10000.0
            ) AS total_bio
          FROM sales_detail s
          LEFT JOIN product_detail p
            ON UPPER(TRIM(s.prod_code)) = UPPER(TRIM(p.prod_code))
          WHERE TRIM(COALESCE(s.prod_code, '')) != ''
          GROUP BY prod_code, yr
          HAVING yr IN ('2025', '2026', '2027')
        `).all();
        return new Response(JSON.stringify({
          ok: true,
          success: true,
          rows: results || []
        }), {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            "Content-Type": "application/json",
            "Cache-Control": "no-store"
          }
        });
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isSalesDetailApi && request.method === "GET") {
      try {
        await ensureProductsTable(env);
        await ensureSalesDetailTable(env);
        const p = url.searchParams;
        const monthsParam = (p.get("months") || p.get("ym") || "").trim();
        const dateFrom = (p.get("date_from") || p.get("dateFrom") || "").trim();
        const dateTo = (p.get("date_to") || p.get("dateTo") || "").trim();
        const wsName = (p.get("ws_name") || p.get("wh") || "").trim();
        const region = (p.get("region") || "").trim();
        const ch = (p.get("ch") || "").trim().toUpperCase();
        const salesMan = (p.get("sales_man") || p.get("salesMan") || "").trim();
        const limit = Math.min(Math.max(Number(p.get("limit") || 1e5), 1), 1e5);
        const offset = Math.max(Number(p.get("offset") || 0), 0);
        const where = [];
        const binds = [];
        if (monthsParam) {
          const mList = monthsParam.split(",").map((x) => x.trim()).filter(Boolean);
          if (mList.length > 0) {
            where.push(`s.sales_ym IN (${mList.map(() => "?").join(",")})`);
            binds.push(...mList);
          }
        }
        if (dateFrom) {
          where.push("s.sales_date >= ?");
          binds.push(dateFrom);
        }
        if (dateTo) {
          where.push("s.sales_date <= ?");
          binds.push(dateTo);
        }
        if (wsName && wsName.toUpperCase() !== "ALL") {
          where.push("s.ws_name = ?");
          binds.push(wsName);
        }
        if (region && region.toUpperCase() !== "ALL") {
          where.push("s.region = ?");
          binds.push(region);
        }
        if (ch === "WS") {
          where.push("LOWER(TRIM(COALESCE(s.channel_mid, ''))) = 'wholesaler'");
        } else if (ch === "NON WS") {
          where.push("LOWER(TRIM(COALESCE(s.channel_mid, ''))) != 'wholesaler'");
        }
        if (salesMan) {
          where.push("(s.sales_man LIKE ? OR UPPER(s.sales_man_name) LIKE UPPER(?))");
          binds.push(`%${salesMan}%`, `%${salesMan}%`);
        }
        const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
        const countRes = await env.DB.prepare(
          `SELECT COUNT(*) AS total FROM sales_detail s ${whereSql}`
        ).bind(...binds).first();
        const dataRes = await env.DB.prepare(`
          SELECT
            s.row_no AS "No",
            s.org_code AS "Org. Code",
            s.org_name AS "Org. Name",
            s.from_wh AS "From W/H",
            s.ws_name AS "Ws. Name",
            s.region AS "Region",
            s.sales_man AS "Sales Man",
            s.sales_man_name AS "Sales Man Name",
            s.sales_date AS "Sales Date",
            s.sales_time AS "Sales Time",
            s.customer_code AS "Customer Code",
            s.customer_name AS "Customer Name",
            s.channel_high AS "Channel(High)",
            s.channel_mid AS "Channel(Mid)",
            s.channel_low AS "Channel(Low)",
            CASE
              WHEN LOWER(TRIM(COALESCE(s.channel_mid, ''))) = 'wholesaler' THEN 'WS'
              ELSE 'NON WS'
            END AS "CH",
            s.prod_code AS "Prod. Code",
            s.batch_no AS "Batch No.",
            s.prod_name AS "Prod. Name",
            COALESCE(NULLIF(TRIM(p.prod_name), ''), s.prod_name, '') AS "Brand",
            COALESCE(p.factory, '') AS "FACTORY",
            COALESCE(p.fam, '') AS "FAM",
            s.virtual_customer AS "Virtual Customer",
            s.virtual_customer_name AS "Virtual Customer Name",
            s.remark AS "Remark",
            s.sales_qty AS "Sales Qty.",
            CAST(COALESCE(NULLIF(TRIM(p.stick), ''), 0) AS REAL) AS "Stick",
            (s.sales_qty * CAST(COALESCE(NULLIF(TRIM(p.stick), ''), 0) AS REAL)) / 10000.0 AS "BIO",
            s.sales_price AS "Sales Price"
          FROM sales_detail s
          LEFT JOIN product_detail p
            ON UPPER(TRIM(s.prod_code)) = UPPER(TRIM(p.prod_code))
          ${whereSql}
          ORDER BY s.sales_date DESC, s.id DESC
          LIMIT ? OFFSET ?
        `).bind(...binds, limit, offset).all();
        const rows = dataRes.results || [];
        return jsonWithCors({
          ok: true,
          success: true,
          total: Number(countRes?.total || 0),
          count: rows.length,
          offset,
          limit,
          rows
        }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, error: err.message }, 500);
      }
    }

    // =========================================================================
    // PROGRAM DETAIL API (CLOUDFLARE D1 + EDIT PUT + AUTO SYNC REALIZATION)
    // =========================================================================
    const isSyncProgramDetailApi = cleanPath === "/api/sync/program_detail" || cleanPath === "/api/sync/program-detail";
    const isProgramDetailApi = cleanPath === "/api/program_detail" || cleanPath === "/api/program-detail";
    const isProgramDetailItemApi =
      cleanPath.startsWith("/api/program_detail/") || cleanPath.startsWith("/api/program-detail/");

    if (isSyncProgramDetailApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureProgramDetailTable(env);
        const body = await request.json();
        const headers = Array.isArray(body.headers) ? body.headers : [];
        const rows = Array.isArray(body.rows) ? body.rows : [];

        const stmt = env.DB.prepare(`
          INSERT OR REPLACE INTO program_detail
          (uniq_id, tanggal, amo, wh, reg, salesman, program, reward, cust_id, cust_name, raw_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        if (headers.length > 0) {
          await stmt.bind("__META_HEADERS__", "", "", "", "", "", "", "", "", "", JSON.stringify(headers)).run();
        }

        const BATCH_SIZE = 100;
        let inserted = 0;
        for (let i = 0; i < rows.length; i += BATCH_SIZE) {
          const chunk = rows.slice(i, i + BATCH_SIZE);
          const batch = chunk.map((r) =>
            stmt.bind(
              String(r.uniq_id || ""),
              String(r.tanggal || ""),
              String(r.amo || "").trim().toUpperCase(),
              String(r.wh || "").trim().toUpperCase(),
              String(r.reg || "").trim().toUpperCase(),
              String(r.salesman || "").trim().toUpperCase(),
              String(r.program || "").trim().toUpperCase(),
              String(r.reward || "").trim().toUpperCase(),
              String(r.cust_id || "").trim(),
              String(r.cust_name || "").trim().toUpperCase(),
              JSON.stringify(Array.isArray(r.rawRow) ? r.rawRow : [])
            )
          );
          if (batch.length > 0) {
            await env.DB.batch(batch);
            inserted += batch.length;
          }
        }

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, inserted, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isProgramDetailApi && request.method === "GET") {
      try {
        await ensureProgramDetailTable(env);
        const amo = (url.searchParams.get("amo") || "ALL").trim().toUpperCase();
        const wh = (url.searchParams.get("wh") || "ALL").trim().toUpperCase();
        const reg = (url.searchParams.get("region") || "ALL").trim().toUpperCase();
        const salesMan = (url.searchParams.get("salesMan") || "").trim().toUpperCase();
        const program = (url.searchParams.get("program") || "ALL").trim().toUpperCase();
        const reward = (url.searchParams.get("reward") || "ALL").trim().toUpperCase();
        const custId = (url.searchParams.get("custId") || "").trim().toUpperCase();
        const custName = (url.searchParams.get("custName") || "").trim().toUpperCase();
        const dateFrom = (url.searchParams.get("dateFrom") || "").trim();
        const dateTo = (url.searchParams.get("dateTo") || "").trim();
        const offset = Math.max(0, parseInt(url.searchParams.get("offset") || "0", 10) || 0);
        const limit = Math.min(5e3, Math.max(1, parseInt(url.searchParams.get("limit") || "5000", 10) || 5000));

        const conds = ["uniq_id != '__META_HEADERS__'"];
        const params = [];
        if (amo !== "ALL") {
          conds.push("UPPER(amo) = ?");
          params.push(amo);
        }
        if (wh !== "ALL") {
          conds.push("UPPER(wh) = ?");
          params.push(wh);
        }
        if (reg !== "ALL") {
          conds.push("UPPER(reg) = ?");
          params.push(reg);
        }
        if (program !== "ALL") {
          conds.push("UPPER(program) = ?");
          params.push(program);
        }
        if (reward !== "ALL") {
          conds.push("UPPER(reward) = ?");
          params.push(reward);
        }
        if (dateFrom) {
          conds.push("tanggal >= ?");
          params.push(dateFrom);
        }
        if (dateTo) {
          conds.push("tanggal <= ?");
          params.push(dateTo);
        }
        if (salesMan) {
          conds.push("UPPER(salesman) LIKE ?");
          params.push(`%${salesMan}%`);
        }
        if (custId) {
          conds.push("UPPER(cust_id) LIKE ?");
          params.push(`%${custId}%`);
        }
        if (custName) {
          conds.push("UPPER(cust_name) LIKE ?");
          params.push(`%${custName}%`);
        }

        const whereSql = "WHERE " + conds.join(" AND ");
        const metaRow = await env.DB.prepare("SELECT raw_json FROM program_detail WHERE uniq_id = '__META_HEADERS__'").first();
        const headers = metaRow && metaRow.raw_json ? JSON.parse(metaRow.raw_json) : [];
        const countRes = await env.DB.prepare(`SELECT COUNT(*) as total FROM program_detail ${whereSql}`).bind(...params).first();
        const totalMatched = Number(countRes?.total || 0);
        const dataRes = await env.DB.prepare(
          `SELECT uniq_id, raw_json FROM program_detail ${whereSql} ORDER BY tanggal DESC, amo ASC, wh ASC, reg ASC LIMIT ? OFFSET ?`
        ).bind(...params, limit, offset).all();

        const uniqIds = [];
        const rows = (dataRes.results || []).map((item) => {
          uniqIds.push(item.uniq_id);
          try {
            return JSON.parse(item.raw_json || "[]");
          } catch (_) {
            return [];
          }
        });

        let filterOptions = null;
        if (offset === 0) {
          const [amos, whs, regs, progs, rews] = await Promise.all([
            env.DB.prepare("SELECT DISTINCT amo FROM program_detail WHERE amo != '' AND uniq_id != '__META_HEADERS__' ORDER BY amo").all(),
            env.DB.prepare("SELECT DISTINCT wh FROM program_detail WHERE wh != '' AND uniq_id != '__META_HEADERS__' ORDER BY wh").all(),
            env.DB.prepare("SELECT DISTINCT reg FROM program_detail WHERE reg != '' AND uniq_id != '__META_HEADERS__' ORDER BY reg").all(),
            env.DB.prepare("SELECT DISTINCT program FROM program_detail WHERE program != '' AND uniq_id != '__META_HEADERS__' ORDER BY program").all(),
            env.DB.prepare("SELECT DISTINCT reward FROM program_detail WHERE reward != '' AND uniq_id != '__META_HEADERS__' ORDER BY reward").all()
          ]);
          filterOptions = {
            amo: (amos.results || []).map((r) => r.amo),
            wh: (whs.results || []).map((r) => r.wh),
            region: (regs.results || []).map((r) => r.reg),
            program: (progs.results || []).map((r) => r.program),
            reward: (rews.results || []).map((r) => r.reward)
          };
        }

        return jsonWithCors({
          ok: true,
          success: true,
          headers,
          uniqIds,
          rows,
          totalMatched,
          offset,
          nextOffset: offset + rows.length,
          hasMore: offset + rows.length < totalMatched,
          filterOptions
        });
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, headers: [], uniqIds: [], rows: [], totalMatched: 0, hasMore: false, warning: err.message }, 500);
      }
    }

    if (isProgramDetailItemApi && request.method === "PUT") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureProgramDetailTable(env);

        const uniqId = decodeURIComponent(
          cleanPath.replace(/^\/api\/(program_detail|program-detail)\//, "")
        ).trim();
        if (!uniqId || uniqId === "__META_HEADERS__") {
          return jsonWithCors({ ok: false, success: false, message: "uniq_id tidak valid." }, 400);
        }

        const existing = await env.DB.prepare(
          "SELECT uniq_id FROM program_detail WHERE uniq_id = ?"
        ).bind(uniqId).first();
        if (!existing) {
          return jsonWithCors({ ok: false, success: false, message: "Data tidak ditemukan." }, 404);
        }

        const body = await request.json();
        const headers = Array.isArray(body.headers) ? body.headers : [];
        const rawRow = Array.isArray(body.rawRow) ? body.rawRow : [];

        const normH = (h) => String(h || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        const findVal = (candidates) => {
          const idx = headers.findIndex((h) => candidates.includes(normH(h)));
          return idx !== -1 ? String(rawRow[idx] ?? "").trim() : "";
        };

        const tanggal = normSalesDate(findVal(["TANGGAL", "DATE", "SALESDATE"])).iso;
        const amo = findVal(["AMO"]).toUpperCase();
        const wh = findVal(["WH", "WAREHOUSE"]).toUpperCase();
        const reg = findVal(["REGION", "REG"]).toUpperCase();
        const salesman = findVal(["USERNAME", "SALESMAN", "NAMASR", "NIK"]).toUpperCase();
        const program = findVal(["PROGRAMNAME", "PROGRAM"]).toUpperCase();
        const reward = findVal(["GIMMICKNAME", "REWARD", "LOYALTY"]).toUpperCase();
        const custId = findVal(["CUSTOMER", "CUSTID", "CUSTOMERCODE"]);
        const custName = findVal(["COMPANY", "CUSTNAME", "CUSTOMERNAME"]).toUpperCase();

        await env.DB.prepare(`
          UPDATE program_detail
          SET tanggal = COALESCE(NULLIF(?, ''), tanggal),
              amo = COALESCE(NULLIF(?, ''), amo),
              wh = COALESCE(NULLIF(?, ''), wh),
              reg = COALESCE(NULLIF(?, ''), reg),
              salesman = COALESCE(NULLIF(?, ''), salesman),
              program = COALESCE(NULLIF(?, ''), program),
              reward = COALESCE(NULLIF(?, ''), reward),
              cust_id = COALESCE(NULLIF(?, ''), cust_id),
              cust_name = COALESCE(NULLIF(?, ''), cust_name),
              raw_json = ?
          WHERE uniq_id = ?
        `).bind(
          tanggal, amo, wh, reg, salesman, program, reward, custId, custName,
          JSON.stringify(rawRow), uniqId
        ).run();

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, uniq_id: uniqId, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    // =========================================================================
    // STOCK RESERVATION API (KOLOM VIRTUAL REAL-TIME + AUTO SYNC REALIZATION)
    // =========================================================================
    const isSyncStockResApi = cleanPath === "/api/sync/stock_reservation" || cleanPath === "/api/sync/stock-reservation";
    const isStockResApi = cleanPath === "/api/stock_reservation" || cleanPath === "/api/stock-reservation";
    const isStockResItemApi = cleanPath.startsWith("/api/stock_reservation/") || cleanPath.startsWith("/api/stock-reservation/");

    if (isSyncStockResApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureStockReservationTable(env);
        const body = await request.json();
        const rows = Array.isArray(body.rows) ? body.rows : [];
        if (body.replace_all === true) {
          await env.DB.prepare("DELETE FROM stock_reservation").run();
        }
        const stmt = env.DB.prepare(`
          INSERT INTO stock_reservation (
            amo, wh, program_name, gimmick_name,
            reservation, open_stock, realization_total, remaining_budget,
            gap_input, status, balance, input_status, expired_date,
            last_week_update, reservation_date, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `);
        const BATCH_SIZE = 100;
        let inserted = 0;
        for (let i = 0; i < rows.length; i += BATCH_SIZE) {
          const chunk = rows.slice(i, i + BATCH_SIZE);
          const batch = chunk.map((r) =>
            stmt.bind(
              String(r.amo ?? r.Amo ?? "").trim(),
              String(r.wh ?? r.Wh ?? "").trim(),
              String(r.program_name ?? r["Program Name"] ?? "").trim(),
              String(r.gimmick_name ?? r["Gimmick Name"] ?? "").trim(),
              toSalesNumber(r.reservation ?? r.Resevation ?? r.Reservation ?? 0),
              toSalesNumber(r.open_stock ?? r["Open Stock"] ?? 0),
              toSalesNumber(r.realization_total ?? r["Realization Total"] ?? 0),
              toSalesNumber(r.remaining_budget ?? r["Remaining Budget"] ?? 0),
              toSalesNumber(r.gap_input ?? r["Gap Input"] ?? 0),
              String(r.status ?? r.Status ?? "").trim(),
              String(r.balance ?? r.Balance ?? "").trim(),
              String(r.input_status ?? r["Input Status"] ?? "").trim(),
              String(r.expired_date ?? r["Expired Date"] ?? "").trim(),
              toSalesNumber(r.last_week_update ?? r["Last Week Update"] ?? 0),
              String(r.reservation_date ?? r["Reservation Date"] ?? "").trim()
            )
          );
          if (batch.length > 0) {
            await env.DB.batch(batch);
            inserted += batch.length;
          }
        }

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, inserted, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isStockResApi && request.method === "GET") {
      try {
        await ensureStockReservationTable(env);
        await ensureDepStockWeeklyTable(env);
        await ensureProgramDetailTable(env);

        const qtyIdx = await getProgramDetailQtyColIndex(env);

        const [srRes, wkRes, pdRes] = await Promise.all([
          env.DB.prepare("SELECT * FROM stock_reservation ORDER BY id ASC").all(),
          env.DB.prepare(`
            SELECT wh, program_name, gimmick_name, week, open_stock, date, id
            FROM dep_stock_weekly
          `).all(),
          env.DB.prepare(`
            SELECT wh, program, reward, raw_json
            FROM program_detail
            WHERE uniq_id != '__META_HEADERS__'
          `).all()
        ]);

        // 1. Peta Last Week Update (MAX week) & Open Stock dari Week terbaru di Dep. Stock Weekly
        const weeklyMap = new Map();
        for (const w of wkRes.results || []) {
          const key = `${normKey(w.wh)}||${normKey(w.program_name)}||${normKey(w.gimmick_name)}`;
          const wkNum = toSalesNumber(w.week);
          const openVal = toSalesNumber(w.open_stock);
          const cur = weeklyMap.get(key);

          const isNewer =
            !cur ||
            wkNum > cur.maxWeek ||
            (wkNum === cur.maxWeek && String(w.date || "") > cur.date) ||
            (wkNum === cur.maxWeek && String(w.date || "") === cur.date && Number(w.id || 0) > cur.id);

          if (isNewer) {
            weeklyMap.set(key, {
              maxWeek: wkNum,
              openStock: openVal,
              date: String(w.date || ""),
              id: Number(w.id || 0)
            });
          }
        }

        // 2. Peta Realization Total (SUMIFS Qty Gimmick / PK dari Program Detail View)
        const realMap = new Map();
        for (const p of pdRes.results || []) {
          const key = `${normKey(p.wh)}||${normKey(p.program)}||${normKey(p.reward)}`;
          let qty = 0;
          try {
            const arr = JSON.parse(p.raw_json || "[]");
            qty = toSalesNumber(arr[qtyIdx]);
          } catch (_) {
            qty = 0;
          }
          if (qty !== 0) {
            realMap.set(key, (realMap.get(key) || 0) + qty);
          }
        }

        // 3. Hitung 8 kolom virtual secara real-time untuk setiap baris Stock Reservation
        const rows = (srRes.results || []).map((s) => {
          const key = `${normKey(s.wh)}||${normKey(s.program_name)}||${normKey(s.gimmick_name)}`;
          const wkInfo = weeklyMap.get(key);

          const reservation = toSalesNumber(s.reservation);
          const openStock = wkInfo ? wkInfo.openStock : 0;
          const lastWeekUpdate = wkInfo ? wkInfo.maxWeek : 0;
          const realizationTotal = realMap.has(key) ? toSalesNumber(realMap.get(key)) : 0;
          const remainingBudget = reservation - realizationTotal;
          const gapInput = reservation - (openStock + realizationTotal);

          const status = remainingBudget > 0 ? "Available" : "Out Of Stock";
          const balance = gapInput === 0 ? "Match" : "Need Balance";
          const inputStatus =
            gapInput === 0 ? "Match" : gapInput > 0 ? "Less Input" : "Over Input";

          return {
            ...s,
            open_stock: openStock,
            realization_total: realizationTotal,
            remaining_budget: remainingBudget,
            gap_input: gapInput,
            status,
            balance,
            input_status: inputStatus,
            last_week_update: lastWeekUpdate
          };
        });

        return jsonWithCors({ ok: true, success: true, rows }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isStockResApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureStockReservationTable(env);
        const r = await request.json();
        const res = await env.DB.prepare(`
          INSERT INTO stock_reservation (
            amo, wh, program_name, gimmick_name,
            reservation, open_stock, realization_total, remaining_budget,
            gap_input, status, balance, input_status, expired_date,
            last_week_update, reservation_date, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `).bind(
          String(r.amo ?? "").trim(),
          String(r.wh ?? "").trim(),
          String(r.program_name ?? "").trim(),
          String(r.gimmick_name ?? "").trim(),
          toSalesNumber(r.reservation),
          toSalesNumber(r.open_stock),
          toSalesNumber(r.realization_total),
          toSalesNumber(r.remaining_budget),
          toSalesNumber(r.gap_input),
          String(r.status ?? "").trim(),
          String(r.balance ?? "").trim(),
          String(r.input_status ?? "").trim(),
          String(r.expired_date ?? "").trim(),
          toSalesNumber(r.last_week_update),
          String(r.reservation_date ?? "").trim()
        ).run();

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, id: res.meta?.last_row_id || null, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isStockResItemApi && request.method === "PUT") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureStockReservationTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(stock_reservation|stock-reservation)\//, "").trim());
        if (!idNum) {
          return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);
        }
        const r = await request.json();
        await env.DB.prepare(`
          UPDATE stock_reservation SET
            amo = ?, wh = ?, program_name = ?, gimmick_name = ?,
            reservation = ?, open_stock = ?, realization_total = ?, remaining_budget = ?,
            gap_input = ?, status = ?, balance = ?, input_status = ?, expired_date = ?,
            last_week_update = ?, reservation_date = ?, updated_at = datetime('now')
          WHERE id = ?
        `).bind(
          String(r.amo ?? "").trim(),
          String(r.wh ?? "").trim(),
          String(r.program_name ?? "").trim(),
          String(r.gimmick_name ?? "").trim(),
          toSalesNumber(r.reservation),
          toSalesNumber(r.open_stock),
          toSalesNumber(r.realization_total),
          toSalesNumber(r.remaining_budget),
          toSalesNumber(r.gap_input),
          String(r.status ?? "").trim(),
          String(r.balance ?? "").trim(),
          String(r.input_status ?? "").trim(),
          String(r.expired_date ?? "").trim(),
          toSalesNumber(r.last_week_update),
          String(r.reservation_date ?? "").trim(),
          idNum
        ).run();

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, id: idNum, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    // =========================================================================
    // DEP. STOCK WEEKLY API (9 KOLOM VIRTUAL REAL-TIME + CLOSING STOCK + DELETE)
    // =========================================================================
    const isSyncDswApi = cleanPath === "/api/sync/dep_stock_weekly" || cleanPath === "/api/sync/dep-stock-weekly";
    const isDswApi = cleanPath === "/api/dep_stock_weekly" || cleanPath === "/api/dep-stock-weekly";
    const isDswItemApi = cleanPath.startsWith("/api/dep_stock_weekly/") || cleanPath.startsWith("/api/dep-stock-weekly/");

    if (isSyncDswApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureDepStockWeeklyTable(env);
        const body = await request.json();
        const rows = Array.isArray(body.rows) ? body.rows : [];
        if (body.replace_all === true) {
          await env.DB.prepare("DELETE FROM dep_stock_weekly").run();
        }
        const stmt = env.DB.prepare(`
          INSERT INTO dep_stock_weekly (
            date, ym, week, amo, wh, program_name, gimmick_name,
            open_stock, weekly_request, stock_opname, weekly_realization,
            weekly_remaining, weekly_return, weekly_gap, closing_stock,
            status, balance, input_status, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `);
        const BATCH_SIZE = 100;
        let inserted = 0;
        for (let i = 0; i < rows.length; i += BATCH_SIZE) {
          const chunk = rows.slice(i, i + BATCH_SIZE);
          const batch = chunk.map((r) => {
            const dt = normSalesDate(r.date ?? r.DATE ?? r.Date ?? "");
            return stmt.bind(
              dt.iso,
              dt.ym,
              String(r.week ?? r.Week ?? "").trim(),
              String(r.amo ?? r.Amo ?? "").trim(),
              String(r.wh ?? r.Wh ?? "").trim(),
              String(r.program_name ?? r["Program Name"] ?? "").trim(),
              String(r.gimmick_name ?? r["Gimmick Name"] ?? "").trim(),
              toSalesNumber(r.open_stock ?? r["Open Stock"] ?? 0),
              toSalesNumber(r.weekly_request ?? r["Weekly Request"] ?? 0),
              toSalesNumber(r.stock_opname ?? r["Stock Opname"] ?? 0),
              toSalesNumber(r.weekly_realization ?? r["Weekly Realization"] ?? 0),
              toSalesNumber(r.weekly_remaining ?? r["Weekly Remaining"] ?? 0),
              toSalesNumber(r.weekly_return ?? r["Weekly Return"] ?? 0),
              toSalesNumber(r.weekly_gap ?? r["Weekly Gap"] ?? 0),
              toSalesNumber(r.closing_stock ?? r["Closing Stock"] ?? 0),
              String(r.status ?? r.Status ?? "").trim(),
              String(r.balance ?? r.Balance ?? "").trim(),
              String(r.input_status ?? r["Input Status"] ?? "").trim()
            );
          });
          if (batch.length > 0) {
            await env.DB.batch(batch);
            inserted += batch.length;
          }
        }

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, inserted, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDswApi && request.method === "GET") {
      try {
        await ensureDepStockWeeklyTable(env);
        await ensureDepStockDailyTable(env);
        await ensureProgramDetailTable(env);

        const qtyIdx = await getProgramDetailQtyColIndex(env);

        const [wRes, dRes, pRes] = await Promise.all([
          env.DB.prepare(
            "SELECT * FROM dep_stock_weekly ORDER BY CAST(COALESCE(NULLIF(TRIM(week), ''), '0') AS INTEGER) DESC, wh ASC, status ASC, date DESC, id DESC LIMIT 10000"
          ).all(),
          env.DB.prepare(
            "SELECT wh, week, program_name, gimmick_name, request, return_qty FROM dep_stock_daily"
          ).all(),
          env.DB.prepare(
            "SELECT tanggal, wh, program, reward, raw_json FROM program_detail WHERE uniq_id != '__META_HEADERS__'"
          ).all()
        ]);

        // 1. Peta SUMIFS Request & Return dari Dep. Stock Daily (Wh + Week + Program + Gimmick)
        const dailyReqMap = new Map();
        const dailyRetMap = new Map();
        for (const d of dRes.results || []) {
          const wk = String(Number(String(d.week || "").trim()) || "");
          const key = `${normKey(d.wh)}||${wk}||${normKey(d.program_name)}||${normKey(d.gimmick_name)}`;
          const reqVal = toSalesNumber(d.request);
          const retVal = toSalesNumber(d.return_qty);
          if (reqVal !== 0) dailyReqMap.set(key, (dailyReqMap.get(key) || 0) + reqVal);
          if (retVal !== 0) dailyRetMap.set(key, (dailyRetMap.get(key) || 0) + retVal);
        }

        // 2. Peta SUMIFS Qty Gimmick / PK dari Program Detail View (Wh + ISO Week dari Tanggal + Program + Gimmick)
        const pdRealMap = new Map();
        for (const p of pRes.results || []) {
          const wk = getIsoWeekFromDate(p.tanggal);
          if (!wk) continue;
          const key = `${normKey(p.wh)}||${wk}||${normKey(p.program)}||${normKey(p.reward)}`;
          let qty = 0;
          try {
            const arr = JSON.parse(p.raw_json || "[]");
            qty = toSalesNumber(arr[qtyIdx]);
          } catch (_) {
            qty = 0;
          }
          if (qty !== 0) pdRealMap.set(key, (pdRealMap.get(key) || 0) + qty);
        }

        // 3. Hitung 9 kolom virtual secara real-time
        const rows = (wRes.results || []).map((w) => {
          const wk = String(Number(String(w.week || "").trim()) || "");
          const key = `${normKey(w.wh)}||${wk}||${normKey(w.program_name)}||${normKey(w.gimmick_name)}`;

          const openStock = toSalesNumber(w.open_stock);
          const weeklyRequest = dailyReqMap.get(key) || 0;
          const weeklyReturn = dailyRetMap.get(key) || 0;
          const weeklyRealization = pdRealMap.get(key) || 0;

          const stockOpname = (openStock - weeklyRequest) + weeklyReturn;
          const weeklyRemaining = weeklyRequest - weeklyRealization;
          const weeklyGap = weeklyReturn === 0
            ? (weeklyRequest - (weeklyRealization + weeklyRemaining + weeklyReturn))
            : (weeklyReturn - weeklyRemaining);

          const status = (stockOpname + weeklyRemaining) > 0 ? "Available" : "Out Of Stock";
          const balance = weeklyGap === 0 ? "Match" : "Need Balance";
          const inputStatus = weeklyGap === 0
            ? "Match"
            : (weeklyGap < 0 ? "Less Input" : "Over Input");

          return {
            ...w,
            closing_stock: toSalesNumber(w.closing_stock),
            weekly_request: weeklyRequest,
            stock_opname: stockOpname,
            weekly_realization: weeklyRealization,
            weekly_remaining: weeklyRemaining,
            weekly_return: weeklyReturn,
            weekly_gap: weeklyGap,
            status,
            balance,
            input_status: inputStatus
          };
        });

        return jsonWithCors({ ok: true, success: true, rows }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDswApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureDepStockWeeklyTable(env);
        await ensureStockReservationTable(env);
        const r = await request.json();
        const dt = normSalesDate(r.date ?? "");
        const week = String(r.week ?? "").trim();
        const wh = String(r.wh ?? "").trim();
        const programName = String(r.program_name ?? "").trim();
        const gimmickName = String(r.gimmick_name ?? "").trim();

        if (!wh || !week || !programName || !gimmickName) {
          return jsonWithCors({ ok: false, success: false, message: "Wh, Week, Program Name, dan Gimmick Name wajib diisi." }, 400);
        }

        const dup = await env.DB.prepare(`
          SELECT id FROM dep_stock_weekly
          WHERE UPPER(TRIM(wh)) = ? AND TRIM(week) = ?
            AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ?
          LIMIT 1
        `).bind(normKey(wh), week, normKey(programName), normKey(gimmickName)).first();
        if (dup) {
          return jsonWithCors({
            ok: false,
            success: false,
            message: `Data duplikat: ${wh} | Week ${week} | ${programName} | ${gimmickName} sudah ada (ID #${dup.id}). Silakan double-click untuk Edit.`
          }, 409);
        }

        const openStock = toSalesNumber(r.open_stock);
        const closingStock = toSalesNumber(r.closing_stock);

        const res = await env.DB.prepare(`
          INSERT INTO dep_stock_weekly (
            date, ym, week, amo, wh, program_name, gimmick_name,
            open_stock, weekly_request, stock_opname, weekly_realization,
            weekly_remaining, weekly_return, weekly_gap, closing_stock,
            status, balance, input_status, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, ?, '', '', '', datetime('now'))
        `).bind(
          dt.iso, dt.ym, week, String(r.amo ?? "").trim(), wh, programName, gimmickName,
          openStock, closingStock
        ).run();

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, id: res.meta?.last_row_id || null, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDswItemApi && request.method === "PUT") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureDepStockWeeklyTable(env);
        await ensureStockReservationTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(dep_stock_weekly|dep-stock-weekly)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);

        const r = await request.json();
        const dt = normSalesDate(r.date ?? "");
        const week = String(r.week ?? "").trim();
        const wh = String(r.wh ?? "").trim();
        const programName = String(r.program_name ?? "").trim();
        const gimmickName = String(r.gimmick_name ?? "").trim();

        const dup = await env.DB.prepare(`
          SELECT id FROM dep_stock_weekly
          WHERE UPPER(TRIM(wh)) = ? AND TRIM(week) = ?
            AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ?
            AND id != ?
          LIMIT 1
        `).bind(normKey(wh), week, normKey(programName), normKey(gimmickName), idNum).first();
        if (dup) {
          return jsonWithCors({
            ok: false,
            success: false,
            message: `Konflik unik: ${wh} | Week ${week} | ${programName} | ${gimmickName} sudah dipakai baris #${dup.id}.`
          }, 409);
        }

        const openStock = toSalesNumber(r.open_stock);
        const closingStock = toSalesNumber(r.closing_stock);

        await env.DB.prepare(`
          UPDATE dep_stock_weekly SET
            date = ?, ym = ?, week = ?, amo = ?, wh = ?, program_name = ?, gimmick_name = ?,
            open_stock = ?, closing_stock = ?, updated_at = datetime('now')
          WHERE id = ?
        `).bind(
          dt.iso, dt.ym, week, String(r.amo ?? "").trim(), wh, programName, gimmickName,
          openStock, closingStock, idNum
        ).run();

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, id: idNum, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDswItemApi && request.method === "DELETE") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureDepStockWeeklyTable(env);
        await ensureStockReservationTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(dep_stock_weekly|dep-stock-weekly)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);

        const existing = await env.DB.prepare("SELECT id FROM dep_stock_weekly WHERE id = ?").bind(idNum).first();
        if (!existing) {
          return jsonWithCors({ ok: false, success: false, message: "Data tidak ditemukan." }, 404);
        }

        await env.DB.prepare("DELETE FROM dep_stock_weekly WHERE id = ?").bind(idNum).run();

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, deletedId: idNum, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    // =========================================================================
    // DEP. STOCK DAILY API (UNIQUE REGION + WEEK + PROGRAM + GIMMICK + AUTO SYNC + DELETE)
    // =========================================================================
    const isSyncDsdApi = cleanPath === "/api/sync/dep_stock_daily" || cleanPath === "/api/sync/dep-stock-daily";
    const isDsdApi = cleanPath === "/api/dep_stock_daily" || cleanPath === "/api/dep-stock-daily";
    const isDsdItemApi = cleanPath.startsWith("/api/dep_stock_daily/") || cleanPath.startsWith("/api/dep-stock-daily/");

    if (isSyncDsdApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureDepStockDailyTable(env);
        const body = await request.json();
        const rows = Array.isArray(body.rows) ? body.rows : [];
        if (body.replace_all === true) {
          await env.DB.prepare("DELETE FROM dep_stock_daily").run();
        }
        const stmt = env.DB.prepare(`
          INSERT INTO dep_stock_daily (
            date, ym, week, amo, wh, region, sr_name,
            program_name, gimmick_name,
            request, realization, remaining, return_qty, gap,
            status, leader_name, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `);
        const BATCH_SIZE = 100;
        let inserted = 0;
        for (let i = 0; i < rows.length; i += BATCH_SIZE) {
          const chunk = rows.slice(i, i + BATCH_SIZE);
          const batch = chunk.map((r) => {
            const dt = normSalesDate(r.date ?? r.Date ?? r.DATE ?? "");
            return stmt.bind(
              dt.iso,
              dt.ym,
              String(r.week ?? r.Week ?? "").trim(),
              String(r.amo ?? r.Amo ?? "").trim(),
              String(r.wh ?? r.Wh ?? "").trim(),
              String(r.region ?? r.Region ?? "").trim(),
              String(r.sr_name ?? r["Sr Name"] ?? "").trim(),
              String(r.program_name ?? r["Program Name"] ?? "").trim(),
              String(r.gimmick_name ?? r["Gimmick Name"] ?? "").trim(),
              toSalesNumber(r.request ?? r.Request ?? 0),
              toSalesNumber(r.realization ?? r.Realization ?? 0),
              toSalesNumber(r.remaining ?? r.Remaining ?? 0),
              toSalesNumber(r.return_qty ?? r.Return ?? 0),
              toSalesNumber(r.gap ?? r.Gap ?? 0),
              String(r.status ?? r.Status ?? "").trim(),
              String(r.leader_name ?? r["Leader Name"] ?? "").trim()
            );
          });
          if (batch.length > 0) {
            await env.DB.batch(batch);
            inserted += batch.length;
          }
        }

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, inserted, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDsdApi && request.method === "GET") {
      try {
        await ensureDepStockDailyTable(env);
        const { results } = await env.DB.prepare(
          "SELECT * FROM dep_stock_daily ORDER BY date DESC, CAST(COALESCE(NULLIF(TRIM(week), ''), '0') AS INTEGER) ASC, id DESC LIMIT 10000"
        ).all();
        return jsonWithCors({ ok: true, success: true, rows: results || [] }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDsdApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureDepStockDailyTable(env);
        await ensureDepStockWeeklyTable(env);
        await ensureStockReservationTable(env);
        const r = await request.json();
        const dt = normSalesDate(r.date ?? "");
        const week = String(r.week ?? "").trim();
        const wh = String(r.wh ?? "").trim();
        const region = String(r.region ?? "").trim().toUpperCase();
        const programName = String(r.program_name ?? "").trim();
        const gimmickName = String(r.gimmick_name ?? "").trim();

        if (!region || !week || !programName || !gimmickName) {
          return jsonWithCors({ ok: false, success: false, message: "Region, Week, Program Name, dan Gimmick Name wajib diisi." }, 400);
        }

        const dup = await env.DB.prepare(`
          SELECT id FROM dep_stock_daily
          WHERE UPPER(TRIM(region)) = ? AND TRIM(week) = ?
            AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ?
          LIMIT 1
        `).bind(region, week, normKey(programName), normKey(gimmickName)).first();
        if (dup) {
          return jsonWithCors({
            ok: false,
            success: false,
            message: `Data duplikat: Region ${region} | Week ${week} | ${programName} | ${gimmickName} sudah ada (ID #${dup.id}). Silakan double-click untuk Edit.`
          }, 409);
        }

        const reqQty = toSalesNumber(r.request);
        const realQty = toSalesNumber(r.realization);
        const retQty = toSalesNumber(r.return_qty);
        const remQty = reqQty - realQty - retQty;
        const gapQty = reqQty - (realQty + remQty + retQty);
        const status = gapQty === 0 ? "Balance" : "Unbalance";

        const res = await env.DB.prepare(`
          INSERT INTO dep_stock_daily (
            date, ym, week, amo, wh, region, sr_name,
            program_name, gimmick_name,
            request, realization, remaining, return_qty, gap,
            status, leader_name, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `).bind(
          dt.iso, dt.ym, week, String(r.amo ?? "").trim(), wh, region,
          String(r.sr_name ?? "").trim(), programName, gimmickName,
          reqQty, realQty, remQty, retQty, gapQty,
          status, String(r.leader_name ?? "").trim()
        ).run();

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, id: res.meta?.last_row_id || null, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDsdItemApi && request.method === "PUT") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureDepStockDailyTable(env);
        await ensureDepStockWeeklyTable(env);
        await ensureStockReservationTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(dep_stock_daily|dep-stock-daily)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);

        const r = await request.json();
        const dt = normSalesDate(r.date ?? "");
        const week = String(r.week ?? "").trim();
        const wh = String(r.wh ?? "").trim();
        const region = String(r.region ?? "").trim().toUpperCase();
        const programName = String(r.program_name ?? "").trim();
        const gimmickName = String(r.gimmick_name ?? "").trim();

        const dup = await env.DB.prepare(`
          SELECT id FROM dep_stock_daily
          WHERE UPPER(TRIM(region)) = ? AND TRIM(week) = ?
            AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ?
            AND id != ?
          LIMIT 1
        `).bind(region, week, normKey(programName), normKey(gimmickName), idNum).first();
        if (dup) {
          return jsonWithCors({
            ok: false,
            success: false,
            message: `Konflik unik: Region ${region} | Week ${week} | ${programName} | ${gimmickName} sudah dipakai baris #${dup.id}.`
          }, 409);
        }

        const reqQty = toSalesNumber(r.request);
        const realQty = toSalesNumber(r.realization);
        const retQty = toSalesNumber(r.return_qty);
        const remQty = reqQty - realQty - retQty;
        const gapQty = reqQty - (realQty + remQty + retQty);
        const status = gapQty === 0 ? "Balance" : "Unbalance";

        await env.DB.prepare(`
          UPDATE dep_stock_daily SET
            date = ?, ym = ?, week = ?, amo = ?, wh = ?, region = ?, sr_name = ?,
            program_name = ?, gimmick_name = ?,
            request = ?, realization = ?, remaining = ?, return_qty = ?, gap = ?,
            status = ?, leader_name = ?, updated_at = datetime('now')
          WHERE id = ?
        `).bind(
          dt.iso, dt.ym, week, String(r.amo ?? "").trim(), wh, region,
          String(r.sr_name ?? "").trim(), programName, gimmickName,
          reqQty, realQty, remQty, retQty, gapQty,
          status, String(r.leader_name ?? "").trim(), idNum
        ).run();

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, id: idNum, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDsdItemApi && request.method === "DELETE") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        await ensureDepStockDailyTable(env);
        await ensureDepStockWeeklyTable(env);
        await ensureStockReservationTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(dep_stock_daily|dep-stock-daily)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);

        const existing = await env.DB.prepare("SELECT id FROM dep_stock_daily WHERE id = ?").bind(idNum).first();
        if (!existing) {
          return jsonWithCors({ ok: false, success: false, message: "Data tidak ditemukan." }, 404);
        }

        await env.DB.prepare("DELETE FROM dep_stock_daily WHERE id = ?").bind(idNum).run();

        let realizationSync = null;
        try {
          realizationSync = await syncRealizationFromProgramDetail(env);
        } catch (_) {}

        return jsonWithCors({ ok: true, success: true, deletedId: idNum, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    // =========================================================================
    // MANUAL SYNC REALIZATION DARI PROGRAM DETAIL VIEW -> DAILY/WEEKLY/RESERVATION
    // =========================================================================
    if (cleanPath === "/api/stock/sync-realization" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        const summary = await syncRealizationFromProgramDetail(env);
        return jsonWithCors({ ok: true, success: true, ...summary }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    // =========================================================================
    // ORG STRUCTURE & AUTH API
    // =========================================================================
    if (url.pathname === "/api/sync/org-structure" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
        }
        const { rows } = await request.json();
        if (!Array.isArray(rows) || rows.length === 0) {
          return jsonWithCors({ success: true, synced: 0 });
        }
        const stmt = env.DB.prepare(`
          INSERT INTO org_users
          (nik, amo, wh, chanel, nik_leader, leader, region, name, position, in_out, unit, whatsapp, login_date, device_registration, login_location, profile_url, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(nik) DO UPDATE SET
            amo = excluded.amo,
            wh = excluded.wh,
            chanel = excluded.chanel,
            nik_leader = excluded.nik_leader,
            leader = excluded.leader,
            region = excluded.region,
            name = excluded.name,
            position = excluded.position,
            in_out = excluded.in_out,
            unit = excluded.unit,
            whatsapp = excluded.whatsapp,
            login_date = COALESCE(NULLIF(excluded.login_date, ''), org_users.login_date),
            device_registration = COALESCE(NULLIF(excluded.device_registration, ''), org_users.device_registration),
            login_location = COALESCE(NULLIF(excluded.login_location, ''), org_users.login_location),
            profile_url = COALESCE(NULLIF(excluded.profile_url, ''), org_users.profile_url),
            updated_at = excluded.updated_at
        `);
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const batch = rows.map((r) =>
          stmt.bind(
            String(r.nik || ""),
            String(r.amo || ""),
            String(r.wh || ""),
            String(r.chanel || ""),
            String(r.nik_leader || ""),
            String(r.leader || ""),
            String(r.region || ""),
            String(r.name_sr || r.name || ""),
            String(r.position || ""),
            String(r.in_out || ""),
            String(r.unit || ""),
            String(r.sr_whatsapp || r.whatsapp || ""),
            String(r.login_date || ""),
            String(r.device_registration || ""),
            String(r.login_location || ""),
            String(r.profile_url || ""),
            now
          )
        );
        await env.DB.batch(batch);
        return jsonWithCors({ success: true, synced: rows.length });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    if (url.pathname === "/api/org-structure") {
      try {
        const { users, source } = await getAllOrgUsers(request, env);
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
        } catch (_) {
        }
        return jsonWithCors({
          success: true,
          source,
          users,
          permissions
        }, 200);
      } catch (err) {
        return jsonWithCors({
          success: false,
          source: "D1",
          users: [],
          error: err.message
        }, 500);
      }
    }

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
          const permissions = body && typeof body.permissions === "object" && body.permissions !== null ? body.permissions : {};
          await env.DB.prepare(`
            INSERT OR REPLACE INTO org_settings (key, value, updated_at)
            VALUES ('permissions_map', ?, ?)
          `).bind(JSON.stringify(permissions), (/* @__PURE__ */ new Date()).toISOString()).run();
          return jsonWithCors({
            success: true,
            message: "Hak akses tersimpan ke Cloudflare D1!"
          }, 200);
        }
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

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
        const matched = allUsers.find((u) => {
          const uNik = String(u.nik || "").trim().toUpperCase();
          const uReg = String(u.region || "").trim().toUpperCase();
          const nikMatch = uNik && (uNik === cleanPass || (cleanNoZero !== "" && uNik.replace(/^0+/, "") === cleanNoZero));
          return nikMatch && (!cleanUser || uReg === cleanUser);
        });
        if (!matched) {
          return jsonWithCors({ success: false, message: "Your credential is not valid." });
        }
        const nowWita = new Date(Date.now() + 8 * 36e5);
        const dd = String(nowWita.getUTCDate()).padStart(2, "0");
        const mm = String(nowWita.getUTCMonth() + 1).padStart(2, "0");
        const yyyy = nowWita.getUTCFullYear();
        const todayStr = `${dd}/${mm}/${yyyy}`;
        const hasGps = lat !== null && lng !== null && lat !== "" && lng !== "" && !isNaN(Number(lat));
        const locStr = hasGps ? `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}` : matched.login_location || "GPS Belum Terkunci";
        const devStr = String(deviceId || matched.device_registration || "WEB-APP").substring(0, 7);
        try {
          await env.DB.prepare(`
            UPDATE org_users
            SET login_date = ?, device_registration = ?, login_location = ?, updated_at = CURRENT_TIMESTAMP
            WHERE nik = ?
          `).bind(todayStr, devStr, locStr, matched.nik).run();
        } catch (_) {
        }
        matched.login_date = todayStr;
        matched.device_registration = devStr;
        matched.login_location = locStr;
        const faceDescriptor = matched.face_descriptor ? String(matched.face_descriptor) : "";
        const pos = String(matched.position || "").trim().toUpperCase();
        const allSr = allUsers.filter((u) => {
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
          visibleSr = allSr.filter((sr) => String(sr.wh || "").toUpperCase() === String(matched.wh || "").toUpperCase());
        } else if (pos === "SPV-WS" || pos === "SPV-RT") {
          isSupervisorOrAbove = true;
          visibleSr = allSr.filter(
            (sr) =>
              (matched.nik && String(sr.nik_leader || "").toUpperCase() === String(matched.nik || "").toUpperCase()) ||
              (matched.name_sr && String(sr.leader || "").toUpperCase() === String(matched.name_sr || "").toUpperCase()) ||
              (matched.region && String(sr.leader || "").toUpperCase() === String(matched.region || "").toUpperCase())
          );
        } else {
          isSupervisorOrAbove = false;
          visibleSr = allSr.filter((sr) => String(sr.region || "").toUpperCase() === String(matched.region || "").toUpperCase());
        }
        const allowedRegions = Array.from(new Set(visibleSr.map((s) => String(s.region || "").toUpperCase()).filter(Boolean)));
        if (allowedRegions.length === 0 && matched.region) {
          allowedRegions.push(String(matched.region).toUpperCase());
        }
        const srPoints = isSupervisorOrAbove
          ? visibleSr.map((sr) => {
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
            })
          : [];
        const orgUsers = allUsers.map((u) => ({
          amo: u.amo,
          nik: u.nik,
          name: u.name_sr || u.region,
          position: u.position,
          region: u.region,
          wh: u.wh,
          nikLeader: u.nik_leader,
          leader: u.leader,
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

    if (url.pathname === "/api/update-location" && request.method === "POST") {
      try {
        const { region, lat, lng, deviceId } = await request.json();
        const cleanReg = String(region || "").trim().toUpperCase();
        if (!cleanReg || lat === null || lng === null || isNaN(Number(lat))) {
          return jsonWithCors({ success: false });
        }
        const nowWita = new Date(Date.now() + 8 * 36e5);
        const todayStr = `${String(nowWita.getUTCDate()).padStart(2, "0")}/${String(nowWita.getUTCMonth() + 1).padStart(2, "0")}/${nowWita.getUTCFullYear()}`;
        const locStr = `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
        const devStr = String(deviceId || "WEB-APP").substring(0, 7);
        if (env && env.DB) {
          try {
            await env.DB.prepare(`
              UPDATE org_users
              SET login_date = ?, device_registration = ?, login_location = ?, updated_at = CURRENT_TIMESTAMP
              WHERE UPPER(region) = ?
            `).bind(todayStr, devStr, locStr, cleanReg).run();
          } catch (_) {
          }
        }
        return jsonWithCors({ success: true, loginLocation: locStr, loginDate: todayStr });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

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
          UPDATE org_users
          SET nik = ?, amo = ?, wh = ?, chanel = ?, nik_leader = ?, leader = ?,
              region = ?, name = ?, position = ?, in_out = ?, unit = ?, whatsapp = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE nik = ?
        `).bind(
          newNik,
          String(body.amo || "").trim(),
          String(body.wh || "").trim(),
          String(body.chanel || "").trim(),
          String(body.nik_leader || "").trim(),
          String(body.leader || "").trim(),
          String(body.region || "").trim(),
          String(body.name_sr || body.name || "").trim(),
          String(body.position || "").trim(),
          String(body.in_out || "").trim(),
          String(body.unit || "").trim(),
          String(body.sr_whatsapp || body.whatsapp || "").trim(),
          originalNik
        ).run();
        return jsonWithCors({ success: true, message: "Berhasil diperbarui di Cloudflare D1!" });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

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
        const existing = await env.DB.prepare("SELECT nik FROM org_users WHERE nik = ?").bind(nik).first();
        if (existing) {
          return jsonWithCors({ success: false, message: `NIK ${nik} sudah terdaftar di database!` }, 409);
        }
        const posUpper = String(body.position || "").trim().toUpperCase();
        const isSup = ["HOD", "SPV-WS", "SPV-RT", "AREA MANAGER", "CHIEF ADMIN", "FMS"].includes(posUpper) ? 1 : 0;
        await env.DB.prepare(`
          INSERT INTO org_users
          (nik, amo, wh, chanel, nik_leader, leader, region, name, position, in_out, unit, whatsapp, login_date, device_registration, login_location, profile_url, face_descriptor, allowed_regions, is_supervisor_or_above)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', '', NULL, NULL, ?, ?)
        `).bind(
          nik,
          String(body.amo || "").trim(),
          String(body.wh || "").trim(),
          String(body.chanel || "").trim(),
          String(body.nik_leader || "").trim(),
          String(body.leader || "").trim(),
          String(body.region || "").trim(),
          String(body.name_sr || body.name || "").trim(),
          String(body.position || "").trim(),
          String(body.in_out || "").trim(),
          String(body.unit || "").trim(),
          String(body.sr_whatsapp || body.whatsapp || "").trim(),
          String(body.region || "").trim(),
          isSup
        ).run();
        return jsonWithCors({ success: true, message: "User baru berhasil ditambahkan ke Cloudflare D1!" });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // =========================================================================
    // SMALLVILLE AI CHAT API
    // =========================================================================
    if (url.pathname === "/api/smallville-chat" && request.method === "POST") {
      try {
        const body = await request.json();
        const prompt = String(body?.prompt || "").trim();
        if (!prompt) {
          return jsonWithCors({ error: "Prompt kosong" }, 400);
        }
        const errors = [];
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
              const cfReply = typeof rawCf === "object" && rawCf !== null ? JSON.stringify(rawCf) : String(rawCf).trim();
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

    // =========================================================================
    // STUDIO CONFIG API
    // =========================================================================
    if (url.pathname === "/api/studio-config" && request.method === "GET") {
      try {
        const row = await env.DB.prepare(
          "SELECT config_json, updated_by, updated_at FROM studio_config WHERE config_key = ?"
        ).bind("qmaps_studio_state_v4").first();
        return jsonWithCors({
          ok: true,
          config: row ? JSON.parse(row.config_json) : null,
          updatedBy: row?.updated_by || null,
          updatedAt: row?.updated_at || null
        }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, error: err.message }, 500);
      }
    }

    if (url.pathname === "/api/studio-config" && request.method === "POST") {
      try {
        const body = await request.json();
        const nik = String(body.nik || "").trim();
        if (nik !== "20210005") {
          return jsonWithCors({ ok: false, error: "Akses ditolak: hanya NIK 20210005." }, 403);
        }
        const jsonStr = JSON.stringify(body.config || {});
        await env.DB.prepare(`
          INSERT INTO studio_config (config_key, config_json, updated_by, updated_at)
          VALUES (?, ?, ?, datetime('now'))
          ON CONFLICT(config_key) DO UPDATE SET
            config_json = excluded.config_json,
            updated_by = excluded.updated_by,
            updated_at = datetime('now')
        `).bind("qmaps_studio_state_v4", jsonStr, nik).run();
        return jsonWithCors({ ok: true, savedAt: (/* @__PURE__ */ new Date()).toISOString() }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, error: err.message }, 500);
      }
    }

    if (env && env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  }
};

export {
  worker_default as default
};
//# sourceMappingURL=worker.js.map
