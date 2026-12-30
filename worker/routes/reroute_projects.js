
import { jsonWithCors, isAuthorizedAdmin } from "../utils.js";
import { ensureRerouteProjectsTable } from "../db.js";

export async function handleRerouteProjects(request, env, url, p, m) {
  const isRerouteApi = p === "/api/reroute_projects" || p === "/api/reroute-projects";
  const isRerouteItem = p.startsWith("/api/reroute_projects/") || p.startsWith("/api/reroute-projects/");

  if (isRerouteApi && m === "GET") {
    try {
      await ensureRerouteProjectsTable(env);
      const { results } = await env.DB.prepare(`SELECT id,project_name,filters_json,notes,row_count,created_by,created_at,updated_at FROM reroute_projects ORDER BY updated_at DESC, id DESC`).all();
      return jsonWithCors({ ok:true, success:true, projects:results||[] });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if (isRerouteApi && m === "POST") {
    try {
      if (!isAuthorizedAdmin(request, env)) return jsonWithCors({ ok:false, success:false, message:"Unauthorized" }, 401);
      await ensureRerouteProjectsTable(env);
      const b = await request.json(), name = String(b.project_name || "").trim();
      if (!name) return jsonWithCors({ ok:false, success:false, message:"Nama Project wajib diisi." }, 400);
      if (await env.DB.prepare("SELECT id FROM reroute_projects WHERE UPPER(TRIM(project_name))=UPPER(TRIM(?)) LIMIT 1").bind(name).first()) return jsonWithCors({ ok:false, success:false, message:`Nama Project "${name}" sudah ada.` }, 409);
      const rows = Array.isArray(b.rows) ? b.rows : [];
      const res = await env.DB.prepare(`INSERT INTO reroute_projects (project_name,filters_json,notes,row_count,rows_json,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,datetime('now'),datetime('now'))`).bind(name, JSON.stringify(b.filters||{}), String(b.notes||"").trim(), rows.length, JSON.stringify(rows), String(b.created_by||"").trim()).run();
      return jsonWithCors({ ok:true, success:true, id:res.meta?.last_row_id||null, project_name:name, row_count:rows.length });
    } catch (e) { return jsonWithCors({ ok:false, success:false, message:e.message }, 500); }
  }

  if (isRerouteItem) {
    try {
      await ensureRerouteProjectsTable(env);
      const idNum = Number(p.replace(/^\/api\/(reroute_projects|reroute-projects)\//, "").trim());
      if (!idNum) return jsonWithCors({ ok:false, success:false, message:"ID tidak valid." }, 400);
      const ex = await env.DB.prepare("SELECT * FROM reroute_projects WHERE id=?").bind(idNum).first();
      if (!ex) return jsonWithCors({ ok:false, success:false, message:"Project tidak ditemukan." }, 404);
      if (m === "GET") {
        let rows = [], filters = {};
        try { rows = JSON.parse(ex.rows_json || "[]"); } catch (_) {}
        try { filters = JSON.parse(ex.filters_json || "{}"); } catch (_) {}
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

  return null;
}
