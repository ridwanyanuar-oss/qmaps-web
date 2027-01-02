export const SALES_DETAIL_HEADERS = ["No","Org. Code","Org. Name","From W/H","Ws. Name","Region","Sales Man","Sales Man Name","Sales Date","Sales Time","Customer Code","Customer Name","Channel(High)","Channel(Mid)","Channel(Low)","Prod. Code","Batch No.","Prod. Name","Virtual Customer","Virtual Customer Name","Remark","Sales Qty.","Sales Price"];
export const CORS_HEADERS = { "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Methods":"GET, POST, PUT, DELETE, OPTIONS", "Access-Control-Allow-Headers":"Content-Type, Authorization, X-Token" };

export const jsonWithCors = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers:{ ...CORS_HEADERS, "Content-Type":"application/json", ...extra } });
export const getCacheHeader = (url, sec = 60) => ({ "Cache-Control":(url?.searchParams?.has("_t") || url?.searchParams?.get("refresh") === "1") ? "no-store" : `public, max-age=${sec}` });
export const isAuthorizedAdmin = (req, env) => (req.headers.get("Authorization") || "").trim() === `Bearer ${env?.ADMIN_API_TOKEN ? String(env.ADMIN_API_TOKEN).trim() : "QMAPS_SYNC_2027"}`;
export const normKey = v => String(v || "").trim().toUpperCase();
export const normalizeKeyName = k => String(k || "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const parseTargetsJson = v => { try { return typeof v === "string" ? JSON.parse(v || "{}") : (v && typeof v === "object" ? v : {}); } catch { return {}; } };

export const cleanProfileUrl = raw => {
  const s = String(raw ?? "").trim();
  if (!s || /^https?:\/\/lh3\.googleusercontent\.com\/d\/?$/i.test(s)) return "";
  const m = s.match(/\/d\/([a-zA-Z0-9_-]+)/) || s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return m ? `https://lh3.googleusercontent.com/d/${m[1]}` : s;
};

export const toSalesNumber = v => {
  if (v === undefined || v === null || v === "") return 0;
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const n = Number(String(v).trim().replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export const getCurrentYmWita = () => { const d = new Date(Date.now() + 8 * 3600 * 1e3); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };
export const getCutoffYmWita = (keep = 4) => { const n = new Date(Date.now() + 8 * 3600 * 1e3), d = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - Math.max(keep - 1, 0), 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };

export const toDirectDriveDownloadUrl = raw => {
  const s = String(raw || "").trim();
  if (!/drive\.google\.com/i.test(s)) return s;
  const id = (s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || s.match(/[?&]id=([a-zA-Z0-9_-]+)/) || [])[1] || "";
  return id ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}` : s;
};

export function normSalesDate(val) {
  const s = String(val || "").trim().split(" ")[0];
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) { const iso = `${m[1]}-${m[2].padStart(2,"0")}-${m[3].padStart(2,"0")}`; return { iso, ym:iso.slice(0,7) }; }
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) { const iso = `${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`; return { iso, ym:iso.slice(0,7) }; }
  return { iso:s, ym:s.slice(0,7) };
}

export function getIsoWeekFromDate(ds) {
  const m = normSalesDate(ds).iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return String(Math.ceil((((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1) / 7));
}

export const normalizeSalesRowObj = raw => Array.isArray(raw) ? Object.fromEntries(SALES_DETAIL_HEADERS.map((h, i) => [h, raw[i] ?? ""])) : (raw && typeof raw === "object" ? raw : {});
export const buildNormalizedKeyMap = obj => { const m = {}; for (const k of Object.keys(obj || {})) { const nk = normalizeKeyName(k); if (nk && m[nk] === undefined) m[nk] = obj[k]; } return m; };
export const pickSalesField = (o, nm, cands, fb = "") => { for (const k of cands) { if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k]; const nk = normalizeKeyName(k); if (nm[nk] !== undefined && nm[nk] !== null && nm[nk] !== "") return nm[nk]; } return fb; };

export const mapProductRowToQmaps = r => ({
  "Prod. Code":r.prod_code||"", "Prod. Name":r.prod_name||"", "Pack/ Box":r.pack_box||"",
  "Stick":r.stick||"", "FACTORY":r.factory||"", "FAM":r.fam||"",
  "Prod. Status":r.prod_status||"Existing", "Brand Status":r.brand_status||"Active", "Brand Focus":r.brand_focus||"MEDIUM"
});