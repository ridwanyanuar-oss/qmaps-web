// =========================================================================
// QMAPS MASTER STUDIO — DATA MODULE (TABLES, COLUMNS, SLICES, SETTINGS, OPTIONS)
// File: qmaps/js/qmaps-studio-data.js
// =========================================================================
(function () {
  window.__QMS_DATA_READY__ = true;
  const Q = window.QMS || (window.QMS = {});
  const COL_TYPES = ['Text', 'Number', 'Decimal', 'Enum', 'EnumList', 'Yes/No', 'Date', 'DateTime', 'Time', 'LatLong', 'Image', 'Phone', 'Email', 'Name', 'Ref', 'Show', 'LongText', 'Url'];

  let dataTableSearch = '';
  let dataColSearch = '';
  let expandedTableId = null;
  let expandedSliceId = null;

  Q.renderDataPanel = function (el, subTab) {
    const st = Q.getState();
    const esc = Q.esc;
    if (expandedTableId === null && st.tables[0]) expandedTableId = st.tables[0].id;
    if (expandedSliceId === null && st.slices[0]) expandedSliceId = st.slices[0].id;

    // 1. TABLES
    if (subTab === 'tables') {
      const q = dataTableSearch.toLowerCase();
      const filtered = st.tables.filter(t => !q || t.name.toLowerCase().includes(q) || (t.source || '').toLowerCase().includes(q));
      el.innerHTML = `
        <div class="space-y-3 text-[12px]">
          <div class="text-[11.5px] text-slate-500">Add new tables and modify table properties in this pane.</div>
          <button type="button" onclick="window.__dtNewTable()" class="w-24 h-20 rounded border border-slate-300 bg-white hover:bg-slate-50 flex flex-col items-center justify-center gap-1 text-[#1a73e8] font-semibold cursor-pointer">
            <span class="text-xl leading-none">+</span><span class="text-[11px]">New Table</span>
          </button>
          <input type="text" value="${esc(dataTableSearch)}" oninput="window.__dtSearchTables(this.value)" placeholder="Search tables"
            class="w-full px-3 py-1.5 rounded border border-slate-300 bg-white text-[12px] focus:outline-none focus:border-[#1a73e8]" />
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            ${filtered.map(t => `
              <button type="button" onclick="window.__dtOpenTableCols('${esc(t.id)}')" class="p-3 rounded border border-slate-300 bg-white hover:bg-[#f8f9fa] hover:border-[#1a73e8] text-left cursor-pointer transition flex items-start gap-2.5">
                <span class="text-lg text-slate-500 leading-none mt-0.5">▤</span>
                <div class="min-w-0">
                  <div class="font-bold text-slate-800 truncate">${esc(t.name)}</div>
                  <div class="text-[10px] text-slate-500 mt-0.5 truncate">source: <b>${esc(t.source || 'D1')}</b> • qualifier: <b>${esc(t.qualifier || t.name)}</b></div>
                  <div class="text-[10px] text-slate-400">datasource: ${esc(t.datasource || 'D1')} • ${t.columns.length} cols</div>
                </div>
              </button>
            `).join('')}
          </div>
        </div>`;
      return;
    }

    // 2. COLUMNS
    if (subTab === 'columns') {
      const q = dataColSearch.toLowerCase();
      el.innerHTML = `
        <div class="space-y-3 text-[11.5px] pb-6">
          <div class="text-[11.5px] text-slate-500">Klik header tabel untuk buka / tutup daftar kolom.</div>
          <input type="text" value="${esc(dataColSearch)}" oninput="window.__dtSearchCols(this.value)" placeholder="Search table columns"
            class="w-full px-3 py-1.5 rounded border border-slate-300 bg-white text-[12px] focus:outline-none focus:border-[#1a73e8]" />
          <div class="space-y-2.5">
            ${st.tables.map(t => {
              const isOpen = expandedTableId === t.id;
              const cols = t.columns.filter(c => !q || c.name.toLowerCase().includes(q) || t.name.toLowerCase().includes(q));
              const keyCol = t.columns.find(c => c.key)?.name || '—';
              const lblCol = t.columns.find(c => c.label)?.name || '—';
              return `
                <div class="border border-slate-300 rounded bg-white overflow-hidden">
                  <div onclick="window.__dtToggleTable('${esc(t.id)}')" class="px-3.5 py-2.5 bg-[#f8f9fa] hover:bg-slate-100 flex flex-wrap items-center justify-between gap-2 cursor-pointer">
                    <div class="flex items-center gap-2.5">
                      <span class="text-slate-400 text-[10px]">${isOpen ? '▾' : '▸'}</span>
                      <div>
                        <div class="font-bold text-slate-800 text-[12px]">${esc(t.name)}</div>
                        <div class="text-[10px] text-slate-500">${t.columns.length} columns &nbsp; 🔑 ${esc(keyCol)} &nbsp; 🏷 ${esc(lblCol)}</div>
                      </div>
                    </div>
                    ${isOpen ? `<div class="flex items-center gap-1.5" onclick="event.stopPropagation()">
                      <button type="button" onclick="window.__asNav('cloudflare')" class="px-2.5 py-1 rounded border border-slate-300 bg-white text-[#1a73e8] text-[10.5px] font-bold cursor-pointer">View Table</button>
                      <button type="button" onclick="window.__dtAddCol('${esc(t.id)}', true)" class="px-2.5 py-1 rounded border border-slate-300 bg-white text-[#1a73e8] text-[10.5px] font-bold cursor-pointer">Add Virtual Column</button>
                      <button type="button" onclick="window.__dtNotifyRegen('${esc(t.name)}')" class="px-2.5 py-1 rounded border border-slate-300 bg-white text-[#1a73e8] text-[10.5px] font-bold cursor-pointer">Regenerate Structure</button>
                    </div>` : ''}
                  </div>
                  ${isOpen ? `<div class="overflow-x-auto border-t border-slate-200">
                    <table class="w-full border-collapse text-[10.5px] whitespace-nowrap">
                      <thead class="bg-white text-slate-500 border-b border-slate-200"><tr class="text-left">
                        <th class="p-2">#</th><th class="p-2">NAME</th><th class="p-2">TYPE</th><th class="p-2 text-center">KEY?</th><th class="p-2 text-center">LABEL?</th>
                        <th class="p-2">FORMULA</th><th class="p-2 text-center">SHOW?</th><th class="p-2 text-center">EDITABLE?</th><th class="p-2 text-center">REQUIRE?</th>
                        <th class="p-2">INITIAL VALUE</th><th class="p-2">DISPLAY NAME</th><th class="p-2">DESCRIPTION</th>
                        <th class="p-2 text-center">SEARCH?</th><th class="p-2 text-center">SCAN?</th><th class="p-2 text-center">NFC?</th><th class="p-2 text-center">PII?</th>
                      </tr></thead>
                      <tbody class="divide-y divide-slate-200">
                        ${cols.map(c => {
                          const ci = t.columns.indexOf(c);
                          return `<tr class="hover:bg-slate-50">
                            <td class="p-2 text-slate-400">${ci + 1}</td>
                            <td class="p-1.5"><input value="${esc(c.name)}" onchange="window.__dtSetCol('${esc(t.id)}',${ci},'name',this.value)" class="w-28 px-2 py-1 border border-slate-300 rounded bg-[#f8f9fa] font-semibold" /></td>
                            <td class="p-1.5"><select onchange="window.__dtSetCol('${esc(t.id)}',${ci},'type',this.value)" class="px-1.5 py-1 border border-slate-300 rounded bg-white">${COL_TYPES.map(tp => `<option value="${tp}" ${c.type === tp ? 'selected' : ''}>${tp}</option>`).join('')}</select></td>
                            <td class="p-1.5 text-center"><input type="checkbox" ${c.key ? 'checked' : ''} onchange="window.__dtSetCol('${esc(t.id)}',${ci},'key',this.checked)" class="accent-[#1a73e8]" /></td>
                            <td class="p-1.5 text-center"><input type="checkbox" ${c.label ? 'checked' : ''} onchange="window.__dtSetCol('${esc(t.id)}',${ci},'label',this.checked)" class="accent-[#1a73e8]" /></td>
                            <td class="p-1.5"><input value="${esc(c.formula || '')}" placeholder="=" onchange="window.__dtSetCol('${esc(t.id)}',${ci},'formula',this.value)" class="w-32 px-2 py-1 border border-slate-300 rounded font-mono text-[#1967d2]" /></td>
                            <td class="p-1.5 text-center"><input type="checkbox" ${c.show !== false ? 'checked' : ''} onchange="window.__dtSetCol('${esc(t.id)}',${ci},'show',this.checked)" class="accent-[#1a73e8]" /></td>
                            <td class="p-1.5 text-center"><input type="checkbox" ${c.editable !== false ? 'checked' : ''} onchange="window.__dtSetCol('${esc(t.id)}',${ci},'editable',this.checked)" class="accent-[#1a73e8]" /></td>
                            <td class="p-1.5 text-center"><input type="checkbox" ${c.require ? 'checked' : ''} onchange="window.__dtSetCol('${esc(t.id)}',${ci},'require',this.checked)" class="accent-[#1a73e8]" /></td>
                            <td class="p-1.5"><input value="${esc(c.initialValue || '')}" placeholder="=" onchange="window.__dtSetCol('${esc(t.id)}',${ci},'initialValue',this.value)" class="w-28 px-2 py-1 border border-slate-300 rounded font-mono text-[#1967d2]" /></td>
                            <td class="p-1.5"><input value="${esc(c.displayName || '')}" placeholder="=" onchange="window.__dtSetCol('${esc(t.id)}',${ci},'displayName',this.value)" class="w-24 px-2 py-1 border border-slate-300 rounded" /></td>
                            <td class="p-1.5"><input value="${esc(c.description || '')}" placeholder="=" onchange="window.__dtSetCol('${esc(t.id)}',${ci},'description',this.value)" class="w-32 px-2 py-1 border border-slate-300 rounded" /></td>
                            <td class="p-1.5 text-center"><input type="checkbox" ${c.search ? 'checked' : ''} onchange="window.__dtSetCol('${esc(t.id)}',${ci},'search',this.checked)" class="accent-[#1a73e8]" /></td>
                            <td class="p-1.5 text-center"><input type="checkbox" ${c.scan ? 'checked' : ''} onchange="window.__dtSetCol('${esc(t.id)}',${ci},'scan',this.checked)" class="accent-[#1a73e8]" /></td>
                            <td class="p-1.5 text-center"><input type="checkbox" ${c.nfc ? 'checked' : ''} onchange="window.__dtSetCol('${esc(t.id)}',${ci},'nfc',this.checked)" class="accent-[#1a73e8]" /></td>
                            <td class="p-1.5 text-center"><input type="checkbox" ${c.pii ? 'checked' : ''} onchange="window.__dtSetCol('${esc(t.id)}',${ci},'pii',this.checked)" class="accent-[#1a73e8]" /></td>
                          </tr>`;
                        }).join('')}
                      </tbody>
                    </table>
                  </div>` : ''}
                </div>`;
            }).join('')}
          </div>
        </div>`;
      return;
    }

    // 3. SLICES
    if (subTab === 'slices') {
      const updateModes = ['Updates', 'Adds', 'Deletes', 'Read-Only'];
      el.innerHTML = `
        <div class="max-w-4xl space-y-3 text-[12px] pb-6">
          <div class="flex items-center justify-between pb-2 border-b border-slate-200">
            <span class="font-bold text-slate-700">Slices (${st.slices.length})</span>
            <button type="button" onclick="window.__slcNew()" class="px-3 py-1 rounded bg-[#1a73e8] text-white text-[11px] font-bold cursor-pointer">+ New Slice</button>
          </div>
          <div class="space-y-2.5">
            ${st.slices.map(s => {
              const isOpen = expandedSliceId === s.id;
              const srcCols = Q.getColumnsForData(s.sourceTable);
              return `<div class="border border-slate-300 rounded bg-white overflow-hidden">
                <div onclick="window.__slcToggle('${esc(s.id)}')" class="px-3.5 py-2.5 bg-[#f8f9fa] hover:bg-slate-100 flex items-center justify-between cursor-pointer">
                  <div class="flex items-center gap-2"><span class="text-slate-400 text-[10px]">${isOpen ? '▾' : '▸'}</span><div><div class="font-bold text-slate-800">${esc(s.name)}</div><div class="text-[10px] text-slate-500">data: <b>${esc(s.sourceTable)}</b> &nbsp; condition: <code class="text-[#1967d2]">${esc(s.filter || 'TRUE')}</code></div></div></div>
                  <button type="button" onclick="event.stopPropagation(); window.__slcDel('${esc(s.id)}')" class="px-2 py-0.5 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[10px] font-bold cursor-pointer">Delete</button>
                </div>
                ${isOpen ? `<div class="p-4 space-y-4 border-t border-slate-200">
                  <div class="grid grid-cols-1 md:grid-cols-[190px_1fr] gap-2 items-center"><label class="font-bold">Slice Name</label><input value="${esc(s.name)}" onchange="window.__slcSet('${esc(s.id)}','name',this.value)" class="px-3 py-1.5 border border-slate-300 rounded bg-[#f8f9fa] max-w-md" /></div>
                  <div class="grid grid-cols-1 md:grid-cols-[190px_1fr] gap-2 items-center"><label class="font-bold">Source Table</label><select onchange="window.__slcSet('${esc(s.id)}','sourceTable',this.value)" class="px-3 py-1.5 border border-slate-300 rounded bg-white max-w-md">${st.tables.map(t => `<option value="${esc(t.name)}" ${t.name === s.sourceTable ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
                  <div class="grid grid-cols-1 md:grid-cols-[190px_1fr] gap-2 items-center"><label class="font-bold">Row filter condition</label><input value="${esc(s.filter)}" onchange="window.__slcSet('${esc(s.id)}','filter',this.value)" class="px-3 py-1.5 border border-slate-300 rounded font-mono text-[#1967d2]" /></div>
                  <div class="grid grid-cols-1 md:grid-cols-[190px_1fr] gap-2 items-start"><label class="font-bold">Slice Columns</label><div class="border rounded p-2 max-h-40 overflow-y-auto space-y-1 max-w-md bg-slate-50">${srcCols.map(cn => `<label class="flex items-center gap-2 text-[11px] font-mono cursor-pointer px-1 hover:bg-white rounded"><input type="checkbox" ${(s.columns || []).includes(cn) ? 'checked' : ''} onchange="window.__slcToggleCol('${esc(s.id)}','${esc(cn)}',this.checked)" class="accent-[#1a73e8]" /><span>${esc(cn)}</span></label>`).join('')}</div></div>
                  <div class="grid grid-cols-1 md:grid-cols-[190px_1fr] gap-2 items-start"><label class="font-bold">Slice Actions</label><div class="space-y-1.5 max-w-md">${(s.actions || []).map((a, i) => `<div class="flex gap-1.5"><input value="${esc(a)}" onchange="window.__slcSetAct('${esc(s.id)}',${i},this.value)" class="flex-1 px-2.5 py-1 border rounded text-[11px]" /><button type="button" onclick="window.__slcDelAct('${esc(s.id)}',${i})" class="w-7 h-7 border rounded text-rose-600 cursor-pointer">🗑</button></div>`).join('')}<button type="button" onclick="window.__slcAddAct('${esc(s.id)}')" class="px-3 py-1 rounded border bg-white text-[#1a73e8] text-[11px] font-bold cursor-pointer">Add</button></div></div>
                  <div class="grid grid-cols-1 md:grid-cols-[190px_1fr] gap-2 items-center"><label class="font-bold">Update mode</label><div class="inline-flex rounded border border-slate-300 overflow-hidden w-fit">${updateModes.map(m => `<button type="button" onclick="window.__slcSet('${esc(s.id)}','updateMode','${m}')" class="px-3 py-1 text-[11px] border-r last:border-r-0 border-slate-300 cursor-pointer ${s.updateMode === m ? 'bg-[#e8f0fe] text-[#1a73e8] font-bold' : 'bg-white text-slate-600'}">${m}</button>`).join('')}</div></div>
                  <div class="grid grid-cols-1 md:grid-cols-[190px_1fr] gap-2 items-start"><label class="font-bold">Descriptive comment</label><textarea rows="2" onchange="window.__slcSet('${esc(s.id)}','comment',this.value)" class="px-2.5 py-1.5 border rounded text-[11px]">${esc(s.comment || '')}</textarea></div>
                </div>` : ''}
              </div>`;
            }).join('')}
          </div>
        </div>`;
      return;
    }

    // 4. USER SETTINGS
    if (subTab === 'usersettings') {
      el.innerHTML = `<div class="space-y-3 text-[11.5px]">
        <div class="border border-slate-300 rounded bg-white overflow-hidden">
          <div class="px-3.5 py-2.5 bg-[#f8f9fa] border-b flex items-center justify-between">
            <div><div class="font-bold text-slate-800 text-[12px]">_Per User Settings</div><div class="text-[10px] text-slate-500">${st.userSettings.length} columns</div></div>
            <button type="button" onclick="window.__usAdd()" class="px-2.5 py-1 rounded border bg-white text-[#1a73e8] text-[10.5px] font-bold cursor-pointer">+ Add Option</button>
          </div>
          <div class="overflow-x-auto"><table class="w-full border-collapse text-[10.5px] whitespace-nowrap">
            <thead class="bg-white text-slate-500 border-b"><tr class="text-left"><th class="p-2">#</th><th class="p-2">NAME</th><th class="p-2">TYPE</th><th class="p-2">FORMULA</th><th class="p-2 text-center">SHOW?</th><th class="p-2 text-center">EDITABLE?</th><th class="p-2 text-center">REQUIRE?</th><th class="p-2">INITIAL VALUE</th><th class="p-2">DISPLAY NAME</th><th class="p-2">DESCRIPTION</th></tr></thead>
            <tbody class="divide-y">${st.userSettings.map((u, i) => `<tr><td class="p-2 text-slate-400">${i + 1}</td><td class="p-1.5"><input value="${esc(u.name)}" onchange="window.__usSet(${i},'name',this.value)" class="w-28 px-2 py-1 border rounded bg-[#f8f9fa] font-semibold" /></td><td class="p-1.5"><select onchange="window.__usSet(${i},'type',this.value)" class="px-1.5 py-1 border rounded">${COL_TYPES.map(tp => `<option value="${tp}" ${u.type === tp ? 'selected' : ''}>${tp}</option>`).join('')}</select></td><td class="p-1.5"><input value="${esc(u.formula || '')}" placeholder="=" onchange="window.__usSet(${i},'formula',this.value)" class="w-32 px-2 py-1 border rounded font-mono text-[#1967d2]" /></td><td class="p-1.5 text-center"><input type="checkbox" ${u.show ? 'checked' : ''} onchange="window.__usSet(${i},'show',this.checked)" /></td><td class="p-1.5 text-center"><input type="checkbox" ${u.editable !== false ? 'checked' : ''} onchange="window.__usSet(${i},'editable',this.checked)" /></td><td class="p-1.5 text-center"><input type="checkbox" ${u.require ? 'checked' : ''} onchange="window.__usSet(${i},'require',this.checked)" /></td><td class="p-1.5"><input value="${esc(u.initialValue || '')}" placeholder="=" onchange="window.__usSet(${i},'initialValue',this.value)" class="w-24 px-2 py-1 border rounded font-mono" /></td><td class="p-1.5"><input value="${esc(u.displayName || '')}" placeholder="=" onchange="window.__usSet(${i},'displayName',this.value)" class="w-24 px-2 py-1 border rounded" /></td><td class="p-1.5"><input value="${esc(u.description || '')}" placeholder="=" onchange="window.__usSet(${i},'description',this.value)" class="w-28 px-2 py-1 border rounded" /></td></tr>`).join('')}</tbody>
          </table></div>
        </div>
      </div>`;
      return;
    }

    // 5. OPTIONS
    const mode = st.dataOptions?.blankComparisonMode || 'Consistent';
    el.innerHTML = `<div class="max-w-3xl border border-slate-300 rounded bg-white overflow-hidden text-[12px]">
      <div class="px-4 py-2.5 bg-[#f8f9fa] border-b font-bold text-slate-700">Expressions</div>
      <div class="p-4 flex flex-wrap items-center gap-6">
        <div class="w-60"><div class="font-bold text-slate-800">Blank value comparison mode</div><div class="text-[10.5px] text-slate-500">How comparison operators handle blank values.</div></div>
        <div class="inline-flex rounded border border-slate-300 overflow-hidden">
          <button type="button" onclick="window.__dtSetOpt('Legacy')" class="px-10 py-1.5 text-[11.5px] border-r cursor-pointer ${mode === 'Legacy' ? 'bg-[#e8f0fe] text-[#1a73e8] font-bold' : 'bg-white text-slate-600'}">Legacy</button>
          <button type="button" onclick="window.__dtSetOpt('Consistent')" class="px-10 py-1.5 text-[11.5px] cursor-pointer ${mode === 'Consistent' ? 'bg-[#e8f0fe] text-[#1a73e8] font-bold' : 'bg-white text-slate-600'}">Consistent</button>
        </div>
      </div>
    </div>`;
  };

  window.__dtSearchTables = (v) => { dataTableSearch = v; Q.renderContent(); };
  window.__dtSearchCols = (v) => { dataColSearch = v; Q.renderContent(); };
  window.__dtOpenTableCols = (id) => { expandedTableId = id; Q.setSubTab('columns'); Q.renderSubTabs(); Q.renderContent(); };
  window.__dtToggleTable = (id) => { expandedTableId = expandedTableId === id ? null : id; Q.renderContent(); };
  window.__dtNewTable = () => { const name = prompt('Nama tabel baru:'); if (!name || !name.trim()) return; const st = Q.getState(); const id = 'tbl_' + Date.now().toString(36); st.tables.push({ id, name: name.trim(), source: 'Cloudflare D1', qualifier: name.trim().toLowerCase(), datasource: 'D1', columns: [{ name: 'id', type: 'Text', key: true, label: true, show: true, editable: true, require: true }] }); expandedTableId = id; Q.saveState(); Q.renderContent(); };
  window.__dtAddCol = (tid, isV) => { const t = Q.getState().tables.find(x => x.id === tid); if (!t) return; t.columns.push({ name: (isV ? 'vcol_' : 'col_') + (t.columns.length + 1), type: 'Text', key: false, label: false, formula: '', show: true, editable: true, require: false, initialValue: '', displayName: '', description: '', search: false, scan: false, nfc: false, pii: false }); Q.saveState(); Q.renderContent(); };
  window.__dtSetCol = (tid, ci, f, v) => { const t = Q.getState().tables.find(x => x.id === tid); if (t && t.columns[ci]) { t.columns[ci][f] = v; Q.saveState(); } };
  window.__dtNotifyRegen = (n) => Q.notify(`Struktur tabel "${n}" disinkronkan.`, 'info');
  window.__dtSetOpt = (m) => { Q.getState().dataOptions.blankComparisonMode = m; Q.saveState(); Q.renderContent(); };

  window.__slcToggle = (id) => { expandedSliceId = expandedSliceId === id ? null : id; Q.renderContent(); };
  window.__slcNew = () => { const st = Q.getState(); const id = 'slc_' + Date.now().toString(36); st.slices.push({ id, name: `Slice_${st.slices.length + 1}`, sourceTable: st.tables[0]?.name || 'Cust', filter: 'TRUE', columns: Q.getColumnsForData(st.tables[0]?.name || 'Cust'), actions: ['Edit'], updateMode: 'Updates', comment: '' }); expandedSliceId = id; Q.saveState(); Q.renderContent(); };
  window.__slcDel = (id) => { if (!confirm('Hapus slice ini?')) return; const st = Q.getState(); st.slices = st.slices.filter(s => s.id !== id); expandedSliceId = st.slices[0]?.id || null; Q.saveState(); Q.renderContent(); };
  window.__slcSet = (id, f, v) => { const s = Q.getState().slices.find(x => x.id === id); if (s) { s[f] = v; Q.saveState(); if (['sourceTable', 'updateMode', 'name'].includes(f)) Q.renderContent(); } };
  window.__slcToggleCol = (id, cn, ch) => { const s = Q.getState().slices.find(x => x.id === id); if (!s) return; s.columns = ch ? Array.from(new Set([...(s.columns || []), cn])) : (s.columns || []).filter(c => c !== cn); Q.saveState(); };
  window.__slcAddAct = (id) => { const s = Q.getState().slices.find(x => x.id === id); if (s) { (s.actions = s.actions || []).push('New Action'); Q.saveState(); Q.renderContent(); } };
  window.__slcSetAct = (id, i, v) => { const s = Q.getState().slices.find(x => x.id === id); if (s && s.actions) { s.actions[i] = v; Q.saveState(); } };
  window.__slcDelAct = (id, i) => { const s = Q.getState().slices.find(x => x.id === id); if (s && s.actions) { s.actions.splice(i, 1); Q.saveState(); Q.renderContent(); } };

  window.__usAdd = () => { Q.getState().userSettings.push({ name: `Option_${Q.getState().userSettings.length + 1}`, type: 'Text', formula: '', show: true, editable: true, require: false, initialValue: '', displayName: '', description: '' }); Q.saveState(); Q.renderContent(); };
  window.__usSet = (i, f, v) => { const st = Q.getState(); if (st.userSettings[i]) { st.userSettings[i][f] = v; Q.saveState(); } };
})();