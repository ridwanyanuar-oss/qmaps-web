// =========================================================================
// Q-MAPS MASTER STUDIO: KUMPULAN FORMULA SQL CLOUDFLARE D1 (LENGKAP)
// File: qmaps/js/d1-formula-panel.js
// =========================================================================
(function () {
  if (window.__QMAPS_D1_FORMULA_PANEL_LOADED__) return;
  window.__QMAPS_D1_FORMULA_PANEL_LOADED__ = true;

  const STORAGE_KEY = 'qmaps_d1_sql_formulas_v2';

  const DEFAULT_FORMULAS = [
    // === UMUM & DIAGNOSTIK ===
    {
      id: 'def_tables',
      group: 'Umum',
      title: 'Daftar Semua Tabel D1',
      sql: `SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name ASC;`
    },
    {
      id: 'def_counts',
      group: 'Umum',
      title: 'Cek Jumlah Baris Semua Tabel Utama',
      sql: `SELECT 'customers' AS tabel, COUNT(*) AS total FROM customers
UNION ALL SELECT 'program_detail', COUNT(*) FROM program_detail
UNION ALL SELECT 'product_detail', COUNT(*) FROM product_detail
UNION ALL SELECT 'org_users', COUNT(*) FROM org_users
UNION ALL SELECT 'org_settings', COUNT(*) FROM org_settings
UNION ALL SELECT 'studio_config', COUNT(*) FROM studio_config;`
    },
    {
      id: 'def_schema_prog',
      group: 'Umum',
      title: 'Cek Struktur Kolom program_detail',
      sql: `PRAGMA table_info(program_detail);`
    },

    // === PROGRAM DETAIL ===
    {
      id: 'def_prog_recent',
      group: 'program_detail',
      title: 'Lihat 50 Data Terbaru program_detail',
      sql: `SELECT uniq_id, tanggal, amo, wh, reg, salesman, program, reward, cust_id, cust_name
FROM program_detail
WHERE uniq_id != '__META_HEADERS__'
ORDER BY tanggal DESC
LIMIT 50;`
    },
    {
      id: 'def_prog_check_nyasar',
      group: 'program_detail',
      title: 'Cek Data Nyasar (Kode 910512)',
      sql: `SELECT COUNT(*) AS total_nyasar
FROM program_detail
WHERE uniq_id != '__META_HEADERS__'
  AND json_extract(raw_json, '$[1]') = '910512';`
    },
    {
      id: 'def_prog_check_format',
      group: 'program_detail',
      title: 'Cek Format Tanggal Tidak Valid (Tanpa /)',
      sql: `SELECT json_extract(raw_json, '$[1]') AS col_tanggal, COUNT(*) AS jumlah
FROM program_detail
WHERE uniq_id != '__META_HEADERS__'
  AND json_extract(raw_json, '$[1]') NOT LIKE '%/%'
GROUP BY col_tanggal
ORDER BY jumlah DESC
LIMIT 20;`
    },
    {
      id: 'def_prog_del_910512',
      group: 'program_detail',
      title: 'Hapus Data Nyasar (Kode 910512)',
      sql: `DELETE FROM program_detail
WHERE uniq_id != '__META_HEADERS__'
  AND json_extract(raw_json, '$[1]') = '910512';`
    },
    {
      id: 'def_prog_rekap_wh',
      group: 'program_detail',
      title: 'Rekap Baris program_detail per WH & Program',
      sql: `SELECT wh, program, COUNT(*) AS total_row
FROM program_detail
WHERE uniq_id != '__META_HEADERS__'
GROUP BY wh, program
ORDER BY wh ASC, total_row DESC;`
    },

    // === PRODUCT DETAIL ===
    {
      id: 'def_prod_all',
      group: 'product_detail',
      title: 'Lihat Semua Produk (product_detail)',
      sql: `SELECT prod_code, prod_name, pack_box, stick, factory, fam, prod_status, brand_status, brand_focus
FROM product_detail
ORDER BY rowid ASC;`
    },
    {
      id: 'def_prod_by_fac',
      group: 'product_detail',
      title: 'Rekap Jumlah SKU per FACTORY & FAM',
      sql: `SELECT factory, fam, COUNT(*) AS total_sku
FROM product_detail
GROUP BY factory, fam
ORDER BY factory ASC, total_sku DESC;`
    },

    // === CUSTOMERS ===
    {
      id: 'def_cust_by_wh',
      group: 'customers',
      title: 'Rekap Jumlah Outlet per WH',
      sql: `SELECT wh, COUNT(*) AS total_outlet
FROM customers
WHERE id != '__META_HEADERS__'
GROUP BY wh
ORDER BY total_outlet DESC;`
    },
    {
      id: 'def_cust_status',
      group: 'customers',
      title: 'Rekap Outlet berdasarkan Outlet Status',
      sql: `SELECT outlet_status, COUNT(*) AS total
FROM customers
WHERE id != '__META_HEADERS__'
GROUP BY outlet_status
ORDER BY total DESC;`
    },

    // === ORG USERS & CONFIG ===
    {
      id: 'def_org_pos',
      group: 'org_users',
      title: 'Rekap User per Position',
      sql: `SELECT position, COUNT(*) AS total_user
FROM org_users
GROUP BY position
ORDER BY total_user DESC;`
    },
    {
      id: 'def_org_all',
      group: 'org_users',
      title: 'Lihat Daftar User & Login Terakhir',
      sql: `SELECT nik, name, position, amo, wh, region, login_date, login_location
FROM org_users
ORDER BY wh ASC, position ASC, nik ASC;`
    },
    {
      id: 'def_settings_view',
      group: 'Config',
      title: 'Lihat Isi org_settings',
      sql: `SELECT key, updated_at, LENGTH(value) AS ukuran_byte
FROM org_settings;`
    },
    {
      id: 'def_studio_view',
      group: 'Config',
      title: 'Lihat Isi studio_config',
      sql: `SELECT config_key, updated_by, updated_at, LENGTH(config_json) AS ukuran_byte
FROM studio_config;`
    }
  ];

  let activeGroupFilter = 'ALL';
  let editingFormulaId = null;

  function escapeHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadCustomFormulas() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveCustomFormulas(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  function getAllFormulas() {
    return [...loadCustomFormulas(), ...DEFAULT_FORMULAS];
  }

  function findSqlTextarea() {
    const all = Array.from(document.querySelectorAll('textarea'));
    return all.find(t => {
      const val = (t.value || '').toUpperCase();
      const ph = (t.placeholder || '').toLowerCase();
      return val.includes('SELECT') || val.includes('PRAGMA') || val.includes('DELETE') || ph.includes('sql');
    }) || all[0] || null;
  }

  function notify(msg, type = 'info') {
    if (typeof window.showToast === 'function') {
      window.showToast(msg, type);
    } else {
      alert(msg);
    }
  }

  function ensureFormulaModal() {
    if (document.getElementById('d1FormulaModal')) return;
    const modal = document.createElement('div');
    modal.id = 'd1FormulaModal';
    modal.className = 'hidden fixed inset-0 z-[220] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4';
    modal.onclick = () => window.closeD1FormulaModal();
    modal.innerHTML = `
      <div onclick="event.stopPropagation()" class="w-full max-w-4xl max-h-[88vh] bg-white border border-slate-300 rounded-md shadow-2xl flex flex-col overflow-hidden text-[12px]">
        <!-- Header -->
        <div class="px-4 py-2.5 bg-[#0F172A] text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="font-extrabold flex items-center gap-2">
            <span>⚡</span>
            <span>Kumpulan Formula SQL Cloudflare D1</span>
            <span id="d1FormulaCountBadge" class="px-2 py-0.5 text-[10px] rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">0</span>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="window.exportD1FormulasJson()"
              class="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white text-[10.5px] font-bold rounded cursor-pointer">
              Export JSON
            </button>
            <label class="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white text-[10.5px] font-bold rounded cursor-pointer">
              Import JSON
              <input type="file" accept="application/json" onchange="window.importD1FormulasJson(event)" class="hidden" />
            </label>
            <button type="button" onclick="window.closeD1FormulaModal()"
              class="w-6 h-6 rounded bg-white/10 hover:bg-rose-500 text-white font-bold cursor-pointer">
              ✕
            </button>
          </div>
        </div>

        <!-- Toolbar Search & Add -->
        <div class="p-3 bg-slate-50 border-b border-slate-200 flex flex-col gap-2 shrink-0">
          <div class="flex flex-wrap gap-2">
            <input type="text" id="d1FormulaSearch" oninput="window.renderD1FormulaList()"
              placeholder="Cari judul, kategori, atau isi SQL..."
              class="flex-1 min-w-[180px] px-2.5 py-1.5 bg-white border border-slate-300 rounded text-[11px] focus:outline-none focus:border-blue-500" />
            <button type="button" onclick="window.openD1AddFormulaForm()"
              class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded text-[11px] cursor-pointer">
              + Simpan Formula Baru
            </button>
          </div>

          <!-- Filter Kategori -->
          <div id="d1FormulaGroupTabs" class="flex flex-wrap gap-1.5"></div>

          <!-- Form Tambah / Edit -->
          <div id="d1AddFormulaBox" class="hidden p-2.5 bg-white border border-emerald-300 rounded flex-col gap-2">
            <div class="text-[11px] font-extrabold text-emerald-800" id="d1FormBoxTitle">Tambah Formula SQL Baru</div>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
              <input type="text" id="d1NewFormulaTitle" placeholder="Judul formula (mis: Cek Duplikat Cust)"
                class="md:col-span-2 px-2 py-1 border border-slate-300 rounded text-[11px]" />
              <input type="text" id="d1NewFormulaGroup" placeholder="Kategori (mis: program_detail)"
                class="px-2 py-1 border border-slate-300 rounded text-[11px]" />
            </div>
            <textarea id="d1NewFormulaSql" rows="4" placeholder="Tempel query SQL di sini..."
              class="w-full p-2 bg-[#0F172A] text-emerald-300 font-mono text-[11px] rounded"></textarea>
            <div class="flex justify-end gap-2">
              <button type="button" onclick="window.closeD1AddFormulaForm()"
                class="px-2.5 py-1 bg-slate-200 text-slate-700 rounded text-[11px] font-bold cursor-pointer">
                Batal
              </button>
              <button type="button" onclick="window.saveD1Formula()"
                class="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-bold cursor-pointer">
                Simpan Formula
              </button>
            </div>
          </div>
        </div>

        <!-- Daftar Formula -->
        <div id="d1FormulaList" class="flex-1 overflow-y-auto p-3 space-y-2 bg-white"></div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  window.openD1FormulaModal = function () {
    ensureFormulaModal();
    window.renderD1FormulaList();
    const m = document.getElementById('d1FormulaModal');
    if (m) {
      m.classList.remove('hidden');
      m.classList.add('flex');
    }
  };

  window.closeD1FormulaModal = function () {
    const m = document.getElementById('d1FormulaModal');
    if (m) {
      m.classList.add('hidden');
      m.classList.remove('flex');
    }
  };

  window.setD1FormulaGroup = function (group) {
    activeGroupFilter = group || 'ALL';
    window.renderD1FormulaList();
  };

  window.openD1AddFormulaForm = function (id = null) {
    const box = document.getElementById('d1AddFormulaBox');
    const titleHeader = document.getElementById('d1FormBoxTitle');
    const titleEl = document.getElementById('d1NewFormulaTitle');
    const groupEl = document.getElementById('d1NewFormulaGroup');
    const sqlEl = document.getElementById('d1NewFormulaSql');
    if (!box || !titleEl || !groupEl || !sqlEl) return;

    editingFormulaId = id;
    if (id) {
      const target = loadCustomFormulas().find(f => f.id === id);
      if (!target) return;
      titleHeader.textContent = 'Edit Formula SQL Kustom';
      titleEl.value = target.title;
      groupEl.value = target.group;
      sqlEl.value = target.sql;
    } else {
      titleHeader.textContent = 'Tambah Formula SQL Baru';
      const editor = findSqlTextarea();
      titleEl.value = '';
      groupEl.value = activeGroupFilter !== 'ALL' ? activeGroupFilter : 'Kustom';
      sqlEl.value = editor ? editor.value.trim() : '';
    }

    box.classList.remove('hidden');
    box.classList.add('flex');
    titleEl.focus();
  };

  window.closeD1AddFormulaForm = function () {
    editingFormulaId = null;
    const box = document.getElementById('d1AddFormulaBox');
    if (box) {
      box.classList.add('hidden');
      box.classList.remove('flex');
    }
  };

  window.saveD1Formula = function () {
    const title = (document.getElementById('d1NewFormulaTitle')?.value || '').trim();
    const group = (document.getElementById('d1NewFormulaGroup')?.value || 'Kustom').trim();
    const sql = (document.getElementById('d1NewFormulaSql')?.value || '').trim();
    if (!title || !sql) {
      notify('Judul dan query SQL wajib diisi.', 'warning');
      return;
    }

    const list = loadCustomFormulas();
    if (editingFormulaId) {
      const idx = list.findIndex(f => f.id === editingFormulaId);
      if (idx >= 0) {
        list[idx] = { ...list[idx], title, group, sql, updatedAt: new Date().toISOString() };
      }
      notify('Formula berhasil diperbarui!', 'success');
    } else {
      list.unshift({
        id: `custom_${Date.now()}`,
        group,
        title,
        sql,
        isCustom: true,
        createdAt: new Date().toISOString()
      });
      notify('Formula baru berhasil ditambahkan!', 'success');
    }

    saveCustomFormulas(list);
    window.closeD1AddFormulaForm();
    window.renderD1FormulaList();
  };

  window.deleteD1Formula = function (id) {
    if (!confirm('Hapus formula kustom ini?')) return;
    const next = loadCustomFormulas().filter(f => f.id !== id);
    saveCustomFormulas(next);
    window.renderD1FormulaList();
    notify('Formula kustom dihapus.', 'info');
  };

  window.useD1Formula = function (id) {
    const found = getAllFormulas().find(f => f.id === id);
    if (!found) return;
    const editor = findSqlTextarea();
    if (editor) {
      editor.value = found.sql;
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      editor.focus();
      notify(`Formula "${found.title}" siap dijalankan.`, 'success');
    }
    window.closeD1FormulaModal();
  };

  window.copyD1Formula = async function (id) {
    const found = getAllFormulas().find(f => f.id === id);
    if (!found) return;
    try {
      await navigator.clipboard.writeText(found.sql);
      notify('SQL berhasil disalin ke clipboard.', 'success');
    } catch (_) {
      notify('Gagal menyalin otomatis. Silakan pakai tombol "Pakai".', 'warning');
    }
  };

  window.exportD1FormulasJson = function () {
    const custom = loadCustomFormulas();
    const blob = new Blob([JSON.stringify(custom, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qmaps_d1_formulas_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  window.importD1FormulasJson = function (event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result || '[]'));
        if (!Array.isArray(imported)) throw new Error('Format JSON harus berupa array.');
        const valid = imported
          .filter(x => x && x.title && x.sql)
          .map(x => ({
            id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            group: String(x.group || 'Kustom').trim(),
            title: String(x.title).trim(),
            sql: String(x.sql).trim(),
            isCustom: true
          }));
        saveCustomFormulas([...valid, ...loadCustomFormulas()]);
        window.renderD1FormulaList();
        notify(`Berhasil mengimpor ${valid.length} formula.`, 'success');
      } catch (err) {
        notify('Gagal import JSON: ' + err.message, 'error');
      } finally {
        event.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  window.renderD1FormulaList = function () {
    const listEl = document.getElementById('d1FormulaList');
    const tabsEl = document.getElementById('d1FormulaGroupTabs');
    const badgeEl = document.getElementById('d1FormulaCountBadge');
    if (!listEl) return;

    const all = getAllFormulas();
    if (badgeEl) badgeEl.textContent = `${all.length} formula`;

    // Render tab kategori
    const groups = ['ALL', ...Array.from(new Set(all.map(f => f.group)))];
    if (!groups.includes(activeGroupFilter)) activeGroupFilter = 'ALL';
    if (tabsEl) {
      tabsEl.innerHTML = groups.map(g => {
        const active = g === activeGroupFilter;
        const cls = active
          ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
          : 'bg-white text-slate-700 border-slate-300 hover:bg-blue-50';
        return `<button type="button" onclick="window.setD1FormulaGroup('${escapeHtml(g)}')"
          class="px-2 py-0.5 text-[10.5px] font-bold border rounded cursor-pointer ${cls}">${escapeHtml(g)}</button>`;
      }).join('');
    }

    const q = (document.getElementById('d1FormulaSearch')?.value || '').trim().toLowerCase();
    const filtered = all.filter(f => {
      const groupOk = activeGroupFilter === 'ALL' || f.group === activeGroupFilter;
      const queryOk = !q ||
        f.title.toLowerCase().includes(q) ||
        f.group.toLowerCase().includes(q) ||
        f.sql.toLowerCase().includes(q);
      return groupOk && queryOk;
    });

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="py-8 text-center text-slate-400">Tidak ada formula yang cocok.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(f => `
      <div class="p-2.5 border border-slate-200 rounded hover:border-blue-400 bg-slate-50/60 flex flex-col gap-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="px-1.5 py-0.5 text-[10px] font-bold rounded bg-blue-100 text-blue-800 shrink-0">${escapeHtml(f.group)}</span>
            <span class="font-bold text-slate-800 truncate">${escapeHtml(f.title)}</span>
            ${f.isCustom ? `<span class="px-1.5 py-0.5 text-[9.5px] font-bold rounded bg-emerald-100 text-emerald-700">Kustom</span>` : ''}
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" onclick="window.useD1Formula('${escapeHtml(f.id)}')"
              class="px-2.5 py-1 bg-[#0F766E] hover:bg-teal-800 text-white text-[10px] font-bold rounded cursor-pointer">
              Pakai
            </button>
            <button type="button" onclick="window.copyD1Formula('${escapeHtml(f.id)}')"
              class="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded cursor-pointer">
              Salin
            </button>
            ${f.isCustom ? `
              <button type="button" onclick="window.openD1AddFormulaForm('${escapeHtml(f.id)}')"
                class="px-2 py-1 bg-amber-100 hover:bg-amber-500 hover:text-white text-amber-800 text-[10px] font-bold rounded cursor-pointer">
                Edit
              </button>
              <button type="button" onclick="window.deleteD1Formula('${escapeHtml(f.id)}')"
                class="px-2 py-1 bg-rose-100 hover:bg-rose-600 hover:text-white text-rose-700 text-[10px] font-bold rounded cursor-pointer">
                Hapus
              </button>
            ` : ''}
          </div>
        </div>
        <pre class="p-2 bg-[#0F172A] text-emerald-300 font-mono text-[10.5px] rounded overflow-x-auto whitespace-pre-wrap">${escapeHtml(f.sql)}</pre>
      </div>
    `).join('');
  };

  function injectFormulaButton() {
    if (document.getElementById('d1FormulaBtn')) return;
    const buttons = Array.from(document.querySelectorAll('button'));
    const listTablesBtn = buttons.find(b => (b.textContent || '').trim() === 'List Tables');
    if (!listTablesBtn || !listTablesBtn.parentNode) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'd1FormulaBtn';
    btn.onclick = () => window.openD1FormulaModal();
    btn.className = 'px-3 py-1.5 bg-white hover:bg-blue-50 text-[#1E3A5F] border border-blue-400 text-[12px] font-bold rounded cursor-pointer shadow-xs transition-colors';
    btn.textContent = '⚡ Formula SQL';
    listTablesBtn.insertAdjacentElement('afterend', btn);
  }

  const observer = new MutationObserver(injectFormulaButton);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  injectFormulaButton();
})();