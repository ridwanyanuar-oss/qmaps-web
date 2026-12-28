// =========================================================================
// Q-MAPS CLOUDFLARE WORKER (OPTIMIZED + R2 ARCHIVE + L3M FROM R2)
// File: worker.js
// =========================================================================

const SALES_DETAIL_HEADERS = [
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

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Token"
};

const __tablesReady = new Set();

function jsonWithCors(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
      ...extraHeaders
    }
  });
}

function getCacheHeader(url, maxAgeSec = 60) {
  const bypass = url.searchParams.has("_t") || url.searchParams.get("refresh") === "1";
  return { "Cache-Control": bypass ? "no-store" : `public, max-age=${maxAgeSec}` };
}

function isAuthorizedAdmin(request, env) {
  const auth = (request.headers.get("Authorization") || "").trim();
  const expected = env && env.ADMIN_API_TOKEN ? String(env.ADMIN_API_TOKEN).trim() : "QMAPS_SYNC_2027";
  return auth === `Bearer ${expected}`;
}

function extractDriveFileId(rawUrl) {
  const s = String(rawUrl || "").trim();
  const mFile = s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (mFile) return mFile[1];
  const mId = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (mId) return mId[1];
  return "";
}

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

function getCurrentYmWita() {
  const nowWita = new Date(Date.now() + 8 * 3600 * 1000);
  return `${nowWita.getUTCFullYear()}-${String(nowWita.getUTCMonth() + 1).padStart(2, "0")}`;
}

