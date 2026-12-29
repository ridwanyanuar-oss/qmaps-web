// =========================================================================
// QMAPS MODULE: PRODUCT MNT. (qmaps-server REAL-TIME MULTI-USER)
// File: qmaps/js/product-mnt-view.js
// =========================================================================
(function () {
  window.__QMAPS_PRODUCT_MNT_LOADED__ = true;
  const API_BASE = '/api/product_detail';
  const DEFAULT_COLUMNS = ['Prod. Code','Prod. Name','Pack/ Box','Stick','FACTORY','FAM'];
  const PROD_STATUS_OPTIONS = ['Existing','NPL'];
  const BRAND_STATUS_OPTIONS = ['Active','Non Active'];
  const BRAND_FOCUS_OPTIONS = ['High','Mid','Low'];
  const FOCUS_RANK = { High:0, Mid:1, Low:2 };
  const PROD_STATUS_RANK = { NPL:0, EXISTING:1 };

  let rows = [], baseColumns = [...DEFAULT_COLUMNS], isSectionMounted = false, editingRowIndex = null, initialFormSnapshot = '';

  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const normKey = v => String(v || '').trim().toUpperCase();
  const normFocus = v => { const u = normKey(v); return u === 'HIGH' ? 'High' : u === 'LOW' ? 'Low' : 'Mid'; };
  const getDisplayHeader = col => { const k = normKey(col); return k === 'FACTORY' ? 'Proper Factory' : k === 'FAM' ? 'Brand Fam' : col; };
  const notify = (msg, type = 'info') => typeof window.showToast === 'function' ? window.showToast(msg, type) : console.log(`[PRODUCT MNT ${type}]`, msg);
  const setSyncBadge = (text, cls) => { const el = document.getElementById('prodMntSyncBadge'); if (el) { el.textContent = text; el.className = `text-[9.5px] font-bold px-2 py-0.5 rounded-full border ${cls}`; } };

  function setExcelBtnEnabled(on) {
    const b = document.getElementById('prodMntExcelBtn'); if (!b) return;
    const ok = Boolean(on); b.disabled = !ok;
    b.className = ok
      ? 'px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs'
      : 'px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed';
  }

  function getFormSnapshot() {
    const form = document.getElementById('prodMntAddForm'); if (!form) return '';
    const snap = {};
    form.querySelectorAll('[data-add-col]').forEach(el => { snap[el.getAttribute('data-add-col')] = String(el.value ?? '').trim(); });
    return JSON.stringify(snap);
  }

  function syncSaveBtnState() {
    const form = document.getElementById('prodMntAddForm'), btn = document.getElementById('prodMntSaveBtn');
    if (!form || !btn) return;
    const isDirty = getFormSnapshot() !== initialFormSnapshot;
    const reqOk = [...form.querySelectorAll('[data-add-col][required]')].every(el => String(el.value ?? '').trim() !== '');
    const ok = isDirty && reqOk;
    btn.disabled = !ok;
    btn.className = ok
      ? 'px-4 py-1.5 rounded bg-[#2B547E] hover:bg-[#1E3A5F] text-white font-extrabold text-[11px] cursor-pointer shadow-xs'
      : 'px-4 py-1.5 rounded bg-slate-300 text-slate-500 font-extrabold text-[11px] cursor-not-allowed';
  }

  function normalizePayload(raw) {
    const list = Array.isArray(raw) ? raw : (raw?.records || raw?.data || raw?.items || []);
    const reserved = new Set(['Prod. Status','Brand Status','Brand Focus']), detected = new Set();
    list.forEach(it => it && typeof it === 'object' && Object.keys(it).forEach(k => !reserved.has(k) && detected.add(k)));
    baseColumns = detected.size ? [...detected] : [...DEFAULT_COLUMNS];
    return list.map(it => {
      const o = {}; baseColumns.forEach(c => { o[c] = it?.[c] ?? ''; });
      const ps = it?.['Prod. Status'] ?? 'Existing', bs = it?.['Brand Status'] ?? 'Active';
      o['Prod. Status'] = PROD_STATUS_OPTIONS.includes(ps) ? ps : 'Existing';
      o['Brand Status'] = BRAND_STATUS_OPTIONS.includes(bs) ? bs : 'Active';
      o['Brand Focus'] = normFocus(it?.['Brand Focus']);
      return o;
    });
  }

  async function apiSave(method, url, rowObj, okMsg, errLabel) {
    setSyncBadge('⟳ Menyimpan ke qmaps-server...', 'bg-sky-50 text-sky-700 border-sky-300');
    try {
      const res = await fetch(url, { method, headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(rowObj) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
      setSyncBadge('✓ Synced qmaps-server (Real-Time)', 'bg-emerald-50 text-emerald-700 border-emerald-300');
      if (okMsg) notify(okMsg, 'success');
      return true;
    } catch (err) {
      setSyncBadge('! Gagal Simpan qmaps-server', 'bg-rose-50 text-rose-700 border-rose-300');
      notify(`${errLabel}: ${err.message}`, 'warning');
      return false;
    }
  }
  const apiCreateProduct = obj => apiSave('POST', API_BASE, obj, '', 'Gagal menyimpan brand baru ke qmaps-server');
  const apiUpdateProduct = (code, obj) => apiSave('PUT', `${API_BASE}/${encodeURIComponent(code)}`, obj, '', 'Gagal update ke qmaps-server');

  function getFilteredIndices() {
    const q = (document.getElementById('prodMntSearchInput')?.value || '').trim().toLowerCase();
    const ps = document.getElementById('prodMntFilterProdStatus')?.value || 'ALL';
    const bs = document.getElementById('prodMntFilterBrandStatus')?.value || 'ALL';
    const bf = document.getElementById('prodMntFilterBrandFocus')?.value || 'ALL';
    const out = [];
    rows.forEach((r, i) => {
      if ((ps !== 'ALL' && r['Prod. Status'] !== ps) || (bs !== 'ALL' && r['Brand Status'] !== bs) || (bf !== 'ALL' && r['Brand Focus'] !== bf)) return;
      if (q && !Object.values(r).join(' ').toLowerCase().includes(q)) return;
      out.push(i);
    });
    return out.sort((ia, ib) => {
      const a = rows[ia], b = rows[ib];
      const fDiff = (FOCUS_RANK[a['Brand Focus']] ?? 99) - (FOCUS_RANK[b['Brand Focus']] ?? 99); if (fDiff) return fDiff;
      const pDiff = (PROD_STATUS_RANK[normKey(a['Prod. Status'])] ?? 99) - (PROD_STATUS_RANK[normKey(b['Prod. Status'])] ?? 99); if (pDiff) return pDiff;
      return String(a['Prod. Name'] || '').localeCompare(String(b['Prod. Name'] || ''), 'id', { sensitivity:'base' });
    });
  }

  function getColumnStyle(col) {
    const k = String(col || '').toLowerCase().replace(/\s+/g, '');
    if (k.includes('prod.code')) return { th:'px-2 py-1.5 border border-slate-300 text-left', td:'border border-slate-200 px-2 py-1 text-left text-[10.5px] font-mono truncate', st:'width:11%;' };
    if (k.includes('prod.name') || k.includes('brand')) return { th:'px-2 py-1.5 border border-slate-300 text-left', td:'border border-slate-200 px-2 py-1 text-left text-[10.5px] truncate', st:'width:28%;' };
    if (k.includes('pack/box') || k.includes('pack')) return { th:'px-1.5 py-1.5 border border-slate-300 text-center', td:'border border-slate-200 px-1.5 py-1 text-center text-[10.5px]', st:'width:7%;' };
    if (k === 'stick' || k.includes('sticks')) return { th:'px-1.5 py-1.5 border border-slate-300 text-center', td:'border border-slate-200 px-1.5 py-1 text-center text-[10.5px]', st:'width:5.5%;' };
    if (k === 'factory' || k === 'properfactory') return { th:'px-1.5 py-1.5 border border-slate-300 text-center', td:'border border-slate-200 px-1.5 py-1 text-center text-[10.5px] truncate', st:'width:9.5%;' };
    if (k === 'fam' || k === 'brandfam') return { th:'px-1.5 py-1.5 border border-slate-300 text-left', td:'border border-slate-200 px-1.5 py-1 text-left text-[10.5px] truncate', st:'width:11%;' };
    return { th:'px-2 py-1.5 border border-slate-300 text-left', td:'border border-slate-200 px-2 py-1 text-left text-[10.5px] truncate', st:'width:9%;' };
  }

  function renderTable() {
    const thead = document.getElementById('prodMntThead'), tbody = document.getElementById('prodMntTbody'); if (!thead || !tbody) return;
    const cs = {}; baseColumns.forEach(c => { cs[c] = getColumnStyle(c); });
    thead.innerHTML = `<tr><th style="width:4%;" class="px-1.5 py-1.5 border border-slate-300 text-center">No</th>${baseColumns.map(c => `<th style="${cs[c].st}" class="${cs[c].th}">${esc(getDisplayHeader(c))}</th>`).join('')}<th style="width:8%;" class="px-2 py-1.5 border border-slate-300 text-center bg-amber-100 text-amber-950">Prod. Status</th><th style="width:8.5%;" class="px-2 py-1.5 border border-slate-300 text-center bg-emerald-100 text-emerald-950">Brand Status</th><th style="width:7.5%;" class="px-2 py-1.5 border border-slate-300 text-center bg-sky-100 text-sky-950">Brand Focus</th></tr>`;

    const vis = getFilteredIndices();
    const cnt = document.getElementById('prodMntCountLabel'); if (cnt) cnt.textContent = `(${vis.length} / ${rows.length} rows loaded)`;
    setExcelBtnEnabled(vis.length > 0);
    if (!vis.length) { tbody.innerHTML = `<tr><td colspan="${baseColumns.length + 4}" class="py-8 text-center text-slate-400 text-[11px]">Belum ada data yang sesuai filter.</td></tr>`; return; }

    const optsHtml = (arr, cur) => arr.map(o => `<option value="${o}" ${cur === o ? 'selected' : ''}>${o}</option>`).join('');
    tbody.innerHTML = vis.map((ri, di) => {
      const r = rows[ri];
      const psCls = r['Prod. Status'] === 'NPL' ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-white text-slate-800 border-slate-300';
      const bsCls = r['Brand Status'] === 'Non Active' ? 'bg-rose-100 text-rose-800 border-rose-300' : 'bg-emerald-50 text-emerald-800 border-emerald-300';
      const bfCls = r['Brand Focus'] === 'High' ? 'bg-rose-100 text-rose-800 border-rose-300' : r['Brand Focus'] === 'Low' ? 'bg-slate-100 text-slate-700 border-slate-300' : 'bg-amber-50 text-amber-800 border-amber-300';
      const cells = baseColumns.map(c => `<td style="${cs[c].st}" class="${cs[c].td}" title="${esc(r[c])}">${esc(r[c])}</td>`).join('');
      return `<tr ondblclick="window.openProductMntEditModal(${ri})" title="Klik 2x untuk edit baris ini" class="hover:bg-sky-50/70 cursor-pointer select-none">
        <td class="border border-slate-200 px-1.5 py-1 text-center text-slate-500 font-mono text-[10px]">${di + 1}</td>${cells}
        <td class="border border-slate-200 px-1 py-0.5 text-center" ondblclick="event.stopPropagation()"><select onchange="window.updateProductMntCell(${ri},'Prod. Status',this.value,true)" class="w-full px-1.5 py-0.5 rounded-xs border text-[10.5px] font-bold cursor-pointer focus:outline-none ${psCls}">${optsHtml(PROD_STATUS_OPTIONS, r['Prod. Status'])}</select></td>
        <td class="border border-slate-200 px-1 py-0.5 text-center" ondblclick="event.stopPropagation()"><select onchange="window.updateProductMntCell(${ri},'Brand Status',this.value,true)" class="w-full px-1.5 py-0.5 rounded-xs border text-[10.5px] font-bold cursor-pointer focus:outline-none ${bsCls}">${optsHtml(BRAND_STATUS_OPTIONS, r['Brand Status'])}</select></td>
        <td class="border border-slate-200 px-1 py-0.5 text-center" ondblclick="event.stopPropagation()"><select onchange="window.updateProductMntCell(${ri},'Brand Focus',this.value,true)" class="w-full px-1.5 py-0.5 rounded-xs border text-[10.5px] font-bold cursor-pointer focus:outline-none ${bfCls}">${optsHtml(BRAND_FOCUS_OPTIONS, r['Brand Focus'])}</select></td>
      </tr>`;
    }).join('');
  }

  window.updateProductMntCell = async (ri, colKey, val, rerender = false) => {
    if (!rows[ri]) return;
    const prev = rows[ri][colKey], next = colKey === 'Brand Focus' ? normFocus(val) : val;
    rows[ri][colKey] = next; if (rerender) renderTable();
    const code = String(rows[ri]['Prod. Code'] || '').trim(); if (!code) return;
    const ok = await apiUpdateProduct(code, rows[ri]);
    if (!ok) { rows[ri][colKey] = prev; renderTable(); } else notify(`${code}: ${colKey} → ${next} tersimpan di qmaps-server.`, 'success');
  };

  function ensureRowModal() {
    if (document.getElementById('prodMntAddModal')) return;
    document.body.insertAdjacentHTML('beforeend', `<div id="prodMntAddModal" class="hidden fixed inset-0 z-[100000] bg-slate-950/60 backdrop-blur-xs items-center justify-center p-4 font-sans"><div class="w-full max-w-md rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden text-slate-800"><div class="px-4 py-2.5 bg-[#24415E] text-white flex items-center justify-between"><div class="flex items-center gap-1.5 font-extrabold text-xs"><span id="prodMntModalIcon">➕</span><span id="prodMntModalTitle">Add Product — Product MNT.</span></div><button type="button" onclick="window.closeProductMntAddModal()" class="w-5 h-5 rounded bg-white/15 hover:bg-rose-500 text-white text-[10px] cursor-pointer">✕</button></div><form id="prodMntAddForm" onsubmit="window.saveProductMntRowForm(event)" class="p-4 space-y-2.5 text-xs"><div id="prodMntAddFieldsWrap" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div><div class="pt-2 border-t border-slate-200 flex justify-end gap-2"><button type="button" onclick="window.closeProductMntAddModal()" class="px-3 py-1.5 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] cursor-pointer">Cancel</button><button type="submit" id="prodMntSaveBtn" disabled class="px-4 py-1.5 rounded bg-slate-300 text-slate-500 font-extrabold text-[11px] cursor-not-allowed">💾 Save</button></div></form></div></div>`);
  }

  function openRowModalWithData(mode, ri = null) {
    ensureRowModal();
    editingRowIndex = (mode === 'edit' && ri !== null && rows[ri]) ? ri : null;
    const cur = editingRowIndex !== null ? rows[editingRowIndex] : null;
    document.getElementById('prodMntModalTitle').textContent = cur ? 'Edit Product — Product MNT.' : 'Add Product — Product MNT.';
    document.getElementById('prodMntModalIcon').textContent = cur ? '✏️' : '➕';
    const optH = (arr, sel) => arr.map(o => `<option value="${o}" ${sel === o ? 'selected' : ''}>${o}</option>`).join('');
    const wrap = document.getElementById('prodMntAddFieldsWrap');
    wrap.innerHTML = baseColumns.map((c, idx) => {
      const lbl = getDisplayHeader(c), wide = c.toLowerCase().includes('name') || c.toLowerCase().includes('brand');
      const num = c.toLowerCase().includes('pack') || c.toLowerCase().includes('stick'), lock = Boolean(cur && idx === 0);
      return `<div class="${wide ? 'sm:col-span-2' : ''}"><label class="block text-[10.5px] font-bold text-slate-700 mb-0.5">${esc(lbl)}${(idx === 0 || wide) ? ' <span class="text-rose-500">*</span>' : ''}</label><input type="${num ? 'number' : 'text'}" name="${esc(c)}" data-add-col="${esc(c)}" value="${esc(cur ? cur[c] : '')}" ${(idx === 0 || wide) ? 'required' : ''} ${lock ? 'readonly' : ''} placeholder="Isi ${esc(lbl)}..." class="w-full px-2.5 py-1.5 rounded border border-slate-300 ${lock ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-[#FFFBEB] focus:bg-white'} text-[11px] focus:outline-none focus:border-sky-500"/></div>`;
    }).join('') + `
      <div><label class="block text-[10.5px] font-bold text-slate-700 mb-0.5">Prod. Status</label><select name="Prod. Status" data-add-col="Prod. Status" class="w-full px-2 py-1.5 rounded border border-amber-300 bg-amber-50 text-[11px] font-bold text-amber-900">${optH(PROD_STATUS_OPTIONS, cur?.['Prod. Status'] ?? 'Existing')}</select></div>
      <div><label class="block text-[10.5px] font-bold text-slate-700 mb-0.5">Brand Status</label><select name="Brand Status" data-add-col="Brand Status" class="w-full px-2 py-1.5 rounded border border-emerald-300 bg-emerald-50 text-[11px] font-bold text-emerald-900">${optH(BRAND_STATUS_OPTIONS, cur?.['Brand Status'] ?? 'Active')}</select></div>
      <div class="sm:col-span-2"><label class="block text-[10.5px] font-bold text-slate-700 mb-0.5">Brand Focus</label><select name="Brand Focus" data-add-col="Brand Focus" class="w-full px-2 py-1.5 rounded border border-sky-300 bg-sky-50 text-[11px] font-bold text-sky-900">${optH(BRAND_FOCUS_OPTIONS, normFocus(cur?.['Brand Focus']))}</select></div>`;
    wrap.querySelectorAll('[data-add-col]').forEach(el => {
      el.addEventListener('input', syncSaveBtnState);
      el.addEventListener('change', syncSaveBtnState);
    });
    initialFormSnapshot = getFormSnapshot();
    syncSaveBtnState();
    const m = document.getElementById('prodMntAddModal'); m.classList.remove('hidden'); m.classList.add('flex');
    const first = m.querySelector('input:not([readonly])'); if (first) setTimeout(() => first.focus(), 50);
  }
  window.openProductMntAddModal = () => openRowModalWithData('add', null);
  window.openProductMntEditModal = ri => openRowModalWithData('edit', ri);
  window.closeProductMntAddModal = () => { editingRowIndex = null; initialFormSnapshot = ''; const m = document.getElementById('prodMntAddModal'); if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } };

  window.saveProductMntRowForm = async ev => {
    ev?.preventDefault();
    const form = document.getElementById('prodMntAddForm'), btn = document.getElementById('prodMntSaveBtn'); if (!form || btn?.disabled) return;
    const data = {}; form.querySelectorAll('[data-add-col]').forEach(el => { data[el.getAttribute('data-add-col')] = String(el.value ?? '').trim(); });
    data['Brand Focus'] = normFocus(data['Brand Focus']);
    const code = data['Prod. Code'] || '';
    if (rows.some((r, i) => i !== editingRowIndex && code && normKey(r['Prod. Code']) === normKey(code))) return notify(`Prod. Code "${code}" sudah ada di tabel.`, 'warning');
    if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
    if (editingRowIndex !== null && rows[editingRowIndex]) {
      const target = String(rows[editingRowIndex]['Prod. Code'] || code).trim();
      if (await apiUpdateProduct(target, data)) { rows[editingRowIndex] = data; window.closeProductMntAddModal(); renderTable(); notify('Perubahan brand tersimpan permanen di qmaps-server!', 'success'); }
    } else if (await apiCreateProduct(data)) {
      rows.push(data); window.closeProductMntAddModal();
      const sInp = document.getElementById('prodMntSearchInput'); if (sInp) sInp.value = '';
      ['prodMntFilterProdStatus','prodMntFilterBrandStatus','prodMntFilterBrandFocus'].forEach(id => { const e = document.getElementById(id); if (e) e.value = 'ALL'; });
      renderTable(); notify('Product baru tersimpan permanen di qmaps-server!', 'success');
    }
    if (btn) { btn.textContent = '💾 Save'; syncSaveBtnState(); }
  };

  window.addProductMntRow = window.openProductMntAddModal;
  window.saveProductMntAddRow = window.saveProductMntRowForm;
  window.filterProductMntRows = renderTable;

  function ensureXlsxLibrary() {
    if (window.XLSX?.utils) return Promise.resolve(true);
    return new Promise(res => {
      const ex = document.querySelector('script[data-qmaps-xlsx="1"]');
      if (ex) { ex.addEventListener('load', () => res(!!window.XLSX)); ex.addEventListener('error', () => res(false)); return; }
      const s = document.createElement('script'); s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'; s.dataset.qmapsXlsx = '1';
      s.onload = () => res(!!window.XLSX); s.onerror = () => res(false); document.head.appendChild(s);
    });
  }

  window.exportProductMntExcel = async () => {
    const vis = getFilteredIndices(); if (!vis.length) return notify('Tidak ada data untuk diunduh ke Excel.', 'warning');
    const outRows = vis.map((ri, i) => { const s = rows[ri], o = { No:i + 1 }; baseColumns.forEach(c => { o[getDisplayHeader(c)] = s[c] ?? ''; }); o['Prod. Status'] = s['Prod. Status'] ?? 'Existing'; o['Brand Status'] = s['Brand Status'] ?? 'Active'; o['Brand Focus'] = normFocus(s['Brand Focus']); return o; });
    const today = new Date().toISOString().slice(0, 10);
    if (await ensureXlsxLibrary() && window.XLSX) {
      const wb = window.XLSX.utils.book_new(); window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(outRows), 'Product MNT');
      window.XLSX.writeFile(wb, `Product_MNT_${today}.xlsx`); return notify(`File Product_MNT_${today}.xlsx berhasil diunduh.`, 'success');
    }
    const hs = Object.keys(outRows[0]), csv = [hs.map(h => `"${h.replace(/"/g,'""')}"`).join(','), ...outRows.map(r => hs.map(h => `"${String(r[h]??'').replace(/"/g,'""')}"`).join(','))].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type:'text/csv;charset=utf-8;' })); a.download = `Product_MNT_${today}.csv`; a.click();
  };

  window.loadProductMntData = async () => {
    setExcelBtnEnabled(false);
    const tbody = document.getElementById('prodMntTbody');
    if (tbody) tbody.innerHTML = `<tr><td colspan="${baseColumns.length + 4}" class="py-8 text-center text-slate-500 text-[11px]">Memuat data dari qmaps-server...</td></tr>`;
    setSyncBadge('⟳ Memuat qmaps-server...', 'bg-sky-50 text-sky-700 border-sky-300');
    try {
      const res = await fetch(`${API_BASE}?t=${Date.now()}`, { cache:'no-store' }); if (!res.ok) throw new Error(`HTTP ${res.status}`);
      rows = normalizePayload(await res.json()); renderTable();
      setSyncBadge('✓ Synced qmaps-server (Real-Time)', 'bg-emerald-50 text-emerald-700 border-emerald-300');
    } catch (err) {
      setSyncBadge('! Gagal Muat qmaps-server', 'bg-rose-50 text-rose-700 border-rose-300');
      notify(`Gagal memuat data dari qmaps-server: ${err.message}`, 'warning'); renderTable();
    }
  };

  window.closeProductMntView = () => { const s = document.getElementById('tab-product-mnt'); if (s) { s.classList.add('hidden'); s.classList.remove('flex'); } window.switchTab?.('utama'); };

  function ensureSectionDom() {
    if (isSectionMounted && document.getElementById('tab-product-mnt')) return;
    const mainEl = document.querySelector('#appShell main'); if (!mainEl) return;
    mainEl.insertAdjacentHTML('beforeend', `
      <section id="tab-product-mnt" class="hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-1.5 bg-[#F8FAFC]">
        <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex flex-wrap items-center gap-2"><span class="text-[11px] font-extrabold text-[#2B547E]">▸ Product MNT.</span><span id="prodMntCountLabel" class="text-[10px] font-semibold text-slate-600">(0 / 0 rows loaded)</span><span id="prodMntSyncBadge" class="text-[9.5px] font-bold px-2 py-0.5 rounded-full border bg-sky-50 text-sky-700 border-sky-300">● Connecting qmaps-server...</span></div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="window.loadProductMntData()" title="Muat ulang data terbaru dari qmaps-server" class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Refresh</button>
            <button type="button" id="prodMntExcelBtn" disabled onclick="window.exportProductMntExcel()" class="px-2.5 py-1 bg-slate-200 text-slate-400 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed">Excel</button>
            <button type="button" onclick="window.closeProductMntView()" class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">Close</button>
          </div>
        </div>
        <div class="bg-[#F1F5F9] border border-slate-300 rounded-xs p-2 grid grid-cols-1 md:grid-cols-4 gap-2 text-[10.5px] shrink-0">
          <div class="flex items-center gap-1.5"><label class="w-14 text-right font-semibold">Search</label><input id="prodMntSearchInput" type="text" oninput="window.filterProductMntRows()" placeholder="Cari Prod. Code, Brand, Brand Fam..." class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs focus:outline-none focus:border-sky-500"/></div>
          <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold">Prod. Status</label><select id="prodMntFilterProdStatus" onchange="window.filterProductMntRows()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold"><option value="ALL">ALL</option><option value="Existing">Existing</option><option value="NPL">NPL</option></select></div>
          <div class="flex items-center gap-1.5"><label class="w-22 text-right font-semibold">Brand Status</label><select id="prodMntFilterBrandStatus" onchange="window.filterProductMntRows()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold"><option value="ALL">ALL</option><option value="Active">Active</option><option value="Non Active">Non Active</option></select></div>
          <div class="flex items-center gap-1.5"><label class="w-20 text-right font-semibold">Brand Focus</label><select id="prodMntFilterBrandFocus" onchange="window.filterProductMntRows()" class="w-full px-1.5 py-0.5 bg-[#FFF9DB] border border-slate-300 rounded-xs font-bold"><option value="ALL">ALL</option><option value="High">High</option><option value="Mid">Mid</option><option value="Low">Low</option></select></div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 px-1 shrink-0">
          <span class="text-[10px] text-slate-500">- Klik 2 kali pada baris untuk mengedit data di popup form. Semua perubahan langsung tersimpan permanen ke <strong>qmaps-server</strong> dan berlaku real-time untuk semua user.</span>
          <button type="button" onclick="window.openProductMntAddModal()" class="px-2.5 py-0.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-[10px] font-bold rounded-xs cursor-pointer">+ Add Product</button>
        </div>
        <div class="relative w-full flex-1 min-h-[300px] bg-white border border-slate-400 rounded-xs overflow-hidden"><div class="w-full h-full overflow-x-auto overflow-y-auto"><table class="w-full table-fixed border-collapse text-[10.5px]"><thead id="prodMntThead" class="sticky top-0 z-10 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300"></thead><tbody id="prodMntTbody" class="divide-y divide-slate-200 text-slate-700"></tbody></table></div></div>
      </section>`);
    isSectionMounted = true;
  }

  window.mountProductMntView = async () => {
    ensureSectionDom();
    const mainEl = document.querySelector('#appShell main'); if (mainEl) { mainEl.classList.remove('overflow-y-auto'); mainEl.classList.add('overflow-hidden'); }
    const sec = document.getElementById('tab-product-mnt'); if (sec) { sec.classList.remove('hidden'); sec.classList.add('flex'); }
    window.setSafeText?.('gnisBreadcrumbTitle', '[RMUM20105A] Dep. Sales MNT. > Product MNT');
    await window.loadProductMntData();
  };
})();