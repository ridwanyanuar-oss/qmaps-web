import { CORS_HEADERS, jsonWithCors } from "./utils.js";
import { handleProxyPdf } from "./routes/proxy_pdf.js";
import { handleCfProxy } from "./routes/cf_proxy.js";
import { handleCmEc } from "./routes/cm_ec.js";
import { handleSalesDetail } from "./routes/sales_detail.js";
import { handleDepStockStatus } from "./routes/dep_stock_status.js";
import { handleDepStockWeekly } from "./routes/dep_stock_weekly.js";
import { handleDepStockDaily } from "./routes/dep_stock_daily.js";
import { handleDepStockMutation } from "./routes/dep_stock_mutation.js";
import { handleStockReservation } from "./routes/stock_reservation.js";
import { handleProgramDetail } from "./routes/program_detail.js";
import { handleProductDetail } from "./routes/product_detail.js";
import { handleCustDetail } from "./routes/cust_detail.js";
import { handleOplanTargets } from "./routes/oplan_targets.js";
import { handleRerouteProjects } from "./routes/reroute_projects.js";
import { handleOrgUsers } from "./routes/org_users.js";
import { handleAuthLocation } from "./routes/auth_location.js";
import { handleStudioConfig } from "./routes/studio_config.js";

const ROUTES = [
  handleProxyPdf, handleDepStockStatus, handleCmEc, handleDepStockMutation,
  handleCustDetail, handleOplanTargets, handleRerouteProjects, handleProductDetail,
  handleCfProxy, handleOrgUsers, handleSalesDetail, handleProgramDetail,
  handleStockReservation, handleDepStockWeekly, handleDepStockDaily,
  handleAuthLocation, handleStudioConfig
];

export default {
  async fetch(request, env) {
    const url = new URL(request.url), p = url.pathname.replace(/\/+$/, "") || "/", m = request.method;
    if (m === "OPTIONS" && p.startsWith("/api/")) return new Response(null, { status: 204, headers: CORS_HEADERS });
    try {
      for (const handler of ROUTES) {
        const res = await handler(request, env, url, p, m);
        if (res) return res;
      }
      return env?.ASSETS ? env.ASSETS.fetch(request) : new Response("Not Found", { status: 404 });
    } catch (e) {
      return p.startsWith("/api/")
        ? jsonWithCors({ success: false, message: e?.message || "Internal Server Error" }, 500)
        : new Response("Internal Server Error", { status: 500 });
    }
  }
};