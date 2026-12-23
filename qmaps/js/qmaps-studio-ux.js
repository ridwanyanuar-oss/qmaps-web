// =========================================================================
// QMAPS MASTER STUDIO — UX MODULE (ALL ACCORDION + LIVE APPLY KE PORTAL)
// File: qmaps/js/qmaps-studio-ux.js
// =========================================================================
(function () {
  window.__QMS_UX_READY__ = true;
  const Q = window.QMS || (window.QMS = {});

  const VIEW_TYPES = [
    { id: 'calendar', label: 'calendar', icon: '📅' }, { id: 'deck', label: 'deck', icon: '🗂' },
    { id: 'table', label: 'table', icon: '⊞' }, { id: 'gallery', label: 'gallery', icon: '⊞' },
    { id: 'detail', label: 'detail', icon: '◫' }, { id: 'map', label: 'map', icon: '📍' },
    { id: 'chart', label: 'chart', icon: '📊' }, { id: 'dashboard', label: 'dashboard', icon: '▦' },
    { id: 'form', label: 'form', icon: '📝' }, { id: 'onboarding', label: 'onboarding', icon: '▯' },
    { id: 'card', label: 'card', icon: '🃏' }
  ];
  const VIEW_POSITIONS = ['first', 'next', 'middle', 'later', 'last', 'menu', 'ref'];
  const COLORS = ['#1a73e8', '#ef4444', '#f59e0b', '#10b981', '#ea580c', '#ec4899', '#8b5cf6', '#06b6d4', '#1e293b'];
  const ICONS = ['★', '☆', '❤', '●', '✓', '⊘', '📍', '⚑', '⚡', '🔒', '⚠', '👤', '📦', '💰'];

  let expandedViewId = null;
  let expandedRuleId = null;
  let locSearch = '';

  // Terapkan langsung Brand (warna utama, font, ukuran teks) ke Q-MAPS Portal
  Q.applyLiveUx = function () {
    const st = Q.getState();
    const b = st.uxBrand || {};
    const o = st.uxOptions || {};
    let styleEl = document.getElementById('qmsLiveUxStyle');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'qmsLiveUxStyle';
      document.head.appendChild(styleEl);
    }
    const primary = b.primaryColor || '#1a73e8';
    const fontFamily = o.fontStyle ? `"${o.fontStyle}", sans-serif` : '';
    const fontSize = o.textSize ? `${o.textSize}px` : '';
    styleEl.textContent = `
      :root { --qms-primary: ${primary}; }
      #appShell header, #appShell .bg-\\[\\#1a73e8\\] { background-color: ${primary} !important; }
      #appShell { ${fontFamily ? `font-family: ${fontFamily};` : ''} ${fontSize ? `font-size: ${fontSize};` : ''} }
    `;
  };

  function toggleRow(label, desc, checked, onchangeJs) {
    return `<div class="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-2 items-center py-2">
      <div><div class="font-bold text-slate-800">${label}</div>${desc ? `<div class="text-[10.5px] text-slate-400">${desc}</div>` : ''}</div>
      <label class="inline-flex items-center gap-2 cursor-pointer w-fit">
        <input type="checkbox" ${checked ? 'checked' : ''} onchange="${onchangeJs}" class="w-4 h-4 accent-[#1a73e8]" />
        <span class="text-[11px] font-semibold ${checked ? 'text-[#1a73e8]' : 'text-slate-400'}">${checked ? 'ON' : 'OFF'}</span>
      </label>
    </div>`;
  }

  Q.renderUxPanel = function (el, subTab) {
    const st = Q.getState();
    const esc = Q.esc;
    const acc = Q.accordion;

    // 1. VIEWS
    if (subTab === 'views') {
      const sources = Q.getDataSources();
      const grouped = {};
      st.views.forEach(v => { const k = v.data || 'Cust'; (grouped[k] = grouped[k] || []).push(v); });
      const cardsHtml = Object.entries(grouped).map(([dataName, views]) => {
        const isSlice = (st.slices || []).some(s => s.name === dataName);
        return `<div class="space-y-2">
          <div class="flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-500 pt-1"><span>${isSlice ? '∇' : '🗄'}</span><span>${esc(dataName)} ${isSlice ? '(slice)' : '(table)'}</span></div>
          <div class="flex flex-wrap gap-2">${views.map(v => {
            const isOpen = expandedViewId === v.id;
            const tm = VIEW_TYPES.find(t => t.id === v.type) || VIEW_TYPES[0];
            return `<button type="button" onclick="window.__uxToggleView('${esc(v.id)}')" class="flex items-center gap-2.5 px-3 py-2 rounded border text-left cursor-pointer min-w-[200px] ${isOpen ? 'bg-[#e8f0fe] border-[#1a73e8]' : 'bg-[#f8f9fa] border-slate-300 hover:bg-slate-100'}">
              <span class="text-base">${tm.icon}</span>
              <div class="min-w-0"><div class="text-[12px] font-bold text-slate-800 truncate">${esc(v.name)}</div><div class="text-[10px] text-slate-500 truncate">data: <b>${esc(v.data)}</b> • type: <b>${esc(v.type)}</b></div></div>
            </button>`;
          }).join('')}</div>
        </div>`;
      }).join('');

      const av = st.views.find(v => v.id === expandedViewId) || null;
      let editorHtml = '';
      if (av) {
        const cols = Q.getColumnsForData(av.data);
        const colOpts = (sel) => cols.map(c => `<option value="${esc(c)}" ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('');
        editorHtml = `<div class="mt-3 border border-slate-300 rounded-md bg-white overflow-hidden">
          <div class="px-4 py-2.5 bg-[#f8f9fa] border-b border-slate-200 flex items-center justify-between cursor-pointer" onclick="window.__uxToggleView('${esc(av.id)}')">
            <div class="flex items-center gap-2"><span class="text-slate-400 text-xs">▾</span><div><div class="text-[12.5px] font-bold text-slate-800">${esc(av.name)}</div><div class="text-[10px] text-slate-500">data: ${esc(av.data)} • type: ${esc(av.type)} • position: ${esc(av.position)}</div></div></div>
            <div class="flex gap-1.5" onclick="event.stopPropagation()">
              <button type="button" onclick="window.__uxDupView('${esc(av.id)}')" class="px-2.5 py-1 rounded border bg-white text-[10.5px] font-bold cursor-pointer">Duplicate</button>
              <button type="button" onclick="window.__uxDelView('${esc(av.id)}')" class="px-2.5 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[10.5px] font-bold cursor-pointer">Delete</button>
            </div>
          </div>
          <div class="p-4 space-y-4 text-[12px]">
            <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2 items-center"><div class="font-bold">View name</div><input value="${esc(av.name)}" onchange="window.__uxSetView('name',this.value)" class="max-w-md px-3 py-1.5 border rounded bg-[#f8f9fa]" /></div>
            <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2 items-center"><div class="font-bold">For this data</div><select onchange="window.__uxSetView('data',this.value)" class="max-w-md px-3 py-1.5 border rounded bg-white">${sources.map(s => `<option value="${esc(s)}" ${s === av.data ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
            <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2 items-start"><div class="font-bold">View type</div><div class="flex flex-wrap gap-1.5 max-w-lg">${VIEW_TYPES.map(t => `<button type="button" onclick="window.__uxSetView('type','${t.id}')" class="w-[62px] py-2 px-1 rounded border flex flex-col items-center gap-1 cursor-pointer text-[10px] ${av.type === t.id ? 'bg-[#e8f0fe] border-[#1a73e8] text-[#1a73e8] font-bold' : 'bg-white border-slate-300 text-slate-600'}"><span class="text-[15px] leading-none">${t.icon}</span><span>${t.label}</span></button>`).join('')}</div></div>
            <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2 items-center"><div class="font-bold">Position</div><div class="inline-flex flex-wrap rounded border border-slate-300 overflow-hidden w-fit">${VIEW_POSITIONS.map(p => `<button type="button" onclick="window.__uxSetView('position','${p}')" class="px-3 py-1.5 text-[11px] border-r last:border-r-0 border-slate-300 cursor-pointer ${av.position === p ? 'bg-[#e8f0fe] text-[#1a73e8] font-bold' : 'bg-white text-slate-600'}">${p}</button>`).join('')}</div></div>
            ${acc('vw_opts', 'View Options', `
              <div class="space-y-3">
                ${toggleRow('Use Card Layout', 'Use a card view to layout header items.', av.useCardLayout, "window.__uxSetView('useCardLayout', this.checked)")}
                <div class="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-2 items-center"><div class="font-bold">Main Image</div><select onchange="window.__uxSetView('mainImage',this.value)" class="max-w-md px-3 py-1.5 border rounded bg-white"><option value="None">None</option>${colOpts(av.mainImage)}</select></div>
                <div class="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-2 items-start"><div class="font-bold">Header columns</div><div class="space-y-1.5 max-w-md">${(av.headerColumns || []).map((c, i) => `<div class="flex gap-1.5"><select onchange="window.__uxSetListCol('headerColumns',${i},this.value)" class="flex-1 px-2.5 py-1 border rounded">${colOpts(c)}</select><button type="button" onclick="window.__uxDelListCol('headerColumns',${i})" class="w-8 border rounded text-rose-600 cursor-pointer">🗑</button></div>`).join('')}<button type="button" onclick="window.__uxAddListCol('headerColumns')" class="px-3 py-1 rounded border bg-white text-[#1a73e8] text-[11px] font-bold cursor-pointer">Add</button></div></div>
                <div class="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-2 items-start"><div class="font-bold">Quick edit columns</div><div class="space-y-1.5 max-w-md">${(av.quickEditColumns || []).map((c, i) => `<div class="flex gap-1.5"><select onchange="window.__uxSetListCol('quickEditColumns',${i},this.value)" class="flex-1 px-2.5 py-1 border rounded">${colOpts(c)}</select><button type="button" onclick="window.__uxDelListCol('quickEditColumns',${i})" class="w-8 border rounded text-rose-600 cursor-pointer">🗑</button></div>`).join('')}<button type="button" onclick="window.__uxAddListCol('quickEditColumns')" class="px-3 py-1 rounded border bg-white text-[#1a73e8] text-[11px] font-bold cursor-pointer">Add</button></div></div>
              </div>`, false)}
          </div>
        </div>`;
      }
      el.innerHTML = `<div class="max-w-5xl space-y-3 pb-8"><div class="flex justify-between pb-2 border-b"><div class="text-[12px] font-bold">Primary &amp; Ref Views (${st.views.length})</div><button type="button" onclick="window.__uxNewView()" class="px-3 py-1 rounded bg-[#1a73e8] text-white text-[11px] font-bold cursor-pointer">+ New View</button></div>${cardsHtml}${editorHtml}</div>`;
      return;
    }

    // 2. BRAND (Semua Accordion)
    if (subTab === 'brand') {
      const b = st.uxBrand;
      const themeBody = `
        <div class="space-y-4">
          <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 items-center">
            <div><div class="font-bold">Theme</div><div class="text-[10.5px] text-slate-400">Light / Dark contrast</div></div>
            <div class="flex gap-2">${['light', 'dark'].map(t => `<button type="button" onclick="window.__uxSetBrand('theme','${t}')" class="w-16 h-16 rounded border flex flex-col items-center justify-center gap-1 cursor-pointer ${b.theme === t ? 'border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8] font-bold' : 'border-slate-300 bg-white text-slate-600'}"><span class="text-lg">${t === 'light' ? '☀' : '☾'}</span><span class="text-[10px] capitalize">${t}</span></button>`).join('')}</div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 items-center">
            <div><div class="font-bold">Primary color</div><div class="text-[10.5px] text-slate-400">Langsung diterapkan ke portal</div></div>
            <div class="flex flex-wrap items-center gap-2">
              ${COLORS.map(c => `<button type="button" onclick="window.__uxSetBrand('primaryColor','${c}')" class="w-6 h-6 rounded-full cursor-pointer flex items-center justify-center text-white text-[10px] ${b.primaryColor === c ? 'ring-2 ring-offset-1 ring-slate-800' : ''}" style="background:${c}">${b.primaryColor === c ? '✓' : ''}</button>`).join('')}
              <input type="color" value="${esc(b.primaryColor)}" onchange="window.__uxSetBrand('primaryColor',this.value)" class="w-7 h-7 rounded cursor-pointer border" />
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 items-center"><div class="font-bold">App logo</div><input value="${esc(b.appLogo)}" onchange="window.__uxSetBrand('appLogo',this.value)" class="max-w-md px-3 py-1.5 border rounded font-mono text-[11px]" /></div>
          <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 items-center"><div class="font-bold">Launch image</div><input value="${esc(b.launchImage)}" onchange="window.__uxSetBrand('launchImage',this.value)" class="max-w-md px-3 py-1.5 border rounded font-mono text-[11px]" /></div>
          <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-3 items-center"><div class="font-bold">Background image</div><input value="${esc(b.bgImage)}" onchange="window.__uxSetBrand('bgImage',this.value)" class="max-w-md px-3 py-1.5 border rounded font-mono text-[11px]" /></div>
        </div>`;

      const hfBody = `
        <div class="space-y-1">
          ${toggleRow('Show view name in header', 'Does not apply in Desktop mode.', b.showViewNameInHeader, "window.__uxSetBrand('showViewNameInHeader', this.checked)")}
          ${toggleRow('Show logo in header', '', b.showLogoInHeader, "window.__uxSetBrand('showLogoInHeader', this.checked)")}
          ${toggleRow('Hide menu and search buttons', '', b.hideMenuAndSearch, "window.__uxSetBrand('hideMenuAndSearch', this.checked)")}
          <div class="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-2 items-center pt-2">
            <div class="font-bold">Style</div>
            <div class="inline-flex rounded border border-slate-300 overflow-hidden w-fit">
              ${['light', 'solid', 'accent'].map(s => `<button type="button" onclick="window.__uxSetBrand('headerStyle','${s}')" class="px-3 py-1 text-[11px] capitalize border-r last:border-r-0 cursor-pointer ${b.headerStyle === s ? 'bg-[#e8f0fe] text-[#1a73e8] font-bold' : 'bg-white text-slate-600'}">${s}</button>`).join('')}
            </div>
          </div>
        </div>`;

      el.innerHTML = `<div class="max-w-4xl space-y-2.5 text-[12px] pb-8">
        <div class="text-slate-500">Customize the look and feel of your app.</div>
        ${acc('brand_theme', 'Theme, Color &amp; Images', themeBody, true)}
        ${acc('brand_hf', 'Header &amp; Footer', hfBody, false)}
      </div>`;
      return;
    }

    // 3. FORMAT RULES
    if (subTab === 'formatrules') {
      const sources = Q.getDataSources();
      el.innerHTML = `<div class="max-w-4xl space-y-2.5 text-[12px] pb-8">
        <div class="flex justify-between items-center pb-2 border-b">
          <span class="font-bold text-slate-700">Format Rules (${st.uxFormatRules.length})</span>
          <button type="button" onclick="window.__frNew()" class="px-3 py-1 rounded bg-[#1a73e8] text-white text-[11px] font-bold cursor-pointer">+ New Format Rule</button>
        </div>
        ${st.uxFormatRules.map(r => {
          const isOpen = expandedRuleId === r.id;
          return `<div class="border border-slate-300 rounded-md bg-white overflow-hidden">
            <div onclick="window.__frToggle('${esc(r.id)}')" class="px-4 py-2.5 bg-[#f8f9fa] hover:bg-slate-100 flex items-center justify-between cursor-pointer ${r.enabled === false ? 'opacity-50' : ''}">
              <div class="flex items-center gap-2.5">
                <span class="text-slate-400 text-xs">${isOpen ? '▾' : '▸'}</span>
                <span class="text-base" style="color:${esc(r.highlightColor || '#1e293b')}">${esc(r.icon || '★')}</span>
                <div><div class="font-bold text-slate-800">${esc(r.name)}</div><div class="text-[10px] text-slate-500">condition: <code class="text-[#1967d2]">${esc(r.condition)}</code></div></div>
              </div>
              <div class="flex items-center gap-1" onclick="event.stopPropagation()">
                <button type="button" onclick="window.__frDup('${esc(r.id)}')" class="px-2 py-0.5 rounded border bg-white text-[10px] font-bold cursor-pointer">Copy</button>
                <button type="button" onclick="window.__frToggleEn('${esc(r.id)}')" class="px-2 py-0.5 rounded border bg-white text-[10px] font-bold cursor-pointer">${r.enabled === false ? 'Enable' : 'Disable'}</button>
                <button type="button" onclick="window.__frDel('${esc(r.id)}')" class="px-2 py-0.5 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[10px] font-bold cursor-pointer">Delete</button>
              </div>
            </div>
            ${isOpen ? `<div class="p-4 space-y-3 border-t border-slate-200">
              <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2 items-center"><label class="font-bold">Rule name</label><input value="${esc(r.name)}" onchange="window.__frSet('${esc(r.id)}','name',this.value)" class="max-w-md px-3 py-1.5 border rounded bg-[#f8f9fa]" /></div>
              <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2 items-center"><label class="font-bold">For this data</label><select onchange="window.__frSet('${esc(r.id)}','data',this.value)" class="max-w-md px-3 py-1.5 border rounded bg-white">${sources.map(s => `<option value="${esc(s)}" ${s === r.data ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
              <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2 items-center"><label class="font-bold">If this condition is true</label><input value="${esc(r.condition)}" onchange="window.__frSet('${esc(r.id)}','condition',this.value)" class="px-3 py-1.5 border rounded font-mono text-[#1967d2]" /></div>
              <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2 items-center"><label class="font-bold">Icon</label><div class="flex flex-wrap gap-1">${ICONS.map(ic => `<button type="button" onclick="window.__frSet('${esc(r.id)}','icon','${ic}')" class="w-7 h-7 rounded border cursor-pointer ${r.icon === ic ? 'bg-[#e8f0fe] border-[#1a73e8]' : 'bg-white border-slate-200'}">${ic}</button>`).join('')}</div></div>
              <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2 items-center"><label class="font-bold">Highlight color</label><div class="flex flex-wrap items-center gap-1.5">${COLORS.map(c => `<button type="button" onclick="window.__frSet('${esc(r.id)}','highlightColor','${c}')" class="w-5 h-5 rounded-full cursor-pointer ${r.highlightColor === c ? 'ring-2 ring-offset-1 ring-slate-800' : ''}" style="background:${c}"></button>`).join('')}</div></div>
              <div class="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2 items-center"><label class="font-bold">Text color</label><div class="flex flex-wrap items-center gap-1.5">${COLORS.map(c => `<button type="button" onclick="window.__frSet('${esc(r.id)}','textColor','${c}')" class="w-5 h-5 rounded-full cursor-pointer ${r.textColor === c ? 'ring-2 ring-offset-1 ring-slate-800' : ''}" style="background:${c}"></button>`).join('')}</div></div>
            </div>` : ''}
          </div>`;
        }).join('')}
      </div>`;
      return;
    }

    // 4. OPTIONS (Semua Accordion — Default tertutup rapi)
    if (subTab === 'options') {
      const o = st.uxOptions;
      el.innerHTML = `<div class="max-w-4xl space-y-2.5 text-[12px] pb-8">
        <div class="text-slate-500">Provide default settings to control the user experience across the entire app.</div>
        ${acc('opt_general', 'General', `
          <div class="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-2 items-center pb-2">
            <div><div class="font-bold">Starting view</div><div class="text-[10.5px] text-slate-400">What view appears when app starts.</div></div>
            <select onchange="window.__uxSetOpt('startingView',this.value)" class="max-w-md px-3 py-1.5 border rounded bg-white">
              ${st.views.map(v => `<option value="${esc(v.name)}" ${v.name === o.startingView ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
            </select>
          </div>
          ${toggleRow('Start with About', 'Show About pane when app starts.', o.startWithAbout, "window.__uxSetOpt('startWithAbout',this.checked)")}
          ${toggleRow('Show name and email in side menu', '', o.showNameEmailSide, "window.__uxSetOpt('showNameEmailSide',this.checked)")}
          ${toggleRow('Pull to refresh', 'Dragging down initiates sync.', o.pullToRefresh, "window.__uxSetOpt('pullToRefresh',this.checked)")}
          ${toggleRow('Preview new features', '', o.previewNewFeatures, "window.__uxSetOpt('previewNewFeatures',this.checked)")}
          ${toggleRow('New mobile framework (preview)', '', o.newMobileFramework, "window.__uxSetOpt('newMobileFramework',this.checked)")}
          ${toggleRow('Desktop design', 'Optimize for desktop browsers.', o.desktopDesign, "window.__uxSetOpt('desktopDesign',this.checked)")}
        `, false)}
        ${acc('opt_sysbtn', 'System Buttons', `
          ${toggleRow('Allow five views in bottom nav bar', '', o.allowFiveViews, "window.__uxSetOpt('allowFiveViews',this.checked)")}
          ${toggleRow('Disable share button', '', o.disableShareButton, "window.__uxSetOpt('disableShareButton',this.checked)")}
          ${toggleRow('Allow users to provide feedback', '', o.allowFeedback, "window.__uxSetOpt('allowFeedback',this.checked)")}
        `, false)}
        ${acc('opt_fonts', 'Fonts', `
          <div class="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-2 items-center pb-3">
            <div class="font-bold">Font style</div>
            <select onchange="window.__uxSetOpt('fontStyle',this.value)" class="max-w-xs px-3 py-1.5 border rounded bg-white">
              ${['Roboto', 'Roboto Condensed', 'Open Sans', 'Lato', 'Inter'].map(f => `<option value="${f}" ${o.fontStyle === f ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-2 items-center">
            <div class="font-bold">Text size</div>
            <div class="inline-flex items-center border border-slate-300 rounded overflow-hidden w-fit">
              <button type="button" onclick="window.__uxSetOpt('textSize', Math.max(10, (${o.textSize || 16}) - 1))" class="px-3 py-1 bg-slate-50 hover:bg-slate-100 font-bold cursor-pointer">-</button>
              <span class="px-4 py-1 font-mono font-bold">${o.textSize || 16}</span>
              <button type="button" onclick="window.__uxSetOpt('textSize', Math.min(28, (${o.textSize || 16}) + 1))" class="px-3 py-1 bg-slate-50 hover:bg-slate-100 font-bold cursor-pointer">+</button>
            </div>
          </div>
        `, false)}
        ${acc('opt_forms', 'Forms', `
          <div class="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-2 items-center pb-3">
            <div class="font-bold">Form page style</div>
            <div class="inline-flex rounded border border-slate-300 overflow-hidden w-fit">
              ${['Simple', 'Page Count', 'Tabs'].map(p => `<button type="button" onclick="window.__uxSetOpt('formPageStyle','${p}')" class="px-4 py-1 text-[11px] border-r last:border-r-0 cursor-pointer ${o.formPageStyle === p ? 'bg-[#e8f0fe] text-[#1a73e8] font-bold' : 'bg-white text-slate-600'}">${p}</button>`).join('')}
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-2 items-center pb-2">
            <div class="font-bold">Form style</div>
            <div class="inline-flex rounded border border-slate-300 overflow-hidden w-fit">
              ${['Default', 'Side-by-side'].map(p => `<button type="button" onclick="window.__uxSetOpt('formStyle','${p}')" class="px-4 py-1 text-[11px] border-r last:border-r-0 cursor-pointer ${o.formStyle === p ? 'bg-[#e8f0fe] text-[#1a73e8] font-bold' : 'bg-white text-slate-600'}">${p}</button>`).join('')}
            </div>
          </div>
          ${toggleRow('Hide form numbering', '', o.hideFormNumbering, "window.__uxSetOpt('hideFormNumbering',this.checked)")}
          ${toggleRow('Advance forms automatically', '', o.advanceFormsAuto, "window.__uxSetOpt('advanceFormsAuto',this.checked)")}
          ${toggleRow('Apply show-if constraints universally', '', o.applyShowIfUniversally, "window.__uxSetOpt('applyShowIfUniversally',this.checked)")}
        `, false)}
      </div>`;
      return;
    }

    // 5. LOCALIZE (Accordion)
    if (subTab === 'localize') {
      const entries = Object.entries(st.uxLocalize || {}).filter(([k]) => !locSearch || k.toLowerCase().includes(locSearch.toLowerCase()));
      const locBody = `
        <div class="space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <input value="${esc(locSearch)}" oninput="window.__locSearch(this.value)" placeholder="Search system text..." class="w-full max-w-xs px-3 py-1 border rounded bg-white text-[11.5px]" />
            <div class="flex gap-1.5">
              <button type="button" onclick="window.__locCopy()" class="px-2.5 py-1 rounded border bg-white text-[#1a73e8] text-[10.5px] font-bold cursor-pointer">Copy</button>
              <button type="button" onclick="window.__locPaste()" class="px-2.5 py-1 rounded border bg-white text-[#1a73e8] text-[10.5px] font-bold cursor-pointer">Paste</button>
            </div>
          </div>
          <div class="divide-y divide-slate-200 max-h-[60vh] overflow-y-auto border rounded">
            ${entries.map(([k, val]) => `<div class="px-3 py-2 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-2 items-center hover:bg-slate-50">
              <div class="font-semibold text-slate-700">${esc(k)}</div>
              <input value="${esc(val)}" onchange="window.__locSet('${esc(k)}',this.value)" class="max-w-md px-3 py-1 border border-slate-300 rounded bg-[#f8f9fa] focus:bg-white text-[11.5px]" />
            </div>`).join('')}
          </div>
        </div>`;
      el.innerHTML = `<div class="max-w-4xl space-y-2.5 text-[12px] pb-8">${acc('ux_localize_box', 'Customize System Text', locBody, true)}</div>`;
      return;
    }

    // 6. SIDEBAR MENU (Live Toggle Q-MAPS)
    const cfg = Q.loadJson(Q.MENU_CFG_KEY, {});
    const leaves = Array.from(document.querySelectorAll('#leftTreeMenuSidebar [data-sidebar-leaf]'))
      .map(b => ({ key: b.getAttribute('data-sidebar-leaf') || '', label: (b.innerText || '').trim() }))
      .filter(x => x.key && x.key !== 'system-arch' && x.key !== 'qmaps-studio');
    const menuBody = `<div class="space-y-1.5">${leaves.map(l => {
      const nid = `menu_${l.key.replace(/[^a-zA-Z0-9_]/g, '_')}`;
      const cur = cfg[nid] || { enabled: true };
      return `<div class="flex items-center justify-between p-2 border rounded bg-white text-xs"><span>${esc(l.label)}</span><input type="checkbox" ${cur.enabled !== false ? 'checked' : ''} onchange="window.__asSaveMenu('${nid}', this.checked)" class="w-4 h-4 accent-[#1a73e8]" /></div>`;
    }).join('')}</div>`;
    el.innerHTML = `<div class="max-w-2xl pb-8">${acc('ux_sidebar_menu', `Sidebar Menu Visibility (${leaves.length})`, menuBody, true)}</div>`;
  };

  // Global Handlers
  window.__uxToggleView = (id) => { expandedViewId = expandedViewId === id ? null : id; Q.renderContent(); };
  window.__uxNewView = () => { const st = Q.getState(); const id = 'vw_' + Date.now().toString(36); st.views.push({ id, name: `New View ${st.views.length + 1}`, data: Q.getDataSources()[0] || 'Cust', type: 'table', position: 'menu', useCardLayout: false, mainImage: 'None', headerColumns: [], quickEditColumns: [] }); expandedViewId = id; Q.saveState(); Q.renderContent(); };
  window.__uxDupView = (id) => { const st = Q.getState(); const src = st.views.find(v => v.id === id); if (!src) return; const cp = JSON.parse(JSON.stringify(src)); cp.id = 'vw_' + Date.now().toString(36); cp.name += ' Copy'; st.views.push(cp); expandedViewId = cp.id; Q.saveState(); Q.renderContent(); };
  window.__uxDelView = (id) => { if (!confirm('Hapus view ini?')) return; const st = Q.getState(); st.views = st.views.filter(v => v.id !== id); expandedViewId = st.views[0]?.id || null; Q.saveState(); Q.renderContent(); };
  window.__uxSetView = (f, v) => { const vw = Q.getState().views.find(x => x.id === expandedViewId); if (vw) { vw[f] = v; Q.saveState(); Q.renderContent(); } };
  window.__uxAddListCol = (lf) => { const vw = Q.getState().views.find(x => x.id === expandedViewId); if (!vw) return; (vw[lf] = vw[lf] || []).push(Q.getColumnsForData(vw.data)[0] || ''); Q.saveState(); Q.renderContent(); };
  window.__uxSetListCol = (lf, i, v) => { const vw = Q.getState().views.find(x => x.id === expandedViewId); if (vw && vw[lf]) { vw[lf][i] = v; Q.saveState(); } };
  window.__uxDelListCol = (lf, i) => { const vw = Q.getState().views.find(x => x.id === expandedViewId); if (vw && vw[lf]) { vw[lf].splice(i, 1); Q.saveState(); Q.renderContent(); } };

  window.__uxSetBrand = (k, v) => { Q.getState().uxBrand[k] = v; Q.saveState(); Q.applyLiveUx(); Q.renderContent(); };
  window.__uxSetOpt = (k, v) => { Q.getState().uxOptions[k] = v; Q.saveState(); Q.applyLiveUx(); Q.renderContent(); };

  window.__frToggle = (id) => { expandedRuleId = expandedRuleId === id ? null : id; Q.renderContent(); };
  window.__frNew = () => { const st = Q.getState(); const id = 'fr_' + Date.now().toString(36); st.uxFormatRules.unshift({ id, name: 'New Rule', data: st.tables[0]?.name || 'Cust', condition: 'TRUE', columns: [], icon: '★', highlightColor: '#1a73e8', textColor: '#1e293b', enabled: true }); expandedRuleId = id; Q.saveState(); Q.renderContent(); };
  window.__frDup = (id) => { const st = Q.getState(); const src = st.uxFormatRules.find(r => r.id === id); if (!src) return; const cp = JSON.parse(JSON.stringify(src)); cp.id = 'fr_' + Date.now().toString(36); cp.name += ' Copy'; st.uxFormatRules.unshift(cp); expandedRuleId = cp.id; Q.saveState(); Q.renderContent(); };
  window.__frToggleEn = (id) => { const r = Q.getState().uxFormatRules.find(x => x.id === id); if (r) { r.enabled = r.enabled === false; Q.saveState(); Q.renderContent(); } };
  window.__frDel = (id) => { if (!confirm('Hapus format rule ini?')) return; const st = Q.getState(); st.uxFormatRules = st.uxFormatRules.filter(r => r.id !== id); expandedRuleId = st.uxFormatRules[0]?.id || null; Q.saveState(); Q.renderContent(); };
  window.__frSet = (id, f, v) => { const r = Q.getState().uxFormatRules.find(x => x.id === id); if (r) { r[f] = v; Q.saveState(); Q.renderContent(); } };

  window.__locSearch = (v) => { locSearch = v; Q.renderContent(); };
  window.__locSet = (k, v) => { Q.getState().uxLocalize[k] = v; Q.saveState(); };
  window.__locCopy = () => navigator.clipboard?.writeText(JSON.stringify(Q.getState().uxLocalize, null, 2)).then(() => Q.notify('Localizations disalin!', 'info'));
  window.__locPaste = () => { const raw = prompt('Paste JSON localizations:'); if (!raw) return; try { Object.assign(Q.getState().uxLocalize, JSON.parse(raw)); Q.saveState(); Q.renderContent(); Q.notify('Localizations diperbarui!'); } catch (_) { Q.notify('Format JSON tidak valid.', 'error'); } };
  window.__asSaveMenu = (nid, en) => { const cfg = Q.loadJson(Q.MENU_CFG_KEY, {}); cfg[nid] = { enabled: en, updatedAt: Date.now() }; Q.saveJson(Q.MENU_CFG_KEY, cfg); if (window.applyQmapsLiveMenuConfig) window.applyQmapsLiveMenuConfig(); };
})();