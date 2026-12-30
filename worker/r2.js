
import { getCutoffYmWita } from "./utils.js";
import { ensureCmEcTable, ensureSalesDetailTable } from "./db.js";

export async function archiveTableMonthToR2(env, table, prefix, ym, deleteAfter = false) {
  if (!env?.ARCHIVE_BUCKET) return { ok:false, skipped:"Binding R2 (env.ARCHIVE_BUCKET) belum terhubung." };
  const targetYm = String(ym || "").trim();
  if (!/^\d{4}-\d{2}$/.test(targetYm)) return { ok:false, message:"Parameter ym wajib format YYYY-MM." };
  const totalRows = Number((await env.DB.prepare(`SELECT COUNT(*) AS total FROM ${table} WHERE sales_ym = ?`).bind(targetYm).first())?.total || 0);
  if (!totalRows) return { ok:true, ym:targetYm, archived:false, totalRows:0, message:"Tidak ada data di D1 untuk bulan ini." };
  const allRows = [];
  for (let off = 0; off < totalRows; off += 5000) {
    const { results } = await env.DB.prepare(`SELECT * FROM ${table} WHERE sales_ym = ? ORDER BY id ASC LIMIT 5000 OFFSET ?`).bind(targetYm, off).all();
    if (!results?.length) break;
    allRows.push(...results);
  }
  if (allRows.length !== totalRows) return { ok:false, ym:targetYm, message:`Jumlah baris tidak cocok (${allRows.length} vs ${totalRows}).` };
  const r2Key = `${prefix}/${targetYm}.json`;
  await env.ARCHIVE_BUCKET.put(
    r2Key,
    JSON.stringify({ ym:targetYm, archivedAt:new Date().toISOString(), rowCount:allRows.length, rows:allRows }),
    { httpMetadata:{ contentType:"application/json" } }
  );
  let deletedFromD1 = 0;
  if (deleteAfter) deletedFromD1 = Number((await env.DB.prepare(`DELETE FROM ${table} WHERE sales_ym = ?`).bind(targetYm).run())?.meta?.changes || 0);
  return { ok:true, ym:targetYm, archived:true, r2Key, archivedRows:allRows.length, deletedFromD1 };
}

export async function archiveOneOldMonthToR2(env, table, prefix, keep = 4) {
  if (!env?.ARCHIVE_BUCKET) return { ok:false, skipped:"Binding R2 (env.ARCHIVE_BUCKET) belum terhubung." };
  const cutoffYm = getCutoffYmWita(keep);
  const oldRow = await env.DB.prepare(`SELECT sales_ym FROM ${table} WHERE sales_ym >= '2000-01' AND sales_ym < ? ORDER BY sales_ym ASC LIMIT 1`).bind(cutoffYm).first();
  const targetYm = String(oldRow?.sales_ym || "").trim();
  if (!targetYm) return { ok:true, cutoffYm, archived:false, message:"Tidak ada bulan lama yang perlu dipindah." };
  return { cutoffYm, ...await archiveTableMonthToR2(env, table, prefix, targetYm, true) };
}

export const archiveSalesMonthToR2 = async (env, ym, del = false) => { await ensureSalesDetailTable(env); return archiveTableMonthToR2(env, "sales_detail", "archives/sales_detail", ym, del); };
export const archiveOneOldSalesMonthToR2 = async (env, keep = 4) => { await ensureSalesDetailTable(env); return archiveOneOldMonthToR2(env, "sales_detail", "archives/sales_detail", keep); };
export const archiveCmEcMonthToR2 = async (env, ym, del = false) => { await ensureCmEcTable(env); return archiveTableMonthToR2(env, "cm_ec", "archives/cm_ec", ym, del); };
export const archiveOneOldCmEcMonthToR2 = async (env, keep = 1) => { await ensureCmEcTable(env); return archiveOneOldMonthToR2(env, "cm_ec", "archives/cm_ec", keep); };