// Default keepMonths = 1 -> D1 hanya menyimpan bulan berjalan yang belum closing
function getCutoffYmWita(keepMonths = 1) {
  const nowWita = new Date(Date.now() + 8 * 3600 * 1000);
  const dt = new Date(Date.UTC(nowWita.getUTCFullYear(), nowWita.getUTCMonth() - Math.max(keepMonths - 1, 0), 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

// =========================================================================
// ENSURE TABLES (IN-MEMORY CACHE __tablesReady)
// =========================================================================
async function ensureCustDetailTable(env) {
  if (!env || !env.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
  if (__tablesReady.has("cust_detail")) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS cust_detail (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amo TEXT DEFAULT '',
      ws_name TEXT DEFAULT '',
      region TEXT DEFAULT '',
      city TEXT DEFAULT '',
      md_region TEXT DEFAULT '',
      md_area TEXT DEFAULT '',
      customer TEXT DEFAULT '',
      company TEXT DEFAULT '',
      repre TEXT DEFAULT '',
      mdm_bp_no TEXT DEFAULT '',
      address TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      ch TEXT DEFAULT '',
      cycle TEXT DEFAULT '',
      kpp_status TEXT DEFAULT '',
      package TEXT DEFAULT '',
      prov TEXT DEFAULT '',
      kab TEXT DEFAULT '',
      kec TEXT DEFAULT '',
      kel TEXT DEFAULT '',
      latlong TEXT DEFAULT '',
      leader_name TEXT DEFAULT '',
      sr_nik TEXT DEFAULT '',
      sr_name TEXT DEFAULT '',
      rtw TEXT DEFAULT '',
      profile TEXT DEFAULT '',
      virtual_otp TEXT DEFAULT '',
      salesman_otp TEXT DEFAULT '',
      otp_status TEXT DEFAULT '',
      ktp TEXT DEFAULT '',
      nik_ktp TEXT DEFAULT '',
      trigger_wa TEXT DEFAULT '',
      otp_kirim TEXT DEFAULT '',
      otp_balasan TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_cust_detail_amo_wh ON cust_detail(amo, ws_name)`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_cust_detail_region ON cust_detail(region)`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_cust_detail_customer ON cust_detail(customer)`).run();
  __tablesReady.add("cust_detail");
}

async function ensureOplanTargetsTable(env) {
  if (!env || !env.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
  if (__tablesReady.has("oplan_targets")) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS oplan_targets (
      target_key TEXT PRIMARY KEY,
      target_val INTEGER DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `).run();
  __tablesReady.add("oplan_targets");
}

async function ensureRerouteProjectsTable(env) {
  if (!env || !env.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
  if (__tablesReady.has("reroute_projects")) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS reroute_projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_name TEXT NOT NULL UNIQUE,
      filters_json TEXT DEFAULT '{}',
      notes TEXT DEFAULT '',
      row_count INTEGER DEFAULT 0,
      rows_json TEXT DEFAULT '[]',
      created_by TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `).run();
  __tablesReady.add("reroute_projects");
}

async function ensureProductsTable(env) {
  if (!env || !env.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
  if (__tablesReady.has("product_detail")) return;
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
  __tablesReady.add("product_detail");
}

async function ensureSalesDetailTable(env) {
  if (!env || !env.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
  if (__tablesReady.has("sales_detail")) return;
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
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_sales_detail_cust ON sales_detail(customer_code)`).run();
  __tablesReady.add("sales_detail");
}

async function ensureSalesL3mSummaryTable(env) {
  if (!env || !env.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
  if (__tablesReady.has("sales_l3m_summary")) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS sales_l3m_summary (
      customer_code TEXT PRIMARY KEY,
      total_dates_l3m INTEGER DEFAULT 0,
      total_vol_l3m REAL DEFAULT 0,
      l3m_months_json TEXT DEFAULT '[]',
      window_label TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `).run();
  __tablesReady.add("sales_l3m_summary");
}

// =========================================================================
// L3M SUMMARY — AMBIL 3 BULAN CLOSING DARI R2 (FALLBACK D1 JIKA BELUM ARSIP)
// =========================================================================
async function rebuildSalesL3mSummary(env) {
  await ensureProductsTable(env);
  await ensureSalesDetailTable(env);
  await ensureSalesL3mSummaryTable(env);

  const currentYm = getCurrentYmWita();
  const closedMonthsSet = new Set();

  // 1. Ambil daftar bulan closing (< currentYm) dari Cloudflare R2
  if (env && env.ARCHIVE_BUCKET) {
    try {
      const list = await env.ARCHIVE_BUCKET.list({ prefix: "archives/sales_detail/" });
      for (const obj of list.objects || []) {
        const ym = String(obj.key || "")
          .replace(/^archives\/sales_detail\//, "")
          .replace(/\.json$/, "")
          .trim();
        if (/^\d{4}-\d{2}$/.test(ym) && ym < currentYm) {
          closedMonthsSet.add(ym);
        }
      }
    } catch (_) {}
  }

  // 2. Tambahkan bulan closing yang mungkin masih ada di D1 (fallback migrasi)
  const { results: d1ClosedRows } = await env.DB.prepare(`
    SELECT DISTINCT sales_ym
    FROM sales_detail
    WHERE sales_ym >= '2000-01' AND sales_ym < ?
  `).bind(currentYm).all();
  for (const r of d1ClosedRows || []) {
    const ym = String(r.sales_ym || "").trim();
    if (/^\d{4}-\d{2}$/.test(ym) && ym < currentYm) {
      closedMonthsSet.add(ym);
    }
  }

  const closedSorted = Array.from(closedMonthsSet).sort();
  const maxYm = closedSorted.length ? closedSorted[closedSorted.length - 1] : "";
  const l3mMonths = [];
  if (/^\d{4}-\d{2}$/.test(maxYm)) {
    const [yy, mm] = maxYm.split("-").map(Number);
    for (let i = 2; i >= 0; i--) {
      const dt = new Date(Date.UTC(yy, mm - 1 - i, 1));
      l3mMonths.push(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`);
    }
  }

  const windowLabel = l3mMonths.length ? `${l3mMonths[0]} s/d ${l3mMonths[l3mMonths.length - 1]}` : "";
  const monthsJson = JSON.stringify(l3mMonths);

  const { results: prodRows } = await env.DB.prepare(
    "SELECT prod_code, stick FROM product_detail"
  ).all();
  const stickMap = new Map();
  for (const p of prodRows || []) {
    const k = String(p.prod_code || "").trim().toUpperCase();
    if (k) stickMap.set(k, Number(String(p.stick || "0").trim()) || 0);
  }

  const custMap = new Map();
  const sourceByMonth = {};

  for (const ym of l3mMonths) {
    let loadedFromR2 = false;

    // Prioritas 1: Baca dari Cloudflare R2
    if (env && env.ARCHIVE_BUCKET) {
      try {
        const obj = await env.ARCHIVE_BUCKET.get(`archives/sales_detail/${ym}.json`);
        if (obj) {
          const payload = await obj.json();
          const rows = Array.isArray(payload) ? payload : (Array.isArray(payload?.rows) ? payload.rows : []);
          for (const r of rows) {
            const cust = String(r.customer_code ?? r["Customer Code"] ?? "").trim();
            if (!cust) continue;
            let entry = custMap.get(cust);
            if (!entry) {
              entry = { vol: 0, dates: new Set() };
              custMap.set(cust, entry);
            }
            const sDate = String(r.sales_date ?? r["Sales Date"] ?? "").trim();
            if (sDate) entry.dates.add(sDate);
            const prod = String(r.prod_code ?? r["Prod. Code"] ?? "").trim().toUpperCase();
            const qty = toSalesNumber(r.sales_qty ?? r["Sales Qty."] ?? 0);
            const stick = stickMap.get(prod) || 0;
            entry.vol += (qty * stick) / 10000.0;
          }
          sourceByMonth[ym] = "R2";
          loadedFromR2 = true;
        }
      } catch (_) {}
    }

    // Prioritas 2: Fallback ke D1 jika belum ada di R2
    if (!loadedFromR2) {
      const { results } = await env.DB.prepare(`
        SELECT
          TRIM(customer_code) AS cust,
          UPPER(TRIM(prod_code)) AS prod,
          sales_date,
          SUM(COALESCE(sales_qty, 0)) AS qty
        FROM sales_detail
        WHERE sales_ym = ? AND customer_code != ''
        GROUP BY customer_code, prod_code, sales_date
      `).bind(ym).all();

      for (const r of results || []) {
        const cust = String(r.cust || "").trim();
        if (!cust) continue;
        let entry = custMap.get(cust);
        if (!entry) {
          entry = { vol: 0, dates: new Set() };
          custMap.set(cust, entry);
        }
        if (r.sales_date) entry.dates.add(r.sales_date);
        const stick = stickMap.get(String(r.prod || "").trim().toUpperCase()) || 0;
        entry.vol += ((Number(r.qty) || 0) * stick) / 10000.0;
      }
      sourceByMonth[ym] = "D1";
    }
  }

  await env.DB.prepare("DELETE FROM sales_l3m_summary").run();

  const insertStmt = env.DB.prepare(`
    INSERT INTO sales_l3m_summary (customer_code, total_dates_l3m, total_vol_l3m, l3m_months_json, window_label, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
  `);

  const entries = Array.from(custMap.entries());
  for (let i = 0; i < entries.length; i += 100) {
    const batch = entries.slice(i, i + 100).map(([cust, v]) =>
      insertStmt.bind(cust, v.dates.size, v.vol, monthsJson, windowLabel)
    );
    if (batch.length > 0) await env.DB.batch(batch);
  }

  return { currentYm, l3mMonths, windowLabel, sourceByMonth, cachedRows: entries.length };
}

// Arsipkan 1 bulan ke Cloudflare R2 menggunakan cursor (id > lastId) agar cepat & anti-timeout
async function archiveSalesMonthToR2(env, ym, deleteAfter = false) {
  if (!env || !env.ARCHIVE_BUCKET) {
    return { ok: false, skipped: "Binding R2 (env.ARCHIVE_BUCKET) belum terhubung." };
  }
  if (!/^\d{4}-\d{2}$/.test(String(ym || "").trim())) {
    return { ok: false, message: "Parameter ym wajib format YYYY-MM." };
  }

  const targetYm = String(ym).trim();
  const cnt = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM sales_detail WHERE sales_ym = ?"
  ).bind(targetYm).first();
  const totalRows = Number(cnt?.total || 0);
  if (totalRows === 0) {
    return { ok: true, ym: targetYm, archived: false, totalRows: 0, message: "Tidak ada data di D1 untuk bulan ini." };
  }

  const CHUNK = 5000;
  const allRows = [];
  let lastId = 0;
  while (true) {
    const { results } = await env.DB.prepare(
      "SELECT * FROM sales_detail WHERE sales_ym = ? AND id > ? ORDER BY id ASC LIMIT ?"
    ).bind(targetYm, lastId, CHUNK).all();
    if (!results || results.length === 0) break;
    allRows.push(...results);
    lastId = Number(results[results.length - 1].id || 0);
    if (results.length < CHUNK) break;
  }

  if (allRows.length !== totalRows) {
    return {
      ok: false,
      ym: targetYm,
      message: `Jumlah baris tidak cocok (${allRows.length} vs ${totalRows}). Penghapusan dibatalkan.`
    };
  }

  const r2Key = `archives/sales_detail/${targetYm}.json`;
  await env.ARCHIVE_BUCKET.put(
    r2Key,
    JSON.stringify({
      ym: targetYm,
      archivedAt: new Date().toISOString(),
      rowCount: allRows.length,
      rows: allRows
    }),
    { httpMetadata: { contentType: "application/json" } }
  );

  let deletedFromD1 = 0;
  if (deleteAfter) {
    const delRes = await env.DB.prepare("DELETE FROM sales_detail WHERE sales_ym = ?").bind(targetYm).run();
    deletedFromD1 = Number(delRes?.meta?.changes || 0);
  }

  return { ok: true, ym: targetYm, archived: true, r2Key, archivedRows: allRows.length, deletedFromD1 };
}

// Cari 1 bulan terlama di luar keepMonths (default 1 = hanya sisakan bulan berjalan di D1)
async function archiveOneOldSalesMonthToR2(env, keepMonths = 1) {
  if (!env || !env.ARCHIVE_BUCKET) {
    return { ok: false, skipped: "Binding R2 (env.ARCHIVE_BUCKET) belum terhubung." };
  }
  const cutoffYm = getCutoffYmWita(keepMonths);
  const oldRow = await env.DB.prepare(`
    SELECT sales_ym
    FROM sales_detail
    WHERE sales_ym >= '2000-01' AND sales_ym < ?
    ORDER BY sales_ym ASC
    LIMIT 1
  `).bind(cutoffYm).first();

  const targetYm = String(oldRow?.sales_ym || "").trim();
  if (!targetYm) {
    return { ok: true, cutoffYm, archived: false, message: "Tidak ada bulan closing yang perlu dipindah." };
  }

  const res = await archiveSalesMonthToR2(env, targetYm, true);
  return { cutoffYm, ...res };
}

// Pindahkan SEMUA bulan closing (< cutoffYm) ke R2 sekaligus & hapus dari D1
async function archiveAllClosedSalesMonthsToR2(env, keepMonths = 1, deleteAfter = true) {
  if (!env || !env.ARCHIVE_BUCKET) {
    return { ok: false, skipped: "Binding R2 (env.ARCHIVE_BUCKET) belum terhubung." };
  }
  const cutoffYm = getCutoffYmWita(keepMonths);
  const { results } = await env.DB.prepare(`
    SELECT DISTINCT sales_ym
    FROM sales_detail
    WHERE sales_ym >= '2000-01' AND sales_ym < ?
    ORDER BY sales_ym ASC
  `).bind(cutoffYm).all();

  const months = (results || []).map((r) => String(r.sales_ym || "").trim()).filter(Boolean);
  const details = [];
  for (const ym of months) {
    details.push(await archiveSalesMonthToR2(env, ym, deleteAfter));
  }
  let l3mRebuild = null;
  try { l3mRebuild = await rebuildSalesL3mSummary(env); } catch (_) {}
  return { ok: true, cutoffYm, processed: details.length, details, l3mRebuild };
}

async function ensureProgramDetailTable(env) {
  if (!env || !env.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
  if (__tablesReady.has("program_detail")) return;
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
  __tablesReady.add("program_detail");
}

async function ensureStockReservationTable(env) {
  if (!env || !env.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
  if (__tablesReady.has("stock_reservation")) return;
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
  __tablesReady.add("stock_reservation");
}

async function ensureDepStockWeeklyTable(env) {
  if (!env || !env.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
  if (__tablesReady.has("dep_stock_weekly")) return;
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
  __tablesReady.add("dep_stock_weekly");
}

async function ensureDepStockDailyTable(env) {
  if (!env || !env.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
  if (__tablesReady.has("dep_stock_daily")) return;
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
  __tablesReady.add("dep_stock_daily");
}

// =========================================================================
// HELPERS & SYNC LOGIC
// =========================================================================
function normKey(v) {
  return String(v || "").trim().toUpperCase();
}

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

function getIsoWeekFromDate(dateStr) {
  const iso = normSalesDate(dateStr).iso;
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return String(Math.ceil(((d - yearStart) / 864e5 + 1) / 7));
}

function normalizeKeyName(k) {
  return String(k || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeSalesRowObj(raw) {
  if (Array.isArray(raw)) {
    const obj = {};
    for (let i = 0; i < SALES_DETAIL_HEADERS.length; i++) obj[SALES_DETAIL_HEADERS[i]] = raw[i] ?? "";
    return obj;
  }
  return raw && typeof raw === "object" ? raw : {};
}

function buildNormalizedKeyMap(obj) {
  const map = {};
  for (const k of Object.keys(obj)) {
    const nk = normalizeKeyName(k);
    if (nk && map[nk] === void 0) map[nk] = obj[k];
  }
  return map;
}

function pickSalesField(rawObj, normMap, candidates, fallback = "") {
  for (let i = 0; i < candidates.length; i++) {
    const key = candidates[i];
    if (rawObj[key] !== void 0 && rawObj[key] !== null && rawObj[key] !== "") return rawObj[key];
    const nk = normalizeKeyName(key);
    if (normMap[nk] !== void 0 && normMap[nk] !== null && normMap[nk] !== "") return normMap[nk];
  }
  return fallback;
}

function toSalesNumber(val) {
  if (val === void 0 || val === null || val === "") return 0;
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  const cleaned = String(val).trim().replace(/,/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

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

async function recalcStockReservationByKey(env, wh, programName, gimmickName, lastWeek = null) {
  const nWh = normKey(wh), nProg = normKey(programName), nGim = normKey(gimmickName);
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
    SET realization_total = ?, remaining_budget = ?, gap_input = ?,
        status = ?, balance = ?, input_status = ?, last_week_update = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).bind(realizationTotal, remainingBudget, gapInput, status, balance, inputStatus, lw, master.id).run();
}

async function recalcWeeklyFromDaily(env, wh, week, programName, gimmickName) {
  const nWh = normKey(wh), nWeek = String(week || "").trim(), nProg = normKey(programName), nGim = normKey(gimmickName);
  const wRow = await env.DB.prepare(`
    SELECT * FROM dep_stock_weekly
    WHERE UPPER(TRIM(wh)) = ? AND TRIM(week) = ?
      AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ?
    LIMIT 1
  `).bind(nWh, nWeek, nProg, nGim).first();
  if (!wRow) return;

  const agg = await env.DB.prepare(`
    SELECT COALESCE(SUM(realization), 0) AS total_real, COALESCE(SUM(return_qty), 0) AS total_ret
    FROM dep_stock_daily
    WHERE UPPER(TRIM(wh)) = ? AND TRIM(week) = ?
      AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ?
  `).bind(nWh, nWeek, nProg, nGim).first();

  const openStock = toSalesNumber(wRow.open_stock);
  const weeklyRequest = toSalesNumber(wRow.weekly_request);
  const weeklyRealization = toSalesNumber(agg?.total_real || 0);
  const weeklyReturn = toSalesNumber(agg?.total_ret || 0);
  const stockOpname = openStock - weeklyRequest + weeklyReturn;
  const weeklyRemaining = weeklyRequest - weeklyRealization;
  const weeklyGap = weeklyReturn === 0 ? weeklyRequest - (weeklyRealization + weeklyRemaining + weeklyReturn) : weeklyReturn - weeklyRemaining;
  const status = stockOpname + weeklyRemaining > 0 ? "Available" : "Out Of Stock";
  const balance = weeklyGap === 0 ? "Match" : "Need Balance";
  const inputStatus = weeklyGap === 0 ? "Match" : weeklyGap < 0 ? "Less Input" : "Over Input";

  await env.DB.prepare(`
    UPDATE dep_stock_weekly
    SET stock_opname = ?, weekly_realization = ?, weekly_remaining = ?,
        weekly_return = ?, weekly_gap = ?, status = ?, balance = ?,
        input_status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).bind(stockOpname, weeklyRealization, weeklyRemaining, weeklyReturn, weeklyGap, status, balance, inputStatus, wRow.id).run();

  await recalcStockReservationByKey(env, wh, programName, gimmickName, nWeek);
}

async function getProgramDetailQtyColIndex(env) {
  const metaRow = await env.DB.prepare("SELECT raw_json FROM program_detail WHERE uniq_id = '__META_HEADERS__'").first();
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

async function syncRealizationFromProgramDetail(env) {
  await ensureProgramDetailTable(env);
  await ensureStockReservationTable(env);
  await ensureDepStockWeeklyTable(env);
  await ensureDepStockDailyTable(env);

  const qtyIdx = await getProgramDetailQtyColIndex(env);
  const { results: pdRows } = await env.DB.prepare(`
    SELECT tanggal, amo, wh, reg, program, reward, raw_json
    FROM program_detail WHERE uniq_id != '__META_HEADERS__'
  `).all();

  const resMap = new Map();
  const dailyMap = new Map();
  for (const r of pdRows || []) {
    const wh = normKey(r.wh), reg = normKey(r.reg), prog = normKey(r.program), gim = normKey(r.reward);
    const dt = normSalesDate(r.tanggal).iso;
    if (!wh && !reg) continue;
    let qty = 0;
    try { qty = toSalesNumber(JSON.parse(r.raw_json || "[]")[qtyIdx]); } catch (_) { qty = 0; }
    if (qty === 0) continue;
    const kRes = `${wh}||${prog}||${gim}`;
    resMap.set(kRes, (resMap.get(kRes) || 0) + qty);
    const kDaily = `${dt}||${wh}||${reg}||${prog}||${gim}`;
    dailyMap.set(kDaily, (dailyMap.get(kDaily) || 0) + qty);
  }

  const { results: dsdRows } = await env.DB.prepare("SELECT * FROM dep_stock_daily").all();
  const dsdStmts = [];
  const affectedWeeklyKeys = new Set();
  for (const d of dsdRows || []) {
    const dt = normSalesDate(d.date).iso;
    const key = `${dt}||${normKey(d.wh)}||${normKey(d.region)}||${normKey(d.program_name)}||${normKey(d.gimmick_name)}`;
    if (!dailyMap.has(key)) continue;
    const reqQty = toSalesNumber(d.request), retQty = toSalesNumber(d.return_qty), realQty = toSalesNumber(dailyMap.get(key));
    const remQty = reqQty - realQty - retQty, gapQty = reqQty - (realQty + remQty + retQty);
    dsdStmts.push(
      env.DB.prepare(`
        UPDATE dep_stock_daily
        SET realization = ?, remaining = ?, gap = ?, status = ?, updated_at = datetime('now')
        WHERE id = ?
      `).bind(realQty, remQty, gapQty, gapQty === 0 ? "Balance" : "Unbalance", d.id)
    );
    affectedWeeklyKeys.add(`${d.wh}||${d.week}||${d.program_name}||${d.gimmick_name}`);
  }
  for (let i = 0; i < dsdStmts.length; i += 100) await env.DB.batch(dsdStmts.slice(i, i + 100));
  for (const wkKey of affectedWeeklyKeys) {
    const [wh, week, prog, gim] = wkKey.split("||");
    await recalcWeeklyFromDaily(env, wh, week, prog, gim);
  }

  const { results: wkAllRows } = await env.DB.prepare(`SELECT wh, program_name, gimmick_name, week, open_stock, date, id FROM dep_stock_weekly`).all();
  const weeklyMap = new Map();
  for (const w of wkAllRows || []) {
    const key = `${normKey(w.wh)}||${normKey(w.program_name)}||${normKey(w.gimmick_name)}`;
    const wkNum = toSalesNumber(w.week), openVal = toSalesNumber(w.open_stock);
    const cur = weeklyMap.get(key);
    const isNewer = !cur || wkNum > cur.maxWeek || (wkNum === cur.maxWeek && String(w.date || "") > cur.date) || (wkNum === cur.maxWeek && String(w.date || "") === cur.date && Number(w.id || 0) > cur.id);
    if (isNewer) weeklyMap.set(key, { maxWeek: wkNum, openStock: openVal, date: String(w.date || ""), id: Number(w.id || 0) });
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
        SET open_stock = ?, realization_total = ?, remaining_budget = ?, gap_input = ?,
            status = ?, balance = ?, input_status = ?, last_week_update = ?, updated_at = datetime('now')
        WHERE id = ?
      `).bind(openStock, realTotal, remainingBudget, gapInput, status, balance, inputStatus, lastWeekUpdate, s.id)
    );
  }
  for (let i = 0; i < srStmts.length; i += 100) await env.DB.batch(srStmts.slice(i, i + 100));

  return { qtyColIndex: qtyIdx, updatedDaily: dsdStmts.length, updatedWeekly: affectedWeeklyKeys.size, updatedReservation: srStmts.length };
}

async function getAllOrgUsers(request, env) {
  if (!env || !env.DB) throw new Error("Binding D1 (env.DB) tidak tersedia.");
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

// =========================================================================
// MAIN FETCH HANDLER
// =========================================================================
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cleanPath = url.pathname.replace(/\/+$/, "");

    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // ---------------------------------------------------------------------
    // PROXY PDF
    // ---------------------------------------------------------------------
    if (cleanPath === "/api/proxy-pdf" && request.method === "GET") {
      try {
        const rawTarget = (url.searchParams.get("url") || "").trim();
        if (!rawTarget || !/^https?:\/\//i.test(rawTarget)) {
          return jsonWithCors({ ok: false, success: false, message: "Parameter url tidak valid." }, 400);
        }
        const upstream = await fetch(toDirectDriveDownloadUrl(rawTarget), {
          redirect: "follow",
          headers: { "User-Agent": "Mozilla/5.0" }
        });
        if (!upstream.ok) {
          return jsonWithCors({ ok: false, success: false, message: `Upstream HTTP ${upstream.status}` }, upstream.status);
        }
        const body = await upstream.arrayBuffer();
        return new Response(body, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            "Content-Type": upstream.headers.get("Content-Type") || "application/pdf",
            "Cache-Control": "no-store"
          }
        });
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 502);
      }
    }

    // ---------------------------------------------------------------------
    // CUST DETAIL (?mode=map RINGAN + CACHE 60 DETIK)
    // ---------------------------------------------------------------------
    const isSyncCustDetailApi = cleanPath === "/api/sync/cust_detail" || cleanPath === "/api/sync/cust-detail";
    const isCustDetailApi = cleanPath === "/api/cust_detail" || cleanPath === "/api/cust-detail";
    const isCustDetailItemApi = cleanPath.startsWith("/api/cust_detail/") || cleanPath.startsWith("/api/cust-detail/");

    if (isSyncCustDetailApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureCustDetailTable(env);
        const body = await request.json();
        const rows = Array.isArray(body.rows) ? body.rows : [];
        if (body.replace_all === true && rows.length > 0) {
          await env.DB.prepare("DELETE FROM cust_detail").run();
        }
        const stmt = env.DB.prepare(`
          INSERT INTO cust_detail (
            amo, ws_name, region, city, md_region, md_area, customer, company,
            repre, mdm_bp_no, address, phone, ch, cycle, kpp_status, package,
            prov, kab, kec, kel, latlong, leader_name, sr_nik, sr_name,
            rtw, profile, virtual_otp, salesman_otp, otp_status, ktp, nik_ktp,
            trigger_wa, otp_kirim, otp_balasan, updated_at
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))
        `);
        const g = (r, nm, ...keys) => String(pickSalesField(r, nm, keys, "")).trim();
        let inserted = 0;
        for (let i = 0; i < rows.length; i += 100) {
          const chunk = rows.slice(i, i + 100);
          const batch = chunk.map((r) => {
            const nm = buildNormalizedKeyMap(r || {});
            return stmt.bind(
              g(r, nm, "Amo", "amo"), g(r, nm, "Ws. Name", "ws_name", "WH"), g(r, nm, "Region", "region", "REG"),
              g(r, nm, "City", "city"), g(r, nm, "MD Region", "md_region"), g(r, nm, "MD Area", "md_area"),
              g(r, nm, "Customer", "customer"), g(r, nm, "Company", "company"), g(r, nm, "Repre.", "repre"),
              g(r, nm, "MDM BP No.", "mdm_bp_no"), g(r, nm, "Address", "address"), g(r, nm, "Phone", "phone"),
              g(r, nm, "Ch", "ch", "CH"), g(r, nm, "Cycle", "cycle"), g(r, nm, "Kpp Status", "kpp_status"),
              g(r, nm, "Package", "package"), g(r, nm, "Prov", "prov"), g(r, nm, "Kab", "kab"),
              g(r, nm, "Kec", "kec"), g(r, nm, "Kel", "kel"), g(r, nm, "Latlong", "latlong"),
              g(r, nm, "Leader Name", "leader_name", "Leader"), g(r, nm, "SR Nik", "sr_nik", "Nik"),
              g(r, nm, "SR Name", "sr_name", "Nama SR"), g(r, nm, "RTW", "rtw"), g(r, nm, "Profile", "profile"),
              g(r, nm, "Virtual OTP", "virtual_otp"), g(r, nm, "Salesman OTP", "salesman_otp"),
              g(r, nm, "OTP Status", "otp_status"), g(r, nm, "Ktp", "ktp", "KTP"),
              g(r, nm, "Nik Ktp", "nik_ktp", "KTP ID"), g(r, nm, "Trigger_WA", "trigger_wa"),
              g(r, nm, "OTP_Kirim", "otp_kirim"), g(r, nm, "OTP_Balasan", "otp_balasan")
            );
          });
          if (batch.length > 0) { await env.DB.batch(batch); inserted += batch.length; }
        }
        return jsonWithCors({ ok: true, success: true, inserted }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isCustDetailApi && request.method === "GET") {
      try {
        await ensureCustDetailTable(env);
        const amo = (url.searchParams.get("amo") || "").trim().toUpperCase();
        const wsName = (url.searchParams.get("ws_name") || url.searchParams.get("wh") || "").trim().toUpperCase();
        const region = (url.searchParams.get("region") || "").trim().toUpperCase();
        const ch = (url.searchParams.get("ch") || "").trim().toUpperCase();
        const mode = (url.searchParams.get("mode") || "").trim().toLowerCase();

        const conds = [], binds = [];
        if (amo && amo !== "ALL") { conds.push("UPPER(amo) = ?"); binds.push(amo); }
        if (wsName && wsName !== "ALL") { conds.push("UPPER(ws_name) = ?"); binds.push(wsName); }
        if (region && region !== "ALL") { conds.push("UPPER(region) = ?"); binds.push(region); }
        if (ch && ch !== "ALL") { conds.push("UPPER(ch) = ?"); binds.push(ch); }

        const selectCols = mode === "map"
          ? "customer, company, region, ch, kpp_status, latlong, profile"
          : "*";
        const whereSql = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
        const { results } = await env.DB.prepare(`SELECT ${selectCols} FROM cust_detail ${whereSql} ORDER BY id ASC`).bind(...binds).all();
        return jsonWithCors({ ok: true, success: true, mode: mode || "full", rows: results || [] }, 200, getCacheHeader(url, mode === "map" ? 60 : 0));
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isCustDetailApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureCustDetailTable(env);
        const r = await request.json();
        const nm = buildNormalizedKeyMap(r || {});
        const g = (...keys) => String(pickSalesField(r, nm, keys, "")).trim();
        const res = await env.DB.prepare(`
          INSERT INTO cust_detail (
            amo, ws_name, region, city, md_region, md_area, customer, company,
            repre, mdm_bp_no, address, phone, ch, cycle, kpp_status, package,
            prov, kab, kec, kel, latlong, leader_name, sr_nik, sr_name,
            rtw, profile, virtual_otp, salesman_otp, otp_status, ktp, nik_ktp,
            trigger_wa, otp_kirim, otp_balasan, updated_at
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))
        `).bind(
          g("Amo", "amo"), g("Ws. Name", "ws_name"), g("Region", "region"), g("City", "city"),
          g("MD Region", "md_region"), g("MD Area", "md_area"), g("Customer", "customer"), g("Company", "company"),
          g("Repre.", "repre"), g("MDM BP No.", "mdm_bp_no"), g("Address", "address"), g("Phone", "phone"),
          g("Ch", "ch"), g("Cycle", "cycle"), g("Kpp Status", "kpp_status"), g("Package", "package"),
          g("Prov", "prov"), g("Kab", "kab"), g("Kec", "kec"), g("Kel", "kel"), g("Latlong", "latlong"),
          g("Leader Name", "leader_name"), g("SR Nik", "sr_nik"), g("SR Name", "sr_name"), g("RTW", "rtw"),
          g("Profile", "profile"), g("Virtual OTP", "virtual_otp"), g("Salesman OTP", "salesman_otp"),
          g("OTP Status", "otp_status"), g("Ktp", "ktp"), g("Nik Ktp", "nik_ktp"), g("Trigger_WA", "trigger_wa"),
          g("OTP_Kirim", "otp_kirim"), g("OTP_Balasan", "otp_balasan")
        ).run();
        return jsonWithCors({ ok: true, success: true, id: res.meta?.last_row_id || null }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isCustDetailItemApi && request.method === "PUT") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureCustDetailTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(cust_detail|cust-detail)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);
        const existing = await env.DB.prepare("SELECT id FROM cust_detail WHERE id = ?").bind(idNum).first();
        if (!existing) return jsonWithCors({ ok: false, success: false, message: "Data customer tidak ditemukan." }, 404);
        const r = await request.json();
        const nm = buildNormalizedKeyMap(r || {});
        const g = (...keys) => String(pickSalesField(r, nm, keys, "")).trim();
        await env.DB.prepare(`
          UPDATE cust_detail SET
            amo = ?, ws_name = ?, region = ?, city = ?, md_region = ?, md_area = ?,
            customer = ?, company = ?, repre = ?, mdm_bp_no = ?, address = ?, phone = ?,
            ch = ?, cycle = ?, kpp_status = ?, package = ?, prov = ?, kab = ?, kec = ?, kel = ?,
            latlong = ?, leader_name = ?, sr_nik = ?, sr_name = ?, rtw = ?, profile = ?,
            virtual_otp = ?, salesman_otp = ?, otp_status = ?, ktp = ?, nik_ktp = ?,
            trigger_wa = ?, otp_kirim = ?, otp_balasan = ?, updated_at = datetime('now')
          WHERE id = ?
        `).bind(
          g("Amo", "amo"), g("Ws. Name", "ws_name"), g("Region", "region"), g("City", "city"),
          g("MD Region", "md_region"), g("MD Area", "md_area"), g("Customer", "customer"), g("Company", "company"),
          g("Repre.", "repre"), g("MDM BP No.", "mdm_bp_no"), g("Address", "address"), g("Phone", "phone"),
          g("Ch", "ch"), g("Cycle", "cycle"), g("Kpp Status", "kpp_status"), g("Package", "package"),
          g("Prov", "prov"), g("Kab", "kab"), g("Kec", "kec"), g("Kel", "kel"), g("Latlong", "latlong"),
          g("Leader Name", "leader_name"), g("SR Nik", "sr_nik"), g("SR Name", "sr_name"), g("RTW", "rtw"),
          g("Profile", "profile"), g("Virtual OTP", "virtual_otp"), g("Salesman OTP", "salesman_otp"),
          g("OTP Status", "otp_status"), g("Ktp", "ktp"), g("Nik Ktp", "nik_ktp"), g("Trigger_WA", "trigger_wa"),
          g("OTP_Kirim", "otp_kirim"), g("OTP_Balasan", "otp_balasan"), idNum
        ).run();
        return jsonWithCors({ ok: true, success: true, id: idNum }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isCustDetailItemApi && request.method === "DELETE") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureCustDetailTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(cust_detail|cust-detail)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);
        const existing = await env.DB.prepare("SELECT id FROM cust_detail WHERE id = ?").bind(idNum).first();
        if (!existing) return jsonWithCors({ ok: false, success: false, message: "Data customer tidak ditemukan." }, 404);
        await env.DB.prepare("DELETE FROM cust_detail WHERE id = ?").bind(idNum).run();
        return jsonWithCors({ ok: true, success: true, deletedId: idNum }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    // ---------------------------------------------------------------------
    // OPLAN TARGETS (SINGLE & BULK UPSERT)
    // ---------------------------------------------------------------------
    if (cleanPath === "/api/oplan_targets" && request.method === "GET") {
      try {
        await ensureOplanTargetsTable(env);
        const { results } = await env.DB.prepare("SELECT target_key, target_val FROM oplan_targets").all();
        const targets = {};
        for (const r of results || []) {
          targets[String(r.target_key || "")] = Number(r.target_val) || 0;
        }
        return jsonWithCors({ ok: true, success: true, targets }, 200, { "Cache-Control": "no-store" });
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (cleanPath === "/api/oplan_targets" && (request.method === "POST" || request.method === "PUT")) {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized: kirim header Authorization Bearer yang sesuai." }, 401);
        }
        await ensureOplanTargetsTable(env);
        const body = await request.json();
        const upsertStmt = env.DB.prepare(`
          INSERT INTO oplan_targets (target_key, target_val, updated_at)
          VALUES (?, ?, datetime('now'))
          ON CONFLICT(target_key) DO UPDATE SET
            target_val = excluded.target_val,
            updated_at = datetime('now')
        `);

        if (body && body.targets && typeof body.targets === "object" && !Array.isArray(body.targets)) {
          const entries = Object.entries(body.targets)
            .map(([k, v]) => [String(k || "").trim().toUpperCase(), Math.max(0, Math.round(Number(v) || 0))])
            .filter(([k]) => k !== "");
          if (!entries.length) {
            return jsonWithCors({ ok: false, success: false, message: "targets kosong." }, 400);
          }
          for (let i = 0; i < entries.length; i += 100) {
            await env.DB.batch(entries.slice(i, i + 100).map(([k, v]) => upsertStmt.bind(k, v)));
          }
          return jsonWithCors({ ok: true, success: true, saved: entries.length }, 200);
        }

        if (body && Array.isArray(body.rows)) {
          const entries = body.rows
            .map((r) => [String(r?.target_key || r?.key || "").trim().toUpperCase(), Math.max(0, Math.round(Number(r?.target_val ?? r?.val ?? 0) || 0))])
            .filter(([k]) => k !== "");
          if (!entries.length) {
            return jsonWithCors({ ok: false, success: false, message: "rows kosong." }, 400);
          }
          for (let i = 0; i < entries.length; i += 100) {
            await env.DB.batch(entries.slice(i, i + 100).map(([k, v]) => upsertStmt.bind(k, v)));
          }
          return jsonWithCors({ ok: true, success: true, saved: entries.length }, 200);
        }

        const key = String(body.target_key || body.key || "").trim().toUpperCase();
        const val = Math.max(0, Math.round(Number(body.target_val ?? body.val ?? 0) || 0));
        if (!key) {
          return jsonWithCors({ ok: false, success: false, message: "target_key wajib diisi." }, 400);
        }
        await upsertStmt.bind(key, val).run();
        return jsonWithCors({ ok: true, success: true, target_key: key, target_val: val }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    // ---------------------------------------------------------------------
    // REROUTE PROJECTS
    // ---------------------------------------------------------------------
    const isRerouteApi = cleanPath === "/api/reroute_projects" || cleanPath === "/api/reroute-projects";
    const isRerouteItemApi = cleanPath.startsWith("/api/reroute_projects/") || cleanPath.startsWith("/api/reroute-projects/");

    if (isRerouteApi && request.method === "GET") {
      try {
        await ensureRerouteProjectsTable(env);
        const { results } = await env.DB.prepare(`
          SELECT id, project_name, filters_json, notes, row_count, created_by, created_at, updated_at
          FROM reroute_projects ORDER BY updated_at DESC, id DESC
        `).all();
        return jsonWithCors({ ok: true, success: true, projects: results || [] }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isRerouteApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureRerouteProjectsTable(env);
        const body = await request.json();
        const projectName = String(body.project_name || "").trim();
        if (!projectName) return jsonWithCors({ ok: false, success: false, message: "Nama Project wajib diisi." }, 400);
        const dup = await env.DB.prepare("SELECT id FROM reroute_projects WHERE UPPER(TRIM(project_name)) = UPPER(TRIM(?)) LIMIT 1").bind(projectName).first();
        if (dup) return jsonWithCors({ ok: false, success: false, message: `Nama Project "${projectName}" sudah ada di List Project.` }, 409);
        const rowsArr = Array.isArray(body.rows) ? body.rows : [];
        const res = await env.DB.prepare(`
          INSERT INTO reroute_projects (project_name, filters_json, notes, row_count, rows_json, created_by, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
        `).bind(projectName, JSON.stringify(body.filters || {}), String(body.notes || "").trim(), rowsArr.length, JSON.stringify(rowsArr), String(body.created_by || "").trim()).run();
        return jsonWithCors({ ok: true, success: true, id: res.meta?.last_row_id || null, project_name: projectName, row_count: rowsArr.length }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isRerouteItemApi && request.method === "GET") {
      try {
        await ensureRerouteProjectsTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(reroute_projects|reroute-projects)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);
        const row = await env.DB.prepare("SELECT * FROM reroute_projects WHERE id = ?").bind(idNum).first();
        if (!row) return jsonWithCors({ ok: false, success: false, message: "Project tidak ditemukan." }, 404);
        let parsedRows = [], parsedFilters = {};
        try { parsedRows = JSON.parse(row.rows_json || "[]"); } catch (_) {}
        try { parsedFilters = JSON.parse(row.filters_json || "{}"); } catch (_) {}
        return jsonWithCors({
          ok: true, success: true,
          project: {
            id: row.id, project_name: row.project_name, notes: row.notes || "",
            row_count: Number(row.row_count || parsedRows.length), filters: parsedFilters,
            rows: parsedRows, created_by: row.created_by || "", created_at: row.created_at, updated_at: row.updated_at
          }
        }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isRerouteItemApi && request.method === "PUT") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureRerouteProjectsTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(reroute_projects|reroute-projects)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);
        const existing = await env.DB.prepare("SELECT * FROM reroute_projects WHERE id = ?").bind(idNum).first();
        if (!existing) return jsonWithCors({ ok: false, success: false, message: "Project tidak ditemukan." }, 404);
        const body = await request.json();
        const projectName = String(body.project_name ?? existing.project_name).trim();
        if (!projectName) return jsonWithCors({ ok: false, success: false, message: "Nama Project tidak boleh kosong." }, 400);
        const dup = await env.DB.prepare("SELECT id FROM reroute_projects WHERE UPPER(TRIM(project_name)) = UPPER(TRIM(?)) AND id != ? LIMIT 1").bind(projectName, idNum).first();
        if (dup) return jsonWithCors({ ok: false, success: false, message: `Nama Project "${projectName}" sudah dipakai project lain.` }, 409);
        const rowsArr = Array.isArray(body.rows) ? body.rows : null;
        const notes = body.notes !== void 0 ? String(body.notes || "").trim() : existing.notes || "";
        if (rowsArr !== null) {
          await env.DB.prepare(`UPDATE reroute_projects SET project_name = ?, notes = ?, row_count = ?, rows_json = ?, updated_at = datetime('now') WHERE id = ?`)
            .bind(projectName, notes, rowsArr.length, JSON.stringify(rowsArr), idNum).run();
        } else {
          await env.DB.prepare(`UPDATE reroute_projects SET project_name = ?, notes = ?, updated_at = datetime('now') WHERE id = ?`)
            .bind(projectName, notes, idNum).run();
        }
        return jsonWithCors({ ok: true, success: true, id: idNum, project_name: projectName, row_count: rowsArr !== null ? rowsArr.length : existing.row_count }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isRerouteItemApi && request.method === "DELETE") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureRerouteProjectsTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(reroute_projects|reroute-projects)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);
        const existing = await env.DB.prepare("SELECT id FROM reroute_projects WHERE id = ?").bind(idNum).first();
        if (!existing) return jsonWithCors({ ok: false, success: false, message: "Project tidak ditemukan." }, 404);
        await env.DB.prepare("DELETE FROM reroute_projects WHERE id = ?").bind(idNum).run();
        return jsonWithCors({ ok: true, success: true, deletedId: idNum }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    // ---------------------------------------------------------------------
    // PRODUCT DETAIL (CACHE 60 DETIK)
    // ---------------------------------------------------------------------
    const isProductApi = cleanPath === "/api/product_detail" || cleanPath === "/api/products";
    const isProductBulkApi = cleanPath === "/api/product_detail/bulk" || cleanPath === "/api/products/bulk";
    const isProductSeedApi = cleanPath === "/api/product_detail/seed" || cleanPath === "/api/products/seed";
    const isProductItemApi = (cleanPath.startsWith("/api/product_detail/") || cleanPath.startsWith("/api/products/")) && !isProductBulkApi && !isProductSeedApi;

    if (isProductApi && request.method === "GET") {
      try {
        await ensureProductsTable(env);
        const { results } = await env.DB.prepare("SELECT prod_code, prod_name, pack_box, stick, factory, fam, prod_status, brand_status, brand_focus FROM product_detail ORDER BY rowid ASC").all();
        return jsonWithCors((results || []).map(mapProductRowToQmaps), 200, getCacheHeader(url, 60));
      } catch (err) {
        return jsonWithCors({ success: false, error: err.message }, 500);
      }
    }

    if (isProductBulkApi && request.method === "POST") {
      try {
        await ensureProductsTable(env);
        const items = await request.json();
        if (!Array.isArray(items)) return jsonWithCors({ ok: false, error: "Body harus berupa array JSON." }, 400);
        const stmt = env.DB.prepare(`
          INSERT INTO product_detail (prod_code, prod_name, pack_box, stick, factory, fam, prod_status, brand_status, brand_focus, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(prod_code) DO UPDATE SET
            prod_name = excluded.prod_name, pack_box = excluded.pack_box, stick = excluded.stick,
            factory = excluded.factory, fam = excluded.fam, prod_status = excluded.prod_status,
            brand_status = excluded.brand_status, brand_focus = excluded.brand_focus, updated_at = datetime('now')
        `);
        const batch = items.filter((i) => i && String(i["Prod. Code"] || "").trim() !== "").map((i) => stmt.bind(
          String(i["Prod. Code"] || "").trim(), String(i["Prod. Name"] || "").trim(),
          String(i["Pack/ Box"] ?? "").trim(), String(i["Stick"] ?? "").trim(),
          String(i["FACTORY"] ?? i["Proper Factory"] ?? "").trim(), String(i["FAM"] ?? i["Brand Fam"] ?? "").trim(),
          String(i["Prod. Status"] || "Existing").trim(), String(i["Brand Status"] || "Active").trim(),
          String(i["Brand Focus"] || "MEDIUM").trim().toUpperCase()
        ));
        if (batch.length > 0) await env.DB.batch(batch);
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
        if (!res.ok) return jsonWithCors({ ok: false, error: `Gagal baca mapping-brand.json (HTTP ${res.status})` }, 404);
        const raw = await res.json();
        let items = [];
        if (Array.isArray(raw)) items = raw;
        else if (raw && typeof raw === "object") {
          items = Array.isArray(raw.records) ? raw.records : Array.isArray(raw.data) ? raw.data : Array.isArray(raw.items) ? raw.items : Array.isArray(raw.rows) ? raw.rows :
            Object.entries(raw).filter(([_, m]) => m && typeof m === "object" && !Array.isArray(m)).map(([code, m]) => ({
              "Prod. Code": code, "Prod. Name": m.brand ?? m["Prod. Name"] ?? "",
              "Pack/ Box": m.pack_box ?? m["Pack/ Box"] ?? "", "Stick": m.sticks ?? m.Stick ?? "",
              "FACTORY": m.factory ?? m.FACTORY ?? "", "FAM": m.fam ?? m.FAM ?? "",
              "Prod. Status": m["Prod. Status"] ?? m.prod_status ?? "Existing",
              "Brand Status": m["Brand Status"] ?? m.brand_status ?? "Active",
              "Brand Focus": m["Brand Focus"] ?? m.brand_focus ?? "MEDIUM"
            }));
        }
        await env.DB.prepare("DELETE FROM product_detail WHERE prod_code IN ('records', 'data', 'items', 'rows', 'columns', 'headers', 'meta', 'updatedAt', 'version')").run();
        const stmt = env.DB.prepare(`
          INSERT INTO product_detail (prod_code, prod_name, pack_box, stick, factory, fam, prod_status, brand_status, brand_focus, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(prod_code) DO UPDATE SET
            prod_name = excluded.prod_name, pack_box = excluded.pack_box, stick = excluded.stick,
            factory = excluded.factory, fam = excluded.fam, prod_status = excluded.prod_status,
            brand_status = excluded.brand_status, brand_focus = excluded.brand_focus, updated_at = datetime('now')
        `);
        const batch = items.filter((i) => i && String(i["Prod. Code"] || "").trim() !== "").map((i) => stmt.bind(
          String(i["Prod. Code"] || "").trim(), String(i["Prod. Name"] || "").trim(),
          String(i["Pack/ Box"] ?? "").trim(), String(i["Stick"] ?? "").trim(),
          String(i["FACTORY"] ?? i["Proper Factory"] ?? "").trim(), String(i["FAM"] ?? i["Brand Fam"] ?? "").trim(),
          String(i["Prod. Status"] || "Existing").trim(), String(i["Brand Status"] || "Active").trim(),
          String(i["Brand Focus"] || "MEDIUM").trim().toUpperCase()
        ));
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
        if (!code) return jsonWithCors({ ok: false, error: "Prod. Code wajib diisi." }, 400);
        await env.DB.prepare(`
          INSERT INTO product_detail (prod_code, prod_name, pack_box, stick, factory, fam, prod_status, brand_status, brand_focus, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(prod_code) DO UPDATE SET
            prod_name = excluded.prod_name, pack_box = excluded.pack_box, stick = excluded.stick,
            factory = excluded.factory, fam = excluded.fam, prod_status = excluded.prod_status,
            brand_status = excluded.brand_status, brand_focus = excluded.brand_focus, updated_at = datetime('now')
        `).bind(
          code, String(i["Prod. Name"] || "").trim(), String(i["Pack/ Box"] ?? "").trim(), String(i["Stick"] ?? "").trim(),
          String(i["FACTORY"] ?? i["Proper Factory"] ?? "").trim(), String(i["FAM"] ?? i["Brand Fam"] ?? "").trim(),
          String(i["Prod. Status"] || "Existing").trim(), String(i["Brand Status"] || "Active").trim(),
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
        const code = decodeURIComponent(cleanPath.replace(/^\/api\/(product_detail|products)\//, "")).trim();
        if (!code) return jsonWithCors({ ok: false, error: "Prod. Code wajib diisi." }, 400);
        const i = await request.json();
        await env.DB.prepare(`
          UPDATE product_detail SET
            prod_name = ?, pack_box = ?, stick = ?, factory = ?, fam = ?,
            prod_status = ?, brand_status = ?, brand_focus = ?, updated_at = datetime('now')
          WHERE prod_code = ?
        `).bind(
          String(i["Prod. Name"] || "").trim(), String(i["Pack/ Box"] ?? "").trim(), String(i["Stick"] ?? "").trim(),
          String(i["FACTORY"] ?? i["Proper Factory"] ?? "").trim(), String(i["FAM"] ?? i["Brand Fam"] ?? "").trim(),
          String(i["Prod. Status"] || "Existing").trim(), String(i["Brand Status"] || "Active").trim(),
          String(i["Brand Focus"] || "MEDIUM").trim().toUpperCase(), code
        ).run();
        return jsonWithCors({ ok: true, code }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, error: err.message }, 500);
      }
    }

    // ---------------------------------------------------------------------
    // CF-PROXY (INTERCEPT D1 /query LANGSUNG KE NATIVE env.DB — ANTI 429)
    // ---------------------------------------------------------------------
    if (url.pathname.startsWith("/api/cf-proxy/")) {
      try {
        const cfPath = url.pathname.replace("/api/cf-proxy", "") + url.search;
        const isD1Query = /\/d1\/database\/[^/]+\/query$/i.test(url.pathname);
        if (isD1Query && request.method === "POST" && env && env.DB) {
          let payload = {};
          try {
            payload = await request.json();
          } catch (_) {
            return jsonWithCors({ success: false, errors: [{ message: "Body JSON tidak valid." }], result: [] }, 400);
          }

          const sql = String(payload.sql || "").trim();
          const params = Array.isArray(payload.params) ? payload.params : [];
          if (!sql) {
            return jsonWithCors({ success: false, errors: [{ message: "SQL kosong." }], result: [] }, 400);
          }

          try {
            const stmt = params.length > 0 ? env.DB.prepare(sql).bind(...params) : env.DB.prepare(sql);
            const out = await stmt.all();
            return jsonWithCors({
              result: [{
                results: out?.results || [],
                success: true,
                meta: out?.meta || {}
              }],
              success: true,
              errors: [],
              messages: []
            }, 200, { "Cache-Control": "no-store" });
          } catch (d1Err) {
            return jsonWithCors({
              result: [],
              success: false,
              errors: [{ message: d1Err.message }],
              messages: []
            }, 400);
          }
        }

        const cfUrl = `https://api.cloudflare.com/client/v4${cfPath}`;
        const authHeader = request.headers.get("Authorization");
        if (!authHeader) {
          return jsonWithCors({ success: false, error: "Missing Authorization header" }, 401);
        }
        const cfRes = await fetch(cfUrl, {
          method: request.method,
          headers: { "Authorization": authHeader, "Content-Type": "application/json" },
          body: ["GET", "HEAD"].includes(request.method) ? void 0 : await request.text()
        });
        const data = await cfRes.text();
        return new Response(data, {
          status: cfRes.status,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" }
        });
      } catch (err) {
        return jsonWithCors({ success: false, error: err.message }, 502);
      }
    }

    // ---------------------------------------------------------------------
    // USERS & FACE
    // ---------------------------------------------------------------------
    if (url.pathname.startsWith("/api/users/") && url.pathname !== "/api/users/face" && request.method === "GET") {
      try {
        const nik = decodeURIComponent(url.pathname.replace("/api/users/", "").trim());
        if (!nik) return jsonWithCors({ success: false, message: "NIK wajib diisi." }, 400);
        const user = await env.DB.prepare(`
          SELECT nik, name, position, region, wh, amo, unit, whatsapp,
                 profile_url AS profileUrl, face_descriptor,
                 allowed_regions, is_supervisor_or_above, updated_at
          FROM org_users WHERE nik = ?
        `).bind(nik).first();
        if (!user) return jsonWithCors({ success: false, message: "User tidak ditemukan." }, 404);
        return jsonWithCors({ success: true, user }, 200);
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    if (url.pathname === "/api/users/face" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
        const body = await request.json();
        const nik = String(body.nik || "").trim();
        const faceDescriptor = String(body.face_descriptor || "").trim();
        const profileUrl = body.profileUrl ? String(body.profileUrl).trim() : null;
        if (!nik || !faceDescriptor) return jsonWithCors({ success: false, message: "nik dan face_descriptor wajib diisi." }, 400);
        const result = await env.DB.prepare(`
          UPDATE org_users
          SET face_descriptor = ?, profile_url = COALESCE(?, profile_url), updated_at = CURRENT_TIMESTAMP
          WHERE nik = ?
        `).bind(faceDescriptor, profileUrl, nik).run();
        return jsonWithCors({ success: true, updated: result.meta?.changes || 0 }, 200);
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // ---------------------------------------------------------------------
    // SALES DETAIL (D1 = BULAN BERJALAN SAJA, L3M = R2)
    // ---------------------------------------------------------------------
    const isSyncSalesDetailApi = cleanPath === "/api/sync/sales_detail" || cleanPath === "/api/sync/sales-detail";
    const isSalesL3mRebuildApi = [
      "/api/sales_detail/rebuild_l3m_summary",
      "/api/sales-detail/rebuild_l3m_summary",
      "/api/sales_detail/rebuild-l3m-summary",
      "/api/sales-detail/rebuild-l3m-summary"
    ].includes(cleanPath);
    const isSalesDetailL3mSummaryApi = [
      "/api/sales_detail/l3m_summary",
      "/api/sales-detail/l3m_summary",
      "/api/sales_detail/l3m-summary",
      "/api/sales-detail/l3m-summary"
    ].includes(cleanPath);
    const isSalesDetailApi = cleanPath === "/api/sales_detail" || cleanPath === "/api/sales-detail";

    if (isSyncSalesDetailApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureSalesDetailTable(env);
        const body = await request.json();
        const rows = Array.isArray(body.rows) ? body.rows : [];
        const replaceYm = String(body.replace_ym || "").trim();
        const replaceRange = Array.isArray(body.replace_range) ? body.replace_range : null;

        if (rows.length === 0) {
          if (replaceYm) await env.DB.prepare("DELETE FROM sales_detail WHERE sales_ym = ?").bind(replaceYm).run();
          else if (replaceRange && replaceRange.length === 2 && replaceRange[0] && replaceRange[1]) {
            await env.DB.prepare("DELETE FROM sales_detail WHERE sales_date >= ? AND sales_date <= ?").bind(String(replaceRange[0]).trim(), String(replaceRange[1]).trim()).run();
          }
          let r2Archive = null;
          let l3mRebuild = null;
          if (body.skip_r2_archive !== true) {
            try { r2Archive = await archiveOneOldSalesMonthToR2(env, 1); } catch (_) {}
          }
          if (body.skip_l3m_rebuild !== true) {
            try { l3mRebuild = await rebuildSalesL3mSummary(env); } catch (_) {}
          }
          return jsonWithCors({ ok: true, success: true, inserted: 0, valid_rows: 0, l3mRebuild, r2Archive }, 200);
        }

        const firstObj = normalizeSalesRowObj(rows[0]);
        const receivedKeys = Object.keys(firstObj);
        const preparedRows = rows.map((raw) => {
          const r = normalizeSalesRowObj(raw), nm = buildNormalizedKeyMap(r);
          const dt = normSalesDate(pickSalesField(r, nm, ["Sales Date", "sales_date", "Date"]));
          return {
            row_no: String(pickSalesField(r, nm, ["No", "row_no", "No."])).trim(),
            org_code: String(pickSalesField(r, nm, ["Org. Code", "org_code"])).trim(),
            org_name: String(pickSalesField(r, nm, ["Org. Name", "org_name"])).trim(),
            from_wh: String(pickSalesField(r, nm, ["From W/H", "from_wh", "From WH"])).trim(),
            ws_name: String(pickSalesField(r, nm, ["Ws. Name", "ws_name", "WH", "Warehouse"])).trim(),
            region: String(pickSalesField(r, nm, ["Region", "region", "REG"])).trim(),
            sales_man: String(pickSalesField(r, nm, ["Sales Man", "sales_man", "Salesman"])).trim(),
            sales_man_name: String(pickSalesField(r, nm, ["Sales Man Name", "sales_man_name"])).trim(),
            sales_date: dt.iso, sales_ym: dt.ym,
            sales_time: String(pickSalesField(r, nm, ["Sales Time", "sales_time"])).trim(),
            customer_code: String(pickSalesField(r, nm, ["Customer Code", "customer_code", "Cust Code"])).trim(),
            customer_name: String(pickSalesField(r, nm, ["Customer Name", "customer_name", "Company"])).trim(),
            channel_high: String(pickSalesField(r, nm, ["Channel(High)", "channel_high"])).trim(),
            channel_mid: String(pickSalesField(r, nm, ["Channel(Mid)", "channel_mid", "CH"])).trim(),
            channel_low: String(pickSalesField(r, nm, ["Channel(Low)", "channel_low"])).trim(),
            prod_code: String(pickSalesField(r, nm, ["Prod. Code", "prod_code", "Product Code"])).trim(),
            batch_no: String(pickSalesField(r, nm, ["Batch No.", "batch_no", "Batch No"])).trim(),
            prod_name: String(pickSalesField(r, nm, ["Prod. Name", "prod_name", "Brand"])).trim(),
            virtual_customer: String(pickSalesField(r, nm, ["Virtual Customer", "virtual_customer"])).trim(),
            virtual_customer_name: String(pickSalesField(r, nm, ["Virtual Customer Name", "virtual_customer_name"])).trim(),
            remark: String(pickSalesField(r, nm, ["Remark", "remark"])).trim(),
            sales_qty: toSalesNumber(pickSalesField(r, nm, ["Sales Qty.", "sales_qty", "Sales Qty"], 0)),
            sales_price: toSalesNumber(pickSalesField(r, nm, ["Sales Price", "sales_price"], 0))
          };
        });

        const validRows = preparedRows.filter((p) => p.prod_code !== "" || p.sales_date !== "" || p.customer_code !== "").length;
        if (validRows === 0) {
          return jsonWithCors({ ok: false, success: false, error: "Semua baris terbaca kosong.", received_keys: receivedKeys, sample_row: firstObj }, 400);
        }

        if (replaceYm) await env.DB.prepare("DELETE FROM sales_detail WHERE sales_ym = ?").bind(replaceYm).run();
        else if (replaceRange && replaceRange.length === 2 && replaceRange[0] && replaceRange[1]) {
          await env.DB.prepare("DELETE FROM sales_detail WHERE sales_date >= ? AND sales_date <= ?").bind(String(replaceRange[0]).trim(), String(replaceRange[1]).trim()).run();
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
        let inserted = 0;
        for (let i = 0; i < preparedRows.length; i += 100) {
          const chunk = preparedRows.slice(i, i + 100);
          await env.DB.batch(chunk.map((r) => insertStmt.bind(
            r.row_no, r.org_code, r.org_name, r.from_wh, r.ws_name, r.region,
            r.sales_man, r.sales_man_name, r.sales_date, r.sales_ym, r.sales_time,
            r.customer_code, r.customer_name, r.channel_high, r.channel_mid, r.channel_low,
            r.prod_code, r.batch_no, r.prod_name, r.virtual_customer, r.virtual_customer_name,
            r.remark, r.sales_qty, r.sales_price
          )));
          inserted += chunk.length;
        }

        let r2Archive = null;
        let l3mRebuild = null;
        if (body.skip_r2_archive !== true) {
          try { r2Archive = await archiveOneOldSalesMonthToR2(env, 1); } catch (_) {}
        }
        if (body.skip_l3m_rebuild !== true) {
          try { l3mRebuild = await rebuildSalesL3mSummary(env); } catch (_) {}
        }
        return jsonWithCors({
          ok: true,
          success: true,
          inserted,
          valid_rows: validRows,
          received_keys: receivedKeys,
          l3mRebuild,
          r2Archive
        }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, error: err.message }, 500);
      }
    }

    if (isSalesL3mRebuildApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        }
        const summary = await rebuildSalesL3mSummary(env);
        return jsonWithCors({ ok: true, success: true, ...summary }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isSalesDetailL3mSummaryApi && request.method === "GET") {
      try {
        await ensureSalesL3mSummaryTable(env);
        let { results } = await env.DB.prepare(`
          SELECT customer_code, total_dates_l3m, total_vol_l3m, l3m_months_json, window_label, updated_at
          FROM sales_l3m_summary
        `).all();

        if (!results || results.length === 0) {
          await rebuildSalesL3mSummary(env);
          ({ results } = await env.DB.prepare(`
            SELECT customer_code, total_dates_l3m, total_vol_l3m, l3m_months_json, window_label, updated_at
            FROM sales_l3m_summary
          `).all());
        }

        const first = (results && results[0]) || {};
        let l3mMonths = [];
        try { l3mMonths = JSON.parse(first.l3m_months_json || "[]"); } catch (_) {}

        return jsonWithCors({
          ok: true,
          success: true,
          cached: true,
          l3mMonths,
          windowLabel: first.window_label || "",
          updatedAt: first.updated_at || null,
          rows: (results || []).map((r) => ({
            customer_code: r.customer_code,
            total_dates_l3m: r.total_dates_l3m,
            total_vol_l3m: r.total_vol_l3m
          }))
        }, 200, getCacheHeader(url, 60));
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

        const limit = Math.min(Math.max(Number(p.get("limit") || 2000), 1), 10000);
        const offset = Math.max(Number(p.get("offset") || 0), 0);
        const includeTotal = offset === 0 || p.get("include_total") === "1";

        const where = [], binds = [];
        if (monthsParam) {
          const mList = monthsParam.split(",").map((x) => x.trim()).filter(Boolean);
          if (mList.length > 0) {
            where.push(`s.sales_ym IN (${mList.map(() => "?").join(",")})`);
            binds.push(...mList);
          }
        }
        if (dateFrom) { where.push("s.sales_date >= ?"); binds.push(dateFrom); }
        if (dateTo) { where.push("s.sales_date <= ?"); binds.push(dateTo); }
        if (wsName && wsName.toUpperCase() !== "ALL") { where.push("s.ws_name = ?"); binds.push(wsName); }
        if (region && region.toUpperCase() !== "ALL") { where.push("s.region = ?"); binds.push(region); }
        if (ch === "WS") where.push("LOWER(TRIM(COALESCE(s.channel_mid, ''))) = 'wholesaler'");
        else if (ch === "NON WS") where.push("LOWER(TRIM(COALESCE(s.channel_mid, ''))) != 'wholesaler'");
        if (salesMan) {
          where.push("(s.sales_man LIKE ? OR UPPER(s.sales_man_name) LIKE UPPER(?))");
          binds.push(`%${salesMan}%`, `%${salesMan}%`);
        }

        const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
        const countRes = includeTotal
          ? await env.DB.prepare(`SELECT COUNT(*) AS total FROM sales_detail s ${whereSql}`).bind(...binds).first()
          : null;

        const dataRes = await env.DB.prepare(`
          SELECT
            s.row_no AS "No", s.org_code AS "Org. Code", s.org_name AS "Org. Name",
            s.from_wh AS "From W/H", s.ws_name AS "Ws. Name", s.region AS "Region",
            s.sales_man AS "Sales Man", s.sales_man_name AS "Sales Man Name",
            s.sales_date AS "Sales Date", s.sales_time AS "Sales Time",
            s.customer_code AS "Customer Code", s.customer_name AS "Customer Name",
            s.channel_high AS "Channel(High)", s.channel_mid AS "Channel(Mid)", s.channel_low AS "Channel(Low)",
            CASE WHEN LOWER(TRIM(COALESCE(s.channel_mid, ''))) = 'wholesaler' THEN 'WS' ELSE 'NON WS' END AS "CH",
            s.prod_code AS "Prod. Code", s.batch_no AS "Batch No.", s.prod_name AS "Prod. Name",
            COALESCE(NULLIF(TRIM(p.prod_name), ''), s.prod_name, '') AS "Brand",
            COALESCE(p.factory, '') AS "FACTORY", COALESCE(p.fam, '') AS "FAM",
            s.virtual_customer AS "Virtual Customer", s.virtual_customer_name AS "Virtual Customer Name",
            s.remark AS "Remark", s.sales_qty AS "Sales Qty.",
            CAST(COALESCE(NULLIF(TRIM(p.stick), ''), 0) AS REAL) AS "Stick",
            (s.sales_qty * CAST(COALESCE(NULLIF(TRIM(p.stick), ''), 0) AS REAL)) / 10000.0 AS "BIO",
            s.sales_price AS "Sales Price"
          FROM sales_detail s
          LEFT JOIN product_detail p ON UPPER(TRIM(s.prod_code)) = UPPER(TRIM(p.prod_code))
          ${whereSql}
          ORDER BY s.sales_date DESC, s.id DESC
          LIMIT ? OFFSET ?
        `).bind(...binds, limit, offset).all();

        const rows = dataRes.results || [];
        const total = countRes ? Number(countRes.total || 0) : null;
        const hasMore = total !== null ? offset + rows.length < total : rows.length === limit;

        return jsonWithCors({
          ok: true,
          success: true,
          total,
          count: rows.length,
          offset,
          limit,
          nextOffset: offset + rows.length,
          hasMore,
          rows
        }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, error: err.message }, 500);
      }
    }

    // ---------------------------------------------------------------------
    // ARSIP SALES DETAIL: D1 <-> CLOUDFLARE R2
    // ---------------------------------------------------------------------
    if (cleanPath === "/api/sales_detail/archives" && request.method === "GET") {
      try {
        if (!env || !env.ARCHIVE_BUCKET) {
          return jsonWithCors({ ok: false, message: "Binding R2 (env.ARCHIVE_BUCKET) belum terhubung." }, 500);
        }
        const list = await env.ARCHIVE_BUCKET.list({ prefix: "archives/sales_detail/" });
        const files = (list.objects || []).map((obj) => ({
          key: obj.key,
          ym: obj.key.replace(/^archives\/sales_detail\//, "").replace(/\.json$/, ""),
          sizeBytes: obj.size,
          uploadedAt: obj.uploaded
        }));
        return jsonWithCors({ ok: true, cutoffYm: getCutoffYmWita(1), files }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, message: err.message }, 500);
      }
    }

    if (cleanPath === "/api/sales_detail/archive" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonWithCors({ ok: false, message: "Unauthorized" }, 401);
        }
        const body = await request.json().catch(() => ({}));
        const ym = String(body.ym || "").trim();
        const deleteAfter = body.delete_after_archive !== false;
        const allClosed = body.all_closed === true;

        let result;
        if (allClosed) {
          result = await archiveAllClosedSalesMonthsToR2(env, Number(body.keep_months || 1), deleteAfter);
        } else if (ym) {
          result = await archiveSalesMonthToR2(env, ym, deleteAfter);
          if (result.ok) {
            try { result.l3mRebuild = await rebuildSalesL3mSummary(env); } catch (_) {}
          }
        } else {
          result = await archiveOneOldSalesMonthToR2(env, Number(body.keep_months || 1));
          if (result.ok) {
            try { result.l3mRebuild = await rebuildSalesL3mSummary(env); } catch (_) {}
          }
        }
        return jsonWithCors(result, result.ok ? 200 : 500);
      } catch (err) {
        return jsonWithCors({ ok: false, message: err.message }, 500);
      }
    }

    if (cleanPath.startsWith("/api/sales_detail/archive/") && request.method === "GET") {
      try {
        if (!env || !env.ARCHIVE_BUCKET) {
          return jsonWithCors({ ok: false, message: "Binding R2 (env.ARCHIVE_BUCKET) belum terhubung." }, 500);
        }
        const ym = cleanPath.replace("/api/sales_detail/archive/", "").trim();
        if (!/^\d{4}-\d{2}$/.test(ym)) {
          return jsonWithCors({ ok: false, message: "Format ym harus YYYY-MM." }, 400);
        }
        const obj = await env.ARCHIVE_BUCKET.get(`archives/sales_detail/${ym}.json`);
        if (!obj) {
          return jsonWithCors({ ok: false, message: `Arsip bulan ${ym} tidak ditemukan di R2.` }, 404);
        }
        return new Response(obj.body, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=3600"
          }
        });
      } catch (err) {
        return jsonWithCors({ ok: false, message: err.message }, 500);
      }
    }

    // ---------------------------------------------------------------------
    // PROGRAM DETAIL
    // ---------------------------------------------------------------------
    const isSyncProgramDetailApi = cleanPath === "/api/sync/program_detail" || cleanPath === "/api/sync/program-detail";
    const isProgramDetailApi = cleanPath === "/api/program_detail" || cleanPath === "/api/program-detail";
    const isProgramDetailItemApi = cleanPath.startsWith("/api/program_detail/") || cleanPath.startsWith("/api/program-detail/");

    if (isSyncProgramDetailApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureProgramDetailTable(env);
        const body = await request.json();
        const headers = Array.isArray(body.headers) ? body.headers : [];
        const rows = Array.isArray(body.rows) ? body.rows : [];
        const stmt = env.DB.prepare(`INSERT OR REPLACE INTO program_detail (uniq_id, tanggal, amo, wh, reg, salesman, program, reward, cust_id, cust_name, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
        if (headers.length > 0) await stmt.bind("__META_HEADERS__", "", "", "", "", "", "", "", "", "", JSON.stringify(headers)).run();
        let inserted = 0;
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100).map((r) => stmt.bind(
            String(r.uniq_id || ""), String(r.tanggal || ""), String(r.amo || "").trim().toUpperCase(),
            String(r.wh || "").trim().toUpperCase(), String(r.reg || "").trim().toUpperCase(),
            String(r.salesman || "").trim().toUpperCase(), String(r.program || "").trim().toUpperCase(),
            String(r.reward || "").trim().toUpperCase(), String(r.cust_id || "").trim(),
            String(r.cust_name || "").trim().toUpperCase(), JSON.stringify(Array.isArray(r.rawRow) ? r.rawRow : [])
          ));
          if (batch.length > 0) { await env.DB.batch(batch); inserted += batch.length; }
        }
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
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
        const limit = Math.min(5e3, Math.max(1, parseInt(url.searchParams.get("limit") || "5000", 10) || 5e3));
        const conds = ["uniq_id != '__META_HEADERS__'"], params = [];
        if (amo !== "ALL") { conds.push("UPPER(amo) = ?"); params.push(amo); }
        if (wh !== "ALL") { conds.push("UPPER(wh) = ?"); params.push(wh); }
        if (reg !== "ALL") { conds.push("UPPER(reg) = ?"); params.push(reg); }
        if (program !== "ALL") { conds.push("UPPER(program) = ?"); params.push(program); }
        if (reward !== "ALL") { conds.push("UPPER(reward) = ?"); params.push(reward); }
        if (dateFrom) { conds.push("tanggal >= ?"); params.push(dateFrom); }
        if (dateTo) { conds.push("tanggal <= ?"); params.push(dateTo); }
        if (salesMan) { conds.push("UPPER(salesman) LIKE ?"); params.push(`%${salesMan}%`); }
        if (custId) { conds.push("UPPER(cust_id) LIKE ?"); params.push(`%${custId}%`); }
        if (custName) { conds.push("UPPER(cust_name) LIKE ?"); params.push(`%${custName}%`); }
        const whereSql = "WHERE " + conds.join(" AND ");
        const metaRow = await env.DB.prepare("SELECT raw_json FROM program_detail WHERE uniq_id = '__META_HEADERS__'").first();
        const headers = metaRow && metaRow.raw_json ? JSON.parse(metaRow.raw_json) : [];
        const countRes = await env.DB.prepare(`SELECT COUNT(*) as total FROM program_detail ${whereSql}`).bind(...params).first();
        const totalMatched = Number(countRes?.total || 0);
        const dataRes = await env.DB.prepare(`SELECT uniq_id, raw_json FROM program_detail ${whereSql} ORDER BY tanggal DESC, amo ASC, wh ASC, reg ASC LIMIT ? OFFSET ?`).bind(...params, limit, offset).all();
        const uniqIds = [];
        const rows = (dataRes.results || []).map((item) => {
          uniqIds.push(item.uniq_id);
          try { return JSON.parse(item.raw_json || "[]"); } catch (_) { return []; }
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
            amo: (amos.results || []).map((r) => r.amo), wh: (whs.results || []).map((r) => r.wh),
            region: (regs.results || []).map((r) => r.reg), program: (progs.results || []).map((r) => r.program),
            reward: (rews.results || []).map((r) => r.reward)
          };
        }
        return jsonWithCors({ ok: true, success: true, headers, uniqIds, rows, totalMatched, offset, nextOffset: offset + rows.length, hasMore: offset + rows.length < totalMatched, filterOptions });
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, headers: [], uniqIds: [], rows: [], totalMatched: 0, hasMore: false, warning: err.message }, 500);
      }
    }

    if (isProgramDetailItemApi && request.method === "PUT") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureProgramDetailTable(env);
        const uniqId = decodeURIComponent(cleanPath.replace(/^\/api\/(program_detail|program-detail)\//, "")).trim();
        if (!uniqId || uniqId === "__META_HEADERS__") return jsonWithCors({ ok: false, success: false, message: "uniq_id tidak valid." }, 400);
        const existing = await env.DB.prepare("SELECT uniq_id FROM program_detail WHERE uniq_id = ?").bind(uniqId).first();
        if (!existing) return jsonWithCors({ ok: false, success: false, message: "Data tidak ditemukan." }, 404);
        const body = await request.json();
        const headers = Array.isArray(body.headers) ? body.headers : [];
        const rawRow = Array.isArray(body.rawRow) ? body.rawRow : [];
        const normH = (h) => String(h || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        const findVal = (candidates) => {
          const idx = headers.findIndex((h) => candidates.includes(normH(h)));
          return idx !== -1 ? String(rawRow[idx] ?? "").trim() : "";
        };
        await env.DB.prepare(`
          UPDATE program_detail
          SET tanggal = COALESCE(NULLIF(?, ''), tanggal), amo = COALESCE(NULLIF(?, ''), amo),
              wh = COALESCE(NULLIF(?, ''), wh), reg = COALESCE(NULLIF(?, ''), reg),
              salesman = COALESCE(NULLIF(?, ''), salesman), program = COALESCE(NULLIF(?, ''), program),
              reward = COALESCE(NULLIF(?, ''), reward), cust_id = COALESCE(NULLIF(?, ''), cust_id),
              cust_name = COALESCE(NULLIF(?, ''), cust_name), raw_json = ?
          WHERE uniq_id = ?
        `).bind(
          normSalesDate(findVal(["TANGGAL", "DATE", "SALESDATE"])).iso, findVal(["AMO"]).toUpperCase(),
          findVal(["WH", "WAREHOUSE"]).toUpperCase(), findVal(["REGION", "REG"]).toUpperCase(),
          findVal(["USERNAME", "SALESMAN", "NAMASR", "NIK"]).toUpperCase(), findVal(["PROGRAMNAME", "PROGRAM"]).toUpperCase(),
          findVal(["GIMMICKNAME", "REWARD", "LOYALTY"]).toUpperCase(), findVal(["CUSTOMER", "CUSTID", "CUSTOMERCODE"]),
          findVal(["COMPANY", "CUSTNAME", "CUSTOMERNAME"]).toUpperCase(), JSON.stringify(rawRow), uniqId
        ).run();
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok: true, success: true, uniq_id: uniqId, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    // ---------------------------------------------------------------------
    // STOCK RESERVATION
    // ---------------------------------------------------------------------
    const isSyncStockResApi = cleanPath === "/api/sync/stock_reservation" || cleanPath === "/api/sync/stock-reservation";
    const isStockResApi = cleanPath === "/api/stock_reservation" || cleanPath === "/api/stock-reservation";
    const isStockResItemApi = cleanPath.startsWith("/api/stock_reservation/") || cleanPath.startsWith("/api/stock-reservation/");

    if (isSyncStockResApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureStockReservationTable(env);
        const body = await request.json();
        const rows = Array.isArray(body.rows) ? body.rows : [];
        if (body.replace_all === true && rows.length > 0) await env.DB.prepare("DELETE FROM stock_reservation").run();
        const stmt = env.DB.prepare(`
          INSERT INTO stock_reservation (amo, wh, program_name, gimmick_name, reservation, open_stock, realization_total, remaining_budget, gap_input, status, balance, input_status, expired_date, last_week_update, reservation_date, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `);
        let inserted = 0;
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100).map((r) => stmt.bind(
            String(r.amo ?? r.Amo ?? "").trim(), String(r.wh ?? r.Wh ?? "").trim(),
            String(r.program_name ?? r["Program Name"] ?? "").trim(), String(r.gimmick_name ?? r["Gimmick Name"] ?? "").trim(),
            toSalesNumber(r.reservation ?? r.Resevation ?? r.Reservation ?? 0), toSalesNumber(r.open_stock ?? r["Open Stock"] ?? 0),
            toSalesNumber(r.realization_total ?? r["Realization Total"] ?? 0), toSalesNumber(r.remaining_budget ?? r["Remaining Budget"] ?? 0),
            toSalesNumber(r.gap_input ?? r["Gap Input"] ?? 0), String(r.status ?? r.Status ?? "").trim(),
            String(r.balance ?? r.Balance ?? "").trim(), String(r.input_status ?? r["Input Status"] ?? "").trim(),
            String(r.expired_date ?? r["Expired Date"] ?? "").trim(), toSalesNumber(r.last_week_update ?? r["Last Week Update"] ?? 0),
            String(r.reservation_date ?? r["Reservation Date"] ?? "").trim()
          ));
          if (batch.length > 0) { await env.DB.batch(batch); inserted += batch.length; }
        }
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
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
          env.DB.prepare("SELECT wh, program_name, gimmick_name, week, open_stock, date, id FROM dep_stock_weekly").all(),
          env.DB.prepare("SELECT wh, program, reward, raw_json FROM program_detail WHERE uniq_id != '__META_HEADERS__'").all()
        ]);
        const weeklyMap = new Map();
        for (const w of wkRes.results || []) {
          const key = `${normKey(w.wh)}||${normKey(w.program_name)}||${normKey(w.gimmick_name)}`;
          const wkNum = toSalesNumber(w.week), openVal = toSalesNumber(w.open_stock), cur = weeklyMap.get(key);
          const isNewer = !cur || wkNum > cur.maxWeek || (wkNum === cur.maxWeek && String(w.date || "") > cur.date) || (wkNum === cur.maxWeek && String(w.date || "") === cur.date && Number(w.id || 0) > cur.id);
          if (isNewer) weeklyMap.set(key, { maxWeek: wkNum, openStock: openVal, date: String(w.date || ""), id: Number(w.id || 0) });
        }
        const realMap = new Map();
        for (const p of pdRes.results || []) {
          const key = `${normKey(p.wh)}||${normKey(p.program)}||${normKey(p.reward)}`;
          let qty = 0;
          try { qty = toSalesNumber(JSON.parse(p.raw_json || "[]")[qtyIdx]); } catch (_) { qty = 0; }
          if (qty !== 0) realMap.set(key, (realMap.get(key) || 0) + qty);
        }
        const rows = (srRes.results || []).map((s) => {
          const key = `${normKey(s.wh)}||${normKey(s.program_name)}||${normKey(s.gimmick_name)}`;
          const wkInfo = weeklyMap.get(key), reservation = toSalesNumber(s.reservation);
          const openStock = wkInfo ? wkInfo.openStock : 0, lastWeekUpdate = wkInfo ? wkInfo.maxWeek : 0;
          const realizationTotal = realMap.has(key) ? toSalesNumber(realMap.get(key)) : 0;
          const remainingBudget = reservation - realizationTotal, gapInput = reservation - (openStock + realizationTotal);
          return {
            ...s, open_stock: openStock, realization_total: realizationTotal, remaining_budget: remainingBudget,
            gap_input: gapInput, status: remainingBudget > 0 ? "Available" : "Out Of Stock",
            balance: gapInput === 0 ? "Match" : "Need Balance",
            input_status: gapInput === 0 ? "Match" : gapInput > 0 ? "Less Input" : "Over Input",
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
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureStockReservationTable(env);
        const r = await request.json();
        const res = await env.DB.prepare(`
          INSERT INTO stock_reservation (amo, wh, program_name, gimmick_name, reservation, open_stock, realization_total, remaining_budget, gap_input, status, balance, input_status, expired_date, last_week_update, reservation_date, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `).bind(
          String(r.amo ?? "").trim(), String(r.wh ?? "").trim(), String(r.program_name ?? "").trim(), String(r.gimmick_name ?? "").trim(),
          toSalesNumber(r.reservation), toSalesNumber(r.open_stock), toSalesNumber(r.realization_total), toSalesNumber(r.remaining_budget),
          toSalesNumber(r.gap_input), String(r.status ?? "").trim(), String(r.balance ?? "").trim(), String(r.input_status ?? "").trim(),
          String(r.expired_date ?? "").trim(), toSalesNumber(r.last_week_update), String(r.reservation_date ?? "").trim()
        ).run();
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok: true, success: true, id: res.meta?.last_row_id || null, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isStockResItemApi && request.method === "PUT") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureStockReservationTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(stock_reservation|stock-reservation)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);
        const r = await request.json();
        await env.DB.prepare(`
          UPDATE stock_reservation SET
            amo = ?, wh = ?, program_name = ?, gimmick_name = ?, reservation = ?, open_stock = ?,
            realization_total = ?, remaining_budget = ?, gap_input = ?, status = ?, balance = ?,
            input_status = ?, expired_date = ?, last_week_update = ?, reservation_date = ?, updated_at = datetime('now')
          WHERE id = ?
        `).bind(
          String(r.amo ?? "").trim(), String(r.wh ?? "").trim(), String(r.program_name ?? "").trim(), String(r.gimmick_name ?? "").trim(),
          toSalesNumber(r.reservation), toSalesNumber(r.open_stock), toSalesNumber(r.realization_total), toSalesNumber(r.remaining_budget),
          toSalesNumber(r.gap_input), String(r.status ?? "").trim(), String(r.balance ?? "").trim(), String(r.input_status ?? "").trim(),
          String(r.expired_date ?? "").trim(), toSalesNumber(r.last_week_update), String(r.reservation_date ?? "").trim(), idNum
        ).run();
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok: true, success: true, id: idNum, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    // ---------------------------------------------------------------------
    // DEP STOCK WEEKLY
    // ---------------------------------------------------------------------
    const isSyncDswApi = cleanPath === "/api/sync/dep_stock_weekly" || cleanPath === "/api/sync/dep-stock-weekly";
    const isDswApi = cleanPath === "/api/dep_stock_weekly" || cleanPath === "/api/dep-stock-weekly";
    const isDswItemApi = cleanPath.startsWith("/api/dep_stock_weekly/") || cleanPath.startsWith("/api/dep-stock-weekly/");

    if (isSyncDswApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureDepStockWeeklyTable(env);
        const body = await request.json();
        const rows = Array.isArray(body.rows) ? body.rows : [];
        if (body.replace_all === true && rows.length > 0) await env.DB.prepare("DELETE FROM dep_stock_weekly").run();
        const stmt = env.DB.prepare(`
          INSERT INTO dep_stock_weekly (date, ym, week, amo, wh, program_name, gimmick_name, open_stock, weekly_request, stock_opname, weekly_realization, weekly_remaining, weekly_return, weekly_gap, closing_stock, status, balance, input_status, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `);
        let inserted = 0;
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100).map((r) => {
            const dt = normSalesDate(r.date ?? r.DATE ?? r.Date ?? "");
            return stmt.bind(
              dt.iso, dt.ym, String(r.week ?? r.Week ?? "").trim(), String(r.amo ?? r.Amo ?? "").trim(),
              String(r.wh ?? r.Wh ?? "").trim(), String(r.program_name ?? r["Program Name"] ?? "").trim(),
              String(r.gimmick_name ?? r["Gimmick Name"] ?? "").trim(), toSalesNumber(r.open_stock ?? r["Open Stock"] ?? 0),
              toSalesNumber(r.weekly_request ?? r["Weekly Request"] ?? 0), toSalesNumber(r.stock_opname ?? r["Stock Opname"] ?? 0),
              toSalesNumber(r.weekly_realization ?? r["Weekly Realization"] ?? 0), toSalesNumber(r.weekly_remaining ?? r["Weekly Remaining"] ?? 0),
              toSalesNumber(r.weekly_return ?? r["Weekly Return"] ?? 0), toSalesNumber(r.weekly_gap ?? r["Weekly Gap"] ?? 0),
              toSalesNumber(r.closing_stock ?? r["Closing Stock"] ?? 0), String(r.status ?? r.Status ?? "").trim(),
              String(r.balance ?? r.Balance ?? "").trim(), String(r.input_status ?? r["Input Status"] ?? "").trim()
            );
          });
          if (batch.length > 0) { await env.DB.batch(batch); inserted += batch.length; }
        }
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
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
          env.DB.prepare("SELECT * FROM dep_stock_weekly ORDER BY CAST(COALESCE(NULLIF(TRIM(week), ''), '0') AS INTEGER) DESC, wh ASC, status ASC, date DESC, id DESC LIMIT 10000").all(),
          env.DB.prepare("SELECT wh, week, program_name, gimmick_name, request, return_qty FROM dep_stock_daily").all(),
          env.DB.prepare("SELECT tanggal, wh, program, reward, raw_json FROM program_detail WHERE uniq_id != '__META_HEADERS__'").all()
        ]);
        const dailyReqMap = new Map(), dailyRetMap = new Map();
        for (const d of dRes.results || []) {
          const wk = String(Number(String(d.week || "").trim()) || "");
          const key = `${normKey(d.wh)}||${wk}||${normKey(d.program_name)}||${normKey(d.gimmick_name)}`;
          const reqVal = toSalesNumber(d.request), retVal = toSalesNumber(d.return_qty);
          if (reqVal !== 0) dailyReqMap.set(key, (dailyReqMap.get(key) || 0) + reqVal);
          if (retVal !== 0) dailyRetMap.set(key, (dailyRetMap.get(key) || 0) + retVal);
        }
        const pdRealMap = new Map();
        for (const p of pRes.results || []) {
          const wk = getIsoWeekFromDate(p.tanggal);
          if (!wk) continue;
          const key = `${normKey(p.wh)}||${wk}||${normKey(p.program)}||${normKey(p.reward)}`;
          let qty = 0;
          try { qty = toSalesNumber(JSON.parse(p.raw_json || "[]")[qtyIdx]); } catch (_) { qty = 0; }
          if (qty !== 0) pdRealMap.set(key, (pdRealMap.get(key) || 0) + qty);
        }
        const rows = (wRes.results || []).map((w) => {
          const wk = String(Number(String(w.week || "").trim()) || "");
          const key = `${normKey(w.wh)}||${wk}||${normKey(w.program_name)}||${normKey(w.gimmick_name)}`;
          const openStock = toSalesNumber(w.open_stock), weeklyRequest = dailyReqMap.get(key) || 0;
          const weeklyReturn = dailyRetMap.get(key) || 0, weeklyRealization = pdRealMap.get(key) || 0;
          const stockOpname = openStock - weeklyRequest + weeklyReturn, weeklyRemaining = weeklyRequest - weeklyRealization;
          const weeklyGap = weeklyReturn === 0 ? weeklyRequest - (weeklyRealization + weeklyRemaining + weeklyReturn) : weeklyReturn - weeklyRemaining;
          return {
            ...w, closing_stock: toSalesNumber(w.closing_stock), weekly_request: weeklyRequest,
            stock_opname: stockOpname, weekly_realization: weeklyRealization, weekly_remaining: weeklyRemaining,
            weekly_return: weeklyReturn, weekly_gap: weeklyGap,
            status: stockOpname + weeklyRemaining > 0 ? "Available" : "Out Of Stock",
            balance: weeklyGap === 0 ? "Match" : "Need Balance",
            input_status: weeklyGap === 0 ? "Match" : weeklyGap < 0 ? "Less Input" : "Over Input"
          };
        });
        return jsonWithCors({ ok: true, success: true, rows }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDswApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureDepStockWeeklyTable(env);
        await ensureStockReservationTable(env);
        const r = await request.json(), dt = normSalesDate(r.date ?? "");
        const week = String(r.week ?? "").trim(), wh = String(r.wh ?? "").trim();
        const programName = String(r.program_name ?? "").trim(), gimmickName = String(r.gimmick_name ?? "").trim();
        if (!wh || !week || !programName || !gimmickName) return jsonWithCors({ ok: false, success: false, message: "Wh, Week, Program Name, dan Gimmick Name wajib diisi." }, 400);
        const dup = await env.DB.prepare(`SELECT id FROM dep_stock_weekly WHERE UPPER(TRIM(wh)) = ? AND TRIM(week) = ? AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ? LIMIT 1`)
          .bind(normKey(wh), week, normKey(programName), normKey(gimmickName)).first();
        if (dup) return jsonWithCors({ ok: false, success: false, message: `Data duplikat (ID #${dup.id}).` }, 409);
        const res = await env.DB.prepare(`
          INSERT INTO dep_stock_weekly (date, ym, week, amo, wh, program_name, gimmick_name, open_stock, weekly_request, stock_opname, weekly_realization, weekly_remaining, weekly_return, weekly_gap, closing_stock, status, balance, input_status, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, ?, '', '', '', datetime('now'))
        `).bind(dt.iso, dt.ym, week, String(r.amo ?? "").trim(), wh, programName, gimmickName, toSalesNumber(r.open_stock), toSalesNumber(r.closing_stock)).run();
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok: true, success: true, id: res.meta?.last_row_id || null, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDswItemApi && request.method === "PUT") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureDepStockWeeklyTable(env);
        await ensureStockReservationTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(dep_stock_weekly|dep-stock-weekly)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);
        const r = await request.json(), dt = normSalesDate(r.date ?? "");
        const week = String(r.week ?? "").trim(), wh = String(r.wh ?? "").trim();
        const programName = String(r.program_name ?? "").trim(), gimmickName = String(r.gimmick_name ?? "").trim();
        const dup = await env.DB.prepare(`SELECT id FROM dep_stock_weekly WHERE UPPER(TRIM(wh)) = ? AND TRIM(week) = ? AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ? AND id != ? LIMIT 1`)
          .bind(normKey(wh), week, normKey(programName), normKey(gimmickName), idNum).first();
        if (dup) return jsonWithCors({ ok: false, success: false, message: `Konflik unik dengan baris #${dup.id}.` }, 409);
        await env.DB.prepare(`UPDATE dep_stock_weekly SET date = ?, ym = ?, week = ?, amo = ?, wh = ?, program_name = ?, gimmick_name = ?, open_stock = ?, closing_stock = ?, updated_at = datetime('now') WHERE id = ?`)
          .bind(dt.iso, dt.ym, week, String(r.amo ?? "").trim(), wh, programName, gimmickName, toSalesNumber(r.open_stock), toSalesNumber(r.closing_stock), idNum).run();
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok: true, success: true, id: idNum, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDswItemApi && request.method === "DELETE") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureDepStockWeeklyTable(env);
        await ensureStockReservationTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(dep_stock_weekly|dep-stock-weekly)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);
        const existing = await env.DB.prepare("SELECT id FROM dep_stock_weekly WHERE id = ?").bind(idNum).first();
        if (!existing) return jsonWithCors({ ok: false, success: false, message: "Data tidak ditemukan." }, 404);
        await env.DB.prepare("DELETE FROM dep_stock_weekly WHERE id = ?").bind(idNum).run();
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok: true, success: true, deletedId: idNum, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    // ---------------------------------------------------------------------
    // DEP STOCK DAILY
    // ---------------------------------------------------------------------
    const isSyncDsdApi = cleanPath === "/api/sync/dep_stock_daily" || cleanPath === "/api/sync/dep-stock-daily";
    const isDsdApi = cleanPath === "/api/dep_stock_daily" || cleanPath === "/api/dep-stock-daily";
    const isDsdItemApi = cleanPath.startsWith("/api/dep_stock_daily/") || cleanPath.startsWith("/api/dep-stock-daily/");

    if (isSyncDsdApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureDepStockDailyTable(env);
        const body = await request.json();
        const rows = Array.isArray(body.rows) ? body.rows : [];
        if (body.replace_all === true && rows.length > 0) await env.DB.prepare("DELETE FROM dep_stock_daily").run();
        const stmt = env.DB.prepare(`
          INSERT INTO dep_stock_daily (date, ym, week, amo, wh, region, sr_name, program_name, gimmick_name, request, realization, remaining, return_qty, gap, status, leader_name, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `);
        let inserted = 0;
        for (let i = 0; i < rows.length; i += 100) {
          const batch = rows.slice(i, i + 100).map((r) => {
            const dt = normSalesDate(r.date ?? r.Date ?? r.DATE ?? "");
            return stmt.bind(
              dt.iso, dt.ym, String(r.week ?? r.Week ?? "").trim(), String(r.amo ?? r.Amo ?? "").trim(),
              String(r.wh ?? r.Wh ?? "").trim(), String(r.region ?? r.Region ?? "").trim(),
              String(r.sr_name ?? r["Sr Name"] ?? "").trim(), String(r.program_name ?? r["Program Name"] ?? "").trim(),
              String(r.gimmick_name ?? r["Gimmick Name"] ?? "").trim(), toSalesNumber(r.request ?? r.Request ?? 0),
              toSalesNumber(r.realization ?? r.Realization ?? 0), toSalesNumber(r.remaining ?? r.Remaining ?? 0),
              toSalesNumber(r.return_qty ?? r.Return ?? 0), toSalesNumber(r.gap ?? r.Gap ?? 0),
              String(r.status ?? r.Status ?? "").trim(), String(r.leader_name ?? r["Leader Name"] ?? "").trim()
            );
          });
          if (batch.length > 0) { await env.DB.batch(batch); inserted += batch.length; }
        }
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok: true, success: true, inserted, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDsdApi && request.method === "GET") {
      try {
        await ensureDepStockDailyTable(env);
        const { results } = await env.DB.prepare("SELECT * FROM dep_stock_daily ORDER BY date DESC, CAST(COALESCE(NULLIF(TRIM(week), ''), '0') AS INTEGER) ASC, id DESC LIMIT 10000").all();
        return jsonWithCors({ ok: true, success: true, rows: results || [] }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDsdApi && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureDepStockDailyTable(env);
        await ensureDepStockWeeklyTable(env);
        await ensureStockReservationTable(env);
        const r = await request.json(), dt = normSalesDate(r.date ?? "");
        const week = String(r.week ?? "").trim(), wh = String(r.wh ?? "").trim(), region = String(r.region ?? "").trim().toUpperCase();
        const programName = String(r.program_name ?? "").trim(), gimmickName = String(r.gimmick_name ?? "").trim();
        if (!region || !week || !programName || !gimmickName) return jsonWithCors({ ok: false, success: false, message: "Region, Week, Program Name, dan Gimmick Name wajib diisi." }, 400);
        const dup = await env.DB.prepare(`SELECT id FROM dep_stock_daily WHERE UPPER(TRIM(region)) = ? AND TRIM(week) = ? AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ? LIMIT 1`)
          .bind(region, week, normKey(programName), normKey(gimmickName)).first();
        if (dup) return jsonWithCors({ ok: false, success: false, message: `Data duplikat (ID #${dup.id}).` }, 409);
        const reqQty = toSalesNumber(r.request), realQty = toSalesNumber(r.realization), retQty = toSalesNumber(r.return_qty);
        const remQty = reqQty - realQty - retQty, gapQty = reqQty - (realQty + remQty + retQty);
        const res = await env.DB.prepare(`
          INSERT INTO dep_stock_daily (date, ym, week, amo, wh, region, sr_name, program_name, gimmick_name, request, realization, remaining, return_qty, gap, status, leader_name, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `).bind(dt.iso, dt.ym, week, String(r.amo ?? "").trim(), wh, region, String(r.sr_name ?? "").trim(), programName, gimmickName, reqQty, realQty, remQty, retQty, gapQty, gapQty === 0 ? "Balance" : "Unbalance", String(r.leader_name ?? "").trim()).run();
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok: true, success: true, id: res.meta?.last_row_id || null, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDsdItemApi && request.method === "PUT") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureDepStockDailyTable(env);
        await ensureDepStockWeeklyTable(env);
        await ensureStockReservationTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(dep_stock_daily|dep-stock-daily)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);
        const r = await request.json(), dt = normSalesDate(r.date ?? "");
        const week = String(r.week ?? "").trim(), wh = String(r.wh ?? "").trim(), region = String(r.region ?? "").trim().toUpperCase();
        const programName = String(r.program_name ?? "").trim(), gimmickName = String(r.gimmick_name ?? "").trim();
        const dup = await env.DB.prepare(`SELECT id FROM dep_stock_daily WHERE UPPER(TRIM(region)) = ? AND TRIM(week) = ? AND UPPER(TRIM(program_name)) = ? AND UPPER(TRIM(gimmick_name)) = ? AND id != ? LIMIT 1`)
          .bind(region, week, normKey(programName), normKey(gimmickName), idNum).first();
        if (dup) return jsonWithCors({ ok: false, success: false, message: `Konflik unik dengan baris #${dup.id}.` }, 409);
        const reqQty = toSalesNumber(r.request), realQty = toSalesNumber(r.realization), retQty = toSalesNumber(r.return_qty);
        const remQty = reqQty - realQty - retQty, gapQty = reqQty - (realQty + remQty + retQty);
        await env.DB.prepare(`
          UPDATE dep_stock_daily SET
            date = ?, ym = ?, week = ?, amo = ?, wh = ?, region = ?, sr_name = ?,
            program_name = ?, gimmick_name = ?, request = ?, realization = ?, remaining = ?,
            return_qty = ?, gap = ?, status = ?, leader_name = ?, updated_at = datetime('now')
          WHERE id = ?
        `).bind(dt.iso, dt.ym, week, String(r.amo ?? "").trim(), wh, region, String(r.sr_name ?? "").trim(), programName, gimmickName, reqQty, realQty, remQty, retQty, gapQty, gapQty === 0 ? "Balance" : "Unbalance", String(r.leader_name ?? "").trim(), idNum).run();
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok: true, success: true, id: idNum, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (isDsdItemApi && request.method === "DELETE") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        await ensureDepStockDailyTable(env);
        await ensureDepStockWeeklyTable(env);
        await ensureStockReservationTable(env);
        const idNum = Number(cleanPath.replace(/^\/api\/(dep_stock_daily|dep-stock-daily)\//, "").trim());
        if (!idNum) return jsonWithCors({ ok: false, success: false, message: "ID tidak valid." }, 400);
        const existing = await env.DB.prepare("SELECT id FROM dep_stock_daily WHERE id = ?").bind(idNum).first();
        if (!existing) return jsonWithCors({ ok: false, success: false, message: "Data tidak ditemukan." }, 404);
        await env.DB.prepare("DELETE FROM dep_stock_daily WHERE id = ?").bind(idNum).run();
        let realizationSync = null;
        try { realizationSync = await syncRealizationFromProgramDetail(env); } catch (_) {}
        return jsonWithCors({ ok: true, success: true, deletedId: idNum, realizationSync }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    if (cleanPath === "/api/stock/sync-realization" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok: false, success: false, message: "Unauthorized" }, 401);
        return jsonWithCors({ ok: true, success: true, ...(await syncRealizationFromProgramDetail(env)) }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, success: false, message: err.message }, 500);
      }
    }

    // ---------------------------------------------------------------------
    // ORG STRUCTURE & AUTH (CACHE 60 DETIK)
    // ---------------------------------------------------------------------
    if (url.pathname === "/api/sync/org-structure" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
        const { rows } = await request.json();
        if (!Array.isArray(rows) || rows.length === 0) return jsonWithCors({ success: true, synced: 0 });
        const stmt = env.DB.prepare(`
          INSERT INTO org_users
          (nik, amo, wh, chanel, nik_leader, leader, region, name, position, in_out, unit, whatsapp, login_date, device_registration, login_location, profile_url, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(nik) DO UPDATE SET
            amo = excluded.amo, wh = excluded.wh, chanel = excluded.chanel,
            nik_leader = excluded.nik_leader, leader = excluded.leader, region = excluded.region,
            name = excluded.name, position = excluded.position, in_out = excluded.in_out,
            unit = excluded.unit, whatsapp = excluded.whatsapp,
            login_date = COALESCE(NULLIF(excluded.login_date, ''), org_users.login_date),
            device_registration = COALESCE(NULLIF(excluded.device_registration, ''), org_users.device_registration),
            login_location = COALESCE(NULLIF(excluded.login_location, ''), org_users.login_location),
            profile_url = COALESCE(NULLIF(excluded.profile_url, ''), org_users.profile_url),
            updated_at = excluded.updated_at
        `);
        const now = new Date().toISOString();
        const batch = rows.map((r) => stmt.bind(
          String(r.nik || ""), String(r.amo || ""), String(r.wh || ""), String(r.chanel || ""),
          String(r.nik_leader || ""), String(r.leader || ""), String(r.region || ""),
          String(r.name_sr || r.name || ""), String(r.position || ""), String(r.in_out || ""),
          String(r.unit || ""), String(r.sr_whatsapp || r.whatsapp || ""), String(r.login_date || ""),
          String(r.device_registration || ""), String(r.login_location || ""), String(r.profile_url || ""), now
        ));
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
            const permRow = await env.DB.prepare("SELECT value FROM org_settings WHERE key = 'permissions_map'").first();
            if (permRow && permRow.value) permissions = JSON.parse(permRow.value);
          }
        } catch (_) {}
        return jsonWithCors({ success: true, source, users, permissions }, 200, getCacheHeader(url, 60));
      } catch (err) {
        return jsonWithCors({ success: false, source: "D1", users: [], error: err.message }, 500);
      }
    }

    if (url.pathname === "/api/org-structure/permissions") {
      try {
        if (!env || !env.DB) return jsonWithCors({ success: false, message: "Database D1 tidak tersedia." }, 500);
        if (request.method === "GET") {
          const row = await env.DB.prepare("SELECT value FROM org_settings WHERE key = 'permissions_map'").first();
          return jsonWithCors({ success: true, permissions: row && row.value ? JSON.parse(row.value) : {} }, 200);
        }
        if (request.method === "POST") {
          if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
          await env.DB.prepare(`CREATE TABLE IF NOT EXISTS org_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)`).run();
          const body = await request.json();
          const permissions = body && typeof body.permissions === "object" && body.permissions !== null ? body.permissions : {};
          await env.DB.prepare(`INSERT OR REPLACE INTO org_settings (key, value, updated_at) VALUES ('permissions_map', ?, ?)`).bind(JSON.stringify(permissions), new Date().toISOString()).run();
          return jsonWithCors({ success: true, message: "Hak akses tersimpan ke Cloudflare D1!" }, 200);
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
        if (!cleanPass) return jsonWithCors({ success: false, message: "NIK wajib diisi untuk verifikasi." });

        const { users: allUsers, source } = await getAllOrgUsers(request, env);
        const matched = allUsers.find((u) => {
          const uNik = String(u.nik || "").trim().toUpperCase();
          const uReg = String(u.region || "").trim().toUpperCase();
          const nikMatch = uNik && (uNik === cleanPass || (cleanNoZero !== "" && uNik.replace(/^0+/, "") === cleanNoZero));
          return nikMatch && (!cleanUser || uReg === cleanUser);
        });
        if (!matched) return jsonWithCors({ success: false, message: "Your credential is not valid." });

        const nowWita = new Date(Date.now() + 8 * 36e5);
        const todayStr = `${String(nowWita.getUTCDate()).padStart(2, "0")}/${String(nowWita.getUTCMonth() + 1).padStart(2, "0")}/${nowWita.getUTCFullYear()}`;
        const hasGps = lat !== null && lng !== null && lat !== "" && lng !== "" && !isNaN(Number(lat));
        const locStr = hasGps ? `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}` : matched.login_location || "GPS Belum Terkunci";
        const devStr = String(deviceId || matched.device_registration || "WEB-APP").substring(0, 7);

        try {
          await env.DB.prepare(`UPDATE org_users SET login_date = ?, device_registration = ?, login_location = ?, updated_at = CURRENT_TIMESTAMP WHERE nik = ?`)
            .bind(todayStr, devStr, locStr, matched.nik).run();
        } catch (_) {}

        matched.login_date = todayStr; matched.device_registration = devStr; matched.login_location = locStr;
        const pos = String(matched.position || "").trim().toUpperCase();
        const allSr = allUsers.filter((u) => {
          const p = String(u.position || "").trim().toUpperCase();
          return p === "SR-RT" || p === "SR-WS" || p === "SR-MO" || p === "SR" || p.startsWith("SR-");
        });

        let visibleSr = [], isSupervisorOrAbove = false;
        if (pos === "AREA MANAGER" || pos === "CHIEF ADMIN" || pos === "FMS") { isSupervisorOrAbove = true; visibleSr = allSr; }
        else if (pos === "HOD") { isSupervisorOrAbove = true; visibleSr = allSr.filter((sr) => String(sr.wh || "").toUpperCase() === String(matched.wh || "").toUpperCase()); }
        else if (pos === "SPV-WS" || pos === "SPV-RT") {
          isSupervisorOrAbove = true;
          visibleSr = allSr.filter((sr) =>
            (matched.nik && String(sr.nik_leader || "").toUpperCase() === String(matched.nik || "").toUpperCase()) ||
            (matched.name_sr && String(sr.leader || "").toUpperCase() === String(matched.name_sr || "").toUpperCase()) ||
            (matched.region && String(sr.leader || "").toUpperCase() === String(matched.region || "").toUpperCase())
          );
        } else {
          visibleSr = allSr.filter((sr) => String(sr.region || "").toUpperCase() === String(matched.region || "").toUpperCase());
        }

        const allowedRegions = Array.from(new Set(visibleSr.map((s) => String(s.region || "").toUpperCase()).filter(Boolean)));
        if (allowedRegions.length === 0 && matched.region) allowedRegions.push(String(matched.region).toUpperCase());

        const srPoints = isSupervisorOrAbove ? visibleSr.map((sr) => {
          let sLat = null, sLng = null;
          if (sr.login_location && sr.login_location.includes(",")) {
            const parts = sr.login_location.split(",");
            const pLat = parseFloat(parts[0].trim()), pLng = parseFloat(parts[1].trim());
            if (!isNaN(pLat) && !isNaN(pLng) && (pLat !== 0 || pLng !== 0)) { sLat = pLat; sLng = pLng; }
          }
          return {
            region: sr.region, name: sr.name_sr, nik: sr.nik, position: sr.position, wh: sr.wh, leader: sr.leader,
            unit: sr.unit || "MOTOR", profileUrl: sr.profile_url || "", loginDate: sr.login_date || "Belum Login",
            isLoggedIn: String(sr.login_date || "").startsWith(todayStr), lat: sLat, lng: sLng
          };
        }) : [];

        const orgUsers = allUsers.map((u) => ({
          amo: u.amo, nik: u.nik, name: u.name_sr || u.region, position: u.position, region: u.region, wh: u.wh,
          nikLeader: u.nik_leader, leader: u.leader, photoUrl: u.profile_url || "",
          loginDate: u.login_date || "", isLoggedIn: String(u.login_date || "").startsWith(todayStr)
        }));

        return jsonWithCors({
          success: true, message: `Verifikasi berhasil via ${source}!`,
          user: {
            amo: matched.amo || "-", wh: matched.wh || "-", position: matched.position || "-",
            region: String(matched.region || "").toUpperCase(), nik: matched.nik, name: matched.name_sr || matched.region,
            unit: matched.unit || "MOTOR", profileUrl: matched.profile_url || "",
            face_descriptor: matched.face_descriptor ? String(matched.face_descriptor) : "",
            whatsapp: matched.sr_whatsapp || "-", loginDate: todayStr, deviceId: devStr, loginLocation: locStr,
            isSupervisorOrAbove, allowedRegions
          },
          srPoints, orgUsers
        });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    if (url.pathname === "/api/update-location" && request.method === "POST") {
      try {
        const { region, lat, lng, deviceId } = await request.json();
        const cleanReg = String(region || "").trim().toUpperCase();
        if (!cleanReg || lat === null || lng === null || isNaN(Number(lat))) return jsonWithCors({ success: false });
        const nowWita = new Date(Date.now() + 8 * 36e5);
        const todayStr = `${String(nowWita.getUTCDate()).padStart(2, "0")}/${String(nowWita.getUTCMonth() + 1).padStart(2, "0")}/${nowWita.getUTCFullYear()}`;
        const locStr = `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
        const devStr = String(deviceId || "WEB-APP").substring(0, 7);
        if (env && env.DB) {
          try {
            await env.DB.prepare(`UPDATE org_users SET login_date = ?, device_registration = ?, login_location = ?, updated_at = CURRENT_TIMESTAMP WHERE UPPER(region) = ?`)
              .bind(todayStr, devStr, locStr, cleanReg).run();
          } catch (_) {}
        }
        return jsonWithCors({ success: true, loginLocation: locStr, loginDate: todayStr });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    if (url.pathname === "/api/org-structure/update" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
        const body = await request.json();
        const originalNik = String(body.originalNik || body.nik || "").trim();
        const newNik = String(body.nik || originalNik).trim();
        if (!originalNik) return jsonWithCors({ success: false, message: "NIK tidak boleh kosong." }, 400);
        await env.DB.prepare(`
          UPDATE org_users
          SET nik = ?, amo = ?, wh = ?, chanel = ?, nik_leader = ?, leader = ?,
              region = ?, name = ?, position = ?, in_out = ?, unit = ?, whatsapp = ?, updated_at = CURRENT_TIMESTAMP
          WHERE nik = ?
        `).bind(
          newNik, String(body.amo || "").trim(), String(body.wh || "").trim(), String(body.chanel || "").trim(),
          String(body.nik_leader || "").trim(), String(body.leader || "").trim(), String(body.region || "").trim(),
          String(body.name_sr || body.name || "").trim(), String(body.position || "").trim(), String(body.in_out || "").trim(),
          String(body.unit || "").trim(), String(body.sr_whatsapp || body.whatsapp || "").trim(), originalNik
        ).run();
        return jsonWithCors({ success: true, message: "Berhasil diperbarui di Cloudflare D1!" });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    if (url.pathname === "/api/org-structure/add" && request.method === "POST") {
      try {
        if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ success: false, message: "Unauthorized" }, 401);
        const body = await request.json();
        const nik = String(body.nik || "").trim();
        if (!nik) return jsonWithCors({ success: false, message: "NIK wajib diisi." }, 400);
        const existing = await env.DB.prepare("SELECT nik FROM org_users WHERE nik = ?").bind(nik).first();
        if (existing) return jsonWithCors({ success: false, message: `NIK ${nik} sudah terdaftar di database!` }, 409);
        const posUpper = String(body.position || "").trim().toUpperCase();
        const isSup = ["HOD", "SPV-WS", "SPV-RT", "AREA MANAGER", "CHIEF ADMIN", "FMS"].includes(posUpper) ? 1 : 0;
        await env.DB.prepare(`
          INSERT INTO org_users
          (nik, amo, wh, chanel, nik_leader, leader, region, name, position, in_out, unit, whatsapp, login_date, device_registration, login_location, profile_url, face_descriptor, allowed_regions, is_supervisor_or_above)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', '', NULL, NULL, ?, ?)
        `).bind(
          nik, String(body.amo || "").trim(), String(body.wh || "").trim(), String(body.chanel || "").trim(),
          String(body.nik_leader || "").trim(), String(body.leader || "").trim(), String(body.region || "").trim(),
          String(body.name_sr || body.name || "").trim(), String(body.position || "").trim(), String(body.in_out || "").trim(),
          String(body.unit || "").trim(), String(body.sr_whatsapp || body.whatsapp || "").trim(),
          String(body.region || "").trim(), isSup
        ).run();
        return jsonWithCors({ success: true, message: "User baru berhasil ditambahkan ke Cloudflare D1!" });
      } catch (err) {
        return jsonWithCors({ success: false, message: err.message }, 500);
      }
    }

    // ---------------------------------------------------------------------
    // STUDIO CONFIG
    // ---------------------------------------------------------------------
    if (url.pathname === "/api/studio-config" && request.method === "GET") {
      try {
        const row = await env.DB.prepare("SELECT config_json, updated_by, updated_at FROM studio_config WHERE config_key = ?").bind("qmaps_studio_state_v4").first();
        return jsonWithCors({ ok: true, config: row ? JSON.parse(row.config_json) : null, updatedBy: row?.updated_by || null, updatedAt: row?.updated_at || null }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, error: err.message }, 500);
      }
    }

    if (url.pathname === "/api/studio-config" && request.method === "POST") {
      try {
        const body = await request.json();
        const nik = String(body.nik || "").trim();
        if (nik !== "20210005") return jsonWithCors({ ok: false, error: "Akses ditolak: hanya NIK 20210005." }, 403);
        await env.DB.prepare(`
          INSERT INTO studio_config (config_key, config_json, updated_by, updated_at)
          VALUES (?, ?, ?, datetime('now'))
          ON CONFLICT(config_key) DO UPDATE SET
            config_json = excluded.config_json, updated_by = excluded.updated_by, updated_at = datetime('now')
        `).bind("qmaps_studio_state_v4", JSON.stringify(body.config || {}), nik).run();
        return jsonWithCors({ ok: true, savedAt: new Date().toISOString() }, 200);
      } catch (err) {
        return jsonWithCors({ ok: false, error: err.message }, 500);
      }
    }

    if (env && env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not Found", { status: 404 });
  }
};