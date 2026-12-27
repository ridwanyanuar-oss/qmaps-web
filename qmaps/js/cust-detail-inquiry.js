// =========================================================================
// QMAPS MODULE: CUST DETAIL INQUIRY (#tab-database) — STANDALONE qmaps-server (34 KOLOM)
// File: qmaps/js/cust-detail-inquiry.js
// =========================================================================
(function () {
  if (window.__QMAPS_CUST_INQUIRY_LOADED__) return;
  window.__QMAPS_CUST_INQUIRY_LOADED__ = true;

  const API_URL = '/api/cust_detail';
  const SYNC_URL = '/api/sync/cust_detail';
  const SYNC_TOKEN = 'QMAPS_SYNC_2027';
  const ACTION_PASSWORD = '20210005';

  // 34 Kolom persis sesuai file Cust_Detail.xlsx (A s/d AH)
  const CUST_DETAIL_HEADERS = [
    'Amo', 'Ws. Name', 'Region', 'City', 'MD Region', 'MD Area',
    'Customer', 'Company', 'Repre.', 'MDM BP No.', 'Address', 'Phone',
    'Ch', 'Cycle', 'Kpp Status', 'Package', 'Prov', 'Kab',
    'Kec', 'Kel', 'Latlong', 'Leader Name', 'SR Nik', 'SR Name',
    'RTW', 'Profile', 'Virtual OTP', 'Salesman OTP', 'OTP Status',
    'Ktp', 'Nik Ktp', 'Trigger_WA', 'OTP_Kirim', 'OTP_Balasan'
  ];

  // Pemetaan header -> key objek JSON dari qmaps-server
  const HEADER_TO_KEY = {
    'Amo': 'amo',
    'Ws. Name': 'ws_name',
    'Region': 'region',
    'City': 'city',
    'MD Region': 'md_region',
    'MD Area': 'md_area',
    'Customer': 'customer',
    'Company': 'company',
    'Repre.': 'repre',
    'MDM BP No.': 'mdm_bp_no',
    'Address': 'address',
    'Phone': 'phone',
    'Ch': 'ch',
    'Cycle': 'cycle',
    'Kpp Status': 'kpp_status',
    'Package': 'package',
    'Prov': 'prov',
    'Kab': 'kab',
    'Kec': 'kec',
    'Kel': 'kel',
    'Latlong': 'latlong',
    'Leader Name': 'leader_name',
    'SR Nik': 'sr_nik',
    'SR Name': 'sr_name',
    'RTW': 'rtw',
    'Profile': 'profile',
    'Virtual OTP': 'virtual_otp',
    'Salesman OTP': 'salesman_otp',
    'OTP Status': 'otp_status',
    'Ktp': 'ktp',
    'Nik Ktp': 'nik_ktp',
    'Trigger_WA': 'trigger_wa',
    'OTP_Kirim': 'otp_kirim',
    'OTP_Balasan': 'otp_balasan'
  };

  // Konfigurasi filter dropdown checklist searchable
  const MULTI_FILTER_IDS = [
    'dbFilterAmo',
    'dbFilterWh',
    'dbFilterRegion',
    'dbFilterChannel',
    'dbFilterKpp',
    'dbFilterLeader'
  ];
  const multiFilterOptions = {};  // id -> [{ key, label }]
  const multiFilterSelected = {}; // id -> Set<string>
  MULTI_FILTER_IDS.forEach(id => {
    multiFilterOptions[id] = [];
    multiFilterSelected[id] = new Set();
  });

  let dbAllRows = [];
  let dbFilteredRows = [];
  let dbHasQueried = false;
  const DB_BATCH_LIMIT = 10000;
  let dbVisibleLimit = DB_BATCH_LIMIT;
  const DB_ROW_HEIGHT = 23;

  // State modal edit
  let editingRowRef = null;
  let editingOriginalData = {};
  let editingHasChanges = false;

  // State konfirmasi password
  let pwdModalCallback = null;

  // State floating profile card
  let activeProfileIdx = null;

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normHeader(h) {
    return String(h || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function getColWidth(colName) {
    const k = normHeader(colName);
    if (k === 'ADDRESS') return 210;
    if (k === 'LATLONG') return 165;
    if (k === 'COMPANY' || k === 'RTW') return 150;
    if (k === 'PROFILE' || k === 'KTP') return 120;
    if (k === 'WSNAME' || k === 'LEADERNAME' || k === 'SRNAME' || k === 'REPRE') return 125;
    if (k === 'PROV' || k === 'KAB' || k === 'KEC' || k === 'KEL') return 110;
    if (k === 'CYCLE' || k === 'PHONE' || k === 'NIKKTP') return 105;
    if (k === 'REGION' || k === 'CITY' || k === 'MDREGION' || k === 'MDAREA' || k === 'CH') return 72;
    return 98;
  }

  // Ekstrak koordinat valid dari kolom Latlong untuk tautan Google Maps
  function buildMapsUrlFromLatlong(rawVal) {
    const s = String(rawVal || '').trim();
    if (!s || s === '-') return '';
    if (/^https?:\/\//i.test(s)) return s;
    const m = s.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return '';
    const lat = parseFloat(m[1]);
    const lng = parseFloat(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '';
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return '';
    return `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
  }

  // Bersihkan parameter &signature=... dari URL AppSheet agar tidak error invalid signature
  function cleanImageUrl(rawVal) {
    const s = String(rawVal || '').trim();
    if (!s || !/^https?:\/\//i.test(s)) return '';
    if (/appsheet\.com/i.test(s)) {
      try {
        const u = new URL(s);
        u.searchParams.delete('signature');
        u.searchParams.delete('appVersion');
        return u.toString();
      } catch (_) {
        return s.replace(/[&?](signature|appVersion)=[^&]*/gi, '').replace(/\?&/, '?').replace(/\?$/, '');
      }
    }
    return s;
  }

  // SVG ikon lokasi 3D (pin emas di atas peta isometrik)
  function get3dLocationIconSvg(sizeClass = 'w-4.5 h-4.5', idSuffix = 'tbl') {
    const pGold = `qmapsPinGold_${idSuffix}`;
    const pHole = `qmapsPinHole_${idSuffix}`;
    const mBase = `qmapsMapBase_${idSuffix}`;
    return `
      <svg class="${sizeClass} drop-shadow-[0_1px_1px_rgba(0,0,0,0.28)]" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="${pGold}" x1="18" y1="6" x2="46" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#FFF07A"/>
            <stop offset="45%" stop-color="#F6BE23"/>
            <stop offset="100%" stop-color="#B87405"/>
          </linearGradient>
          <radialGradient id="${pHole}" cx="42%" cy="38%" r="60%">
            <stop offset="0%" stop-color="#8A6542"/>
            <stop offset="65%" stop-color="#4A2E14"/>
            <stop offset="100%" stop-color="#291708"/>
          </radialGradient>
          <linearGradient id="${mBase}" x1="8" y1="36" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#A6DA47"/>
            <stop offset="60%" stop-color="#6BB52D"/>
            <stop offset="100%" stop-color="#C89E4A"/>
          </linearGradient>
        </defs>
        <path d="M10 47.5 L30.5 59 Q32.5 60 34.5 59 L54 47.5 Q56 46.2 54 44.5 L34.5 34 Q32.5 33 30.5 34 L10 44.5 Q8 46.2 10 47.5 Z" fill="#9CA3AF" stroke="#6B7280" stroke-width="1.5"/>
        <path d="M11 45.2 L30.5 55.8 Q32 56.6 33.5 55.8 L53 45.2 Q54.5 44.2 53 43.2 L33.5 32.8 Q32 32 30.5 32.8 L11 43.2 Q9.5 44.2 11 45.2 Z" fill="url(#${mBase})" stroke="#E5E7EB" stroke-width="1.8"/>
        <path d="M17 42.2 L47 48.2 M25 36.2 L39 52.8 M16 47.8 L48 39.2" stroke="#F5E6B8" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M32 45 C32 45 19 31.8 19 20.5 C19 13 24.8 7 32 7 C39.2 7 45 13 45 20.5 C45 31.8 32 45 32 45 Z" fill="url(#${pGold})" stroke="#9C6002" stroke-width="1.4"/>
        <path d="M24 17.5 C24.5 13.5 27.6 10.6 31.5 10.2" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="32" cy="20.5" r="6.8" fill="url(#${pHole})" stroke="#C78812" stroke-width="1.2"/>
      </svg>
    `;
  }

  function getInitials(name) {
    const clean = String(name || '').trim().replace(/^\[.*?\]\s*/, '');
    if (!clean) return 'CS';
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  // =========================================================================
  // FLOATING PROFILE CARD (MENGAMBANG SEPERTI KOMENTAR SAAT KLIK 1x ROW)
  // =========================================================================
  function ensureFloatingProfileCard() {
    if (document.getElementById('dbFloatingProfileCard')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="dbFloatingProfileCard"
        onclick="event.stopPropagation()"
        ondblclick="event.stopPropagation()"
        class="hidden fixed z-[99990] w-[320px] max-w-[calc(100vw-20px)] rounded-xl bg-white border border-slate-300 shadow-[0_14px_38px_rgba(15,23,42,0.24)] overflow-hidden font-sans text-slate-800">
      </div>
    `);
  }

  window.closeCustDetailProfileCard = function () {
    activeProfileIdx = null;
    const card = document.getElementById('dbFloatingProfileCard');
    if (card) card.classList.add('hidden');
    document.querySelectorAll('#customerDatabaseTableBody tr[data-db-active="1"]').forEach(tr => {
      tr.removeAttribute('data-db-active');
      tr.classList.remove('bg-[#DBEAFE]');
    });
  };

  window.showCustDetailProfileCard = function (filteredIdx, event) {
    if (event) event.stopPropagation();
    const row = dbFilteredRows[filteredIdx];
    if (!row) return;

    ensureFloatingProfileCard();
    const card = document.getElementById('dbFloatingProfileCard');
    if (!card) return;

    // Jika mengklik baris yang sama saat card sudah terbuka, tutup saja
    if (activeProfileIdx === filteredIdx && !card.classList.contains('hidden')) {
      window.closeCustDetailProfileCard();
      return;
    }

    // Tandai baris aktif
    document.querySelectorAll('#customerDatabaseTableBody tr[data-db-active="1"]').forEach(tr => {
      tr.removeAttribute('data-db-active');
      tr.classList.remove('bg-[#DBEAFE]');
    });
    const clickedTr = event?.currentTarget;
    if (clickedTr) {
      clickedTr.setAttribute('data-db-active', '1');
      clickedTr.classList.add('bg-[#DBEAFE]');
    }
    activeProfileIdx = filteredIdx;

    const company = String(row.company || '-').trim();
    const customer = String(row.customer || '-').trim();
    const repre = String(row.repre || '-').trim();
    const phone = String(row.phone || '-').trim();
    const amo = String(row.amo || '-').trim();
    const wsName = String(row.ws_name || '-').trim();
    const region = String(row.region || '-').trim();
    const city = String(row.city || '-').trim();
    const ch = String(row.ch || '-').trim();
    const cycle = String(row.cycle || '-').trim();
    const kpp = String(row.kpp_status || '-').trim();
    const address = String(row.address || '-').trim();
    const prov = String(row.prov || '').trim();
    const kab = String(row.kab || '').trim();
    const kec = String(row.kec || '').trim();
    const kel = String(row.kel || '').trim();
    const leader = String(row.leader_name || '-').trim();
    const srName = String(row.sr_name || '-').trim();
    const srNik = String(row.sr_nik || '').trim();
    const otpStatus = String(row.otp_status || '-').trim();
    const latlong = String(row.latlong || '').trim();
    const profileRaw = String(row.profile || '').trim();

    const profileUrl = cleanImageUrl(profileRaw);
    const hasProfileUrl = Boolean(profileUrl);
    const mapsUrl = buildMapsUrlFromLatlong(latlong);
    const fullArea = [kel, kec, kab, prov].filter(Boolean).join(', ');
    const otpBadgeCls = /verified/i.test(otpStatus)
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : 'bg-slate-100 text-slate-600 border-slate-300';

    const avatarHtml = hasProfileUrl
      ? `<a href="${esc(profileUrl)}" target="_blank" rel="noopener noreferrer" title="Lihat foto profil" class="block w-11 h-11 rounded-full overflow-hidden border-2 border-white/80 shadow-sm shrink-0 bg-slate-200">
           <img src="${esc(profileUrl)}" alt="${esc(company)}" class="w-full h-full object-cover" onerror="this.style.display='none';this.parentElement.innerHTML='<div class=\\'w-full h-full flex items-center justify-center bg-sky-700 text-white font-extrabold text-xs\\'>${esc(getInitials(company))}</div>';" />
         </a>`
      : `<div class="w-11 h-11 rounded-full bg-gradient-to-br from-sky-400 to-blue-700 border-2 border-white/80 shadow-sm flex items-center justify-center text-white font-extrabold text-xs shrink-0">${esc(getInitials(company))}</div>`;

    const locActionHtml = mapsUrl
      ? `<a href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer"
           title="Buka lokasi di Google Maps"
           class="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-[10px] transition-colors shrink-0">
           ${get3dLocationIconSvg('w-4.5 h-4.5', 'card')}
           <span>Maps</span>
         </a>`
      : `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-400 text-[10px] shrink-0">No GPS</span>`;

    card.innerHTML = `
      <div class="px-3 py-2.5 bg-gradient-to-r from-[#1E3A5F] to-[#2B547E] text-white flex items-center gap-2.5">
        ${avatarHtml}
        <div class="min-w-0 flex-1">
          <div class="font-extrabold text-[11.5px] leading-tight truncate" title="${esc(company)}">${esc(company)}</div>
          <div class="flex items-center gap-1.5 mt-0.5 text-[10px] text-sky-100 font-mono">
            <span>${esc(customer)}</span>
            <span class="px-1.5 py-[1px] rounded-full border text-[9px] font-sans font-bold ${otpBadgeCls}">${esc(otpStatus || '-')}</span>
          </div>
        </div>
        <button type="button" onclick="window.closeCustDetailProfileCard()" title="Tutup"
          class="w-5 h-5 rounded-full bg-white/15 hover:bg-rose-500 text-white text-[10px] flex items-center justify-center cursor-pointer shrink-0 transition-colors">✕</button>
      </div>

      <div class="p-3 space-y-2 text-[10.5px]">
        <div class="flex flex-wrap items-center gap-1 text-[9.5px] font-bold">
          <span class="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">${esc(ch)}</span>
          <span class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">${esc(cycle)}</span>
          <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300">${esc(kpp)}</span>
        </div>

        <div class="grid grid-cols-[72px_1fr] gap-y-1 gap-x-2 leading-snug">
          <span class="text-slate-400 font-semibold">Pemilik</span>
          <span class="text-slate-800 font-semibold truncate" title="${esc(repre)}">${esc(repre)}</span>

          <span class="text-slate-400 font-semibold">Telepon</span>
          <span class="text-slate-800 font-mono">${esc(phone)}</span>

          <span class="text-slate-400 font-semibold">Area</span>
          <span class="text-slate-700 truncate" title="${esc(`${amo} / ${wsName} / ${region} ${city}`)}">${esc(wsName)} • ${esc(region)} (${esc(city)})</span>

          <span class="text-slate-400 font-semibold">Leader</span>
          <span class="text-slate-700 truncate" title="${esc(leader)}">${esc(leader)}</span>

          <span class="text-slate-400 font-semibold">Salesman</span>
          <span class="text-slate-700 truncate" title="${esc(`${srName} ${srNik}`)}">${esc(srName)}${srNik ? ` (${esc(srNik)})` : ''}</span>

          <span class="text-slate-400 font-semibold">Alamat</span>
          <span class="text-slate-600 line-clamp-2 break-words" title="${esc(address)}">${esc(address)}${fullArea ? `<br/><span class="text-[9.5px] text-slate-400">${esc(fullArea)}</span>` : ''}</span>
        </div>

        <div class="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            ${locActionHtml}
            ${latlong && latlong !== '-' ? `<span class="text-[9.5px] font-mono text-slate-400 truncate" title="${esc(latlong)}">${esc(latlong)}</span>` : ''}
          </div>
          <button type="button" onclick="window.closeCustDetailProfileCard(); window.openCustDetailEditModal(${filteredIdx});"
            class="px-2.5 py-1 rounded-md bg-[#24415E] hover:bg-blue-700 text-white font-bold text-[10px] cursor-pointer shrink-0 transition-colors">
            Edit
          </button>
        </div>
      </div>
    `;

    card.classList.remove('hidden');

    // Hitung posisi mengambang di dekat posisi klik dengan batas viewport
    const cardW = card.offsetWidth || 320;
    const cardH = card.offsetHeight || 270;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 12;

    let left = (event ? event.clientX : vw / 2) + 14;
    let top = (event ? event.clientY : vh / 2) + 10;

    if (left + cardW > vw - pad) left = Math.max(pad, (event ? event.clientX : vw) - cardW - 14);
    if (top + cardH > vh - pad) top = Math.max(pad, vh - cardH - pad);

    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  };

  // =========================================================================
  // KOMPONEN SEARCHABLE MULTI-SELECT CHECKLIST DROPDOWN
  // =========================================================================
  function buildMultiFilterHtml(id) {
    return `
      <div class="relative w-full" data-ms-wrap="${id}">
        <button type="button" id="${id}_btn" onclick="window.toggleCustDetailMultiDropdown('${id}', event)"
          class="w-full px-1.5 py-0.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-xs text-slate-700 text-left flex items-center justify-between gap-1 cursor-pointer focus:outline-none focus:border-blue-500">
          <span id="${id}_label" class="truncate text-[10.5px]">ALL</span>
          <span class="text-[9px] text-slate-400 shrink-0">▼</span>
        </button>
        <div id="${id}_panel" class="hidden absolute left-0 right-0 top-full mt-0.5 z-40 bg-white border border-slate-300 rounded-xs shadow-lg min-w-[180px]">
          <div class="p-1.5 border-b border-slate-200 bg-slate-50">
            <input type="text" id="${id}_search" oninput="window.renderCustDetailMultiOptions('${id}')" placeholder="Cari / ketik manual..."
              class="w-full px-2 py-0.5 bg-white border border-slate-300 rounded-xs text-[10px] text-slate-700 focus:outline-none focus:border-blue-500" />
            <div class="flex items-center justify-between mt-1 px-0.5 text-[9.5px] font-bold">
              <button type="button" onclick="window.setAllCustDetailMultiOptions('${id}', true)" class="text-blue-600 hover:underline cursor-pointer">Pilih Semua</button>
              <button type="button" onclick="window.setAllCustDetailMultiOptions('${id}', false)" class="text-rose-600 hover:underline cursor-pointer">Reset (ALL)</button>
            </div>
          </div>
          <div id="${id}_list" class="max-h-48 overflow-y-auto py-1 text-[10px] divide-y divide-slate-100"></div>
        </div>
      </div>
    `;
  }

  function closeAllMultiDropdowns(exceptId = '') {
    MULTI_FILTER_IDS.forEach(id => {
      if (id === exceptId) return;
      const panel = document.getElementById(`${id}_panel`);
      if (panel) panel.classList.add('hidden');
    });
  }

  function updateMultiFilterLabel(id) {
    const labelEl = document.getElementById(`${id}_label`);
    if (!labelEl) return;
    const sel = multiFilterSelected[id];
    const opts = multiFilterOptions[id] || [];
    if (!sel || sel.size === 0) {
      labelEl.textContent = 'ALL';
      labelEl.className = 'truncate text-[10.5px] text-slate-700';
      return;
    }
    if (sel.size === 1) {
      const onlyKey = [...sel][0];
      const found = opts.find(o => o.key === onlyKey);
      labelEl.textContent = found ? found.label : onlyKey;
      labelEl.className = 'truncate text-[10.5px] font-bold text-blue-700';
      return;
    }
    labelEl.textContent = `${sel.size} dipilih`;
    labelEl.className = 'truncate text-[10.5px] font-bold text-blue-700';
  }

  window.toggleCustDetailMultiDropdown = function (id, event) {
    if (event) event.stopPropagation();
    const panel = document.getElementById(`${id}_panel`);
    if (!panel) return;
    const isOpening = panel.classList.contains('hidden');
    closeAllMultiDropdowns(id);
    window.closeCustDetailProfileCard();
    panel.classList.toggle('hidden', !isOpening);
    if (isOpening) {
      window.renderCustDetailMultiOptions(id);
      const searchEl = document.getElementById(`${id}_search`);
      if (searchEl) setTimeout(() => searchEl.focus(), 30);
    }
  };

  window.renderCustDetailMultiOptions = function (id) {
    const listEl = document.getElementById(`${id}_list`);
    if (!listEl) return;
    const searchVal = (document.getElementById(`${id}_search`)?.value || '').trim().toUpperCase();
    const opts = multiFilterOptions[id] || [];
    const sel = multiFilterSelected[id];

    const filtered = searchVal
      ? opts.filter(o => o.label.toUpperCase().includes(searchVal) || o.key.includes(searchVal))
      : opts;

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="px-2.5 py-2 text-center text-slate-400">Tidak ditemukan</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(o => {
      const checked = sel.has(o.key) ? 'checked' : '';
      return `
        <label class="flex items-center gap-2 px-2 py-1 hover:bg-sky-50 cursor-pointer select-none">
          <input type="checkbox" ${checked} onchange="window.toggleCustDetailMultiItem('${id}', '${esc(o.key)}', this.checked)"
            class="w-3 h-3 rounded-xs border-slate-300 text-blue-600 cursor-pointer shrink-0" />
          <span class="truncate text-slate-700" title="${esc(o.label)}">${esc(o.label)}</span>
        </label>
      `;
    }).join('');
  };

  window.toggleCustDetailMultiItem = function (id, key, isChecked) {
    const sel = multiFilterSelected[id];
    if (!sel) return;
    if (isChecked) sel.add(key);
    else sel.delete(key);
    updateMultiFilterLabel(id);
    window.filterCustomerDatabase(true);
  };

  window.setAllCustDetailMultiOptions = function (id, selectAllVisible) {
    const sel = multiFilterSelected[id];
    if (!sel) return;
    if (!selectAllVisible) {
      sel.clear();
    } else {
      const searchVal = (document.getElementById(`${id}_search`)?.value || '').trim().toUpperCase();
      const opts = multiFilterOptions[id] || [];
      opts.forEach(o => {
        if (!searchVal || o.label.toUpperCase().includes(searchVal) || o.key.includes(searchVal)) {
          sel.add(o.key);
        }
      });
    }
    updateMultiFilterLabel(id);
    window.renderCustDetailMultiOptions(id);
    window.filterCustomerDatabase(true);
  };

  // Tutup dropdown checklist & floating profile card saat klik di luar / tekan Esc
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-ms-wrap]')) {
      closeAllMultiDropdowns('');
    }
    if (!e.target.closest('#dbFloatingProfileCard') && !e.target.closest('#customerDatabaseTableBody tr')) {
      window.closeCustDetailProfileCard();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      window.closeCustDetailProfileCard();
      closeAllMultiDropdowns('');
    }
  });

  // =========================================================================
  // MODAL KONFIRMASI PASSWORD (UPLOAD & SAVE)
  // =========================================================================
  function ensurePwdConfirmModal() {
    if (document.getElementById('dbAuthPwdModal')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="dbAuthPwdModal" class="hidden fixed inset-0 z-[100010] bg-slate-950/65 backdrop-blur-[2px] items-center justify-center p-4 font-sans">
        <div class="w-full max-w-xs rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden text-slate-800">
          <div class="px-4 py-2.5 bg-[#24415E] text-white flex items-center justify-between">
            <div class="flex items-center gap-1.5 font-extrabold text-xs">
              <span>🔒</span>
              <span id="dbAuthPwdTitle">Konfirmasi Password</span>
            </div>
            <button type="button" onclick="window.closeCustDetailPwdModal()" class="w-5 h-5 rounded bg-white/15 hover:bg-rose-500 text-white text-[10px] flex items-center justify-center cursor-pointer">✕</button>
          </div>
          <form onsubmit="window.submitCustDetailPwdModal(event)" class="p-4 space-y-2.5 text-xs">
            <p id="dbAuthPwdDesc" class="text-[11px] text-slate-600 leading-snug">Masukkan password otorisasi untuk melanjutkan.</p>
            <input type="password" id="dbAuthPwdInput" placeholder="Masukkan password..." autocomplete="off"
              class="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white focus:bg-[#FFFBEB] focus:border-blue-500 text-[11.5px] font-mono focus:outline-none" />
            <div id="dbAuthPwdError" class="hidden text-[10px] font-bold text-rose-600">Password salah! Akses ditolak.</div>
            <div class="pt-1.5 flex items-center justify-end gap-2">
              <button type="button" onclick="window.closeCustDetailPwdModal()"
                class="px-3 py-1 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10.5px] cursor-pointer">
                Cancel
              </button>
              <button type="submit"
                class="px-3.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-[10.5px] cursor-pointer shadow-xs">
                Confirm
              </button>
            </div>
          </form>
        </div>
      </div>
    `);
  }

  function requestActionPassword(titleText, descText, onSuccess) {
    ensurePwdConfirmModal();
    pwdModalCallback = typeof onSuccess === 'function' ? onSuccess : null;

    const titleEl = document.getElementById('dbAuthPwdTitle');
    const descEl = document.getElementById('dbAuthPwdDesc');
    const inputEl = document.getElementById('dbAuthPwdInput');
    const errEl = document.getElementById('dbAuthPwdError');
    const modal = document.getElementById('dbAuthPwdModal');

    if (titleEl) titleEl.textContent = titleText || 'Konfirmasi Password';
    if (descEl) descEl.textContent = descText || 'Masukkan password otorisasi untuk melanjutkan.';
    if (inputEl) inputEl.value = '';
    if (errEl) errEl.classList.add('hidden');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
    if (inputEl) setTimeout(() => inputEl.focus(), 50);
  }

  window.closeCustDetailPwdModal = function () {
    pwdModalCallback = null;
    const modal = document.getElementById('dbAuthPwdModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  window.submitCustDetailPwdModal = function (event) {
    if (event) event.preventDefault();
    const inputEl = document.getElementById('dbAuthPwdInput');
    const errEl = document.getElementById('dbAuthPwdError');
    const entered = String(inputEl?.value ?? '').trim();

    if (entered !== ACTION_PASSWORD) {
      if (errEl) errEl.classList.remove('hidden');
      if (inputEl) {
        inputEl.select();
        inputEl.focus();
      }
      return;
    }

    const cb = pwdModalCallback;
    window.closeCustDetailPwdModal();
    if (typeof cb === 'function') cb();
  };

  window.triggerCustDetailUploadWithAuth = function () {
    window.closeCustDetailProfileCard();
    requestActionPassword(
      'Konfirmasi Password Upload',
      'Masukkan password untuk mengunggah file Excel ke Cust Detail Inquiry.',
      () => {
        const inp = document.getElementById('dbUploadExcelInput');
        if (inp) inp.click();
      }
    );
  };

  // =========================================================================
  // HELPER GLOBAL (KOMPATIBILITAS DENGAN MODUL LAIN)
  // =========================================================================
  window.getActiveDbHeaders = function () {
    return CUST_DETAIL_HEADERS;
  };

  window.getColIdxByName = function (headers, colName) {
    const target = String(colName || '').trim().toUpperCase();
    return (headers || []).findIndex(h => String(h || '').trim().toUpperCase() === target);
  };

  window.getDbCellValue = function (o, colName, cIdx) {
    if (!o || typeof o !== 'object') return '';
    const mappedKey = HEADER_TO_KEY[colName];
    if (mappedKey && o[mappedKey] !== undefined && o[mappedKey] !== null) {
      return String(o[mappedKey]);
    }
    if (o[colName] !== undefined && o[colName] !== null) {
      return String(o[colName]);
    }
    const raw = Array.isArray(o.rawRow) ? o.rawRow : [];
    if (cIdx >= 0 && raw[cIdx] !== undefined && raw[cIdx] !== null) {
      return String(raw[cIdx]);
    }
    return '';
  };

  window.populateDbSelect = function (selectId, values) {
    const isUpper = /REGION/i.test(selectId);
    const uniqueMap = new Map();
    (values || []).forEach(v => {
      const clean = String(v || '').trim();
      if (!clean || clean === '-' || clean === '0') return;
      const key = clean.toUpperCase();
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, isUpper ? key : clean);
      }
    });

    const entries = [...uniqueMap.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'id', { sensitivity: 'base' }))
      .map(([key, label]) => ({ key, label }));

    if (multiFilterOptions[selectId] !== undefined) {
      multiFilterOptions[selectId] = entries;
      const validKeys = new Set(entries.map(e => e.key));
      for (const k of [...multiFilterSelected[selectId]]) {
        if (!validKeys.has(k)) multiFilterSelected[selectId].delete(k);
      }
      updateMultiFilterLabel(selectId);
      const panel = document.getElementById(`${selectId}_panel`);
      if (panel && !panel.classList.contains('hidden')) {
        window.renderCustDetailMultiOptions(selectId);
      }
      return;
    }

    const sel = document.getElementById(selectId);
    if (!sel) return;
    const currentVal = (sel.value || 'ALL').toUpperCase();
    sel.innerHTML = '<option value="ALL">ALL</option>' +
      entries.map(e => `<option value="${esc(e.key)}">${esc(e.label)}</option>`).join('');
    if (entries.some(e => e.key === currentVal)) sel.value = currentVal;
  };

  // =========================================================================
  // INJECT UI #tab-database
  // =========================================================================
  function injectCustDetailSection() {
    if (document.getElementById('tab-database')) return;
    const mainEl = document.querySelector('#appShell main') || document.body;

    const sec = document.createElement('section');
    sec.id = 'tab-database';
    sec.className = 'hidden flex-1 flex-col min-w-0 overflow-hidden p-2.5 gap-2 bg-[#F8FAFC]';
    sec.innerHTML = `
      <div class="bg-[#E9EEF4] border border-slate-300 rounded-xs px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span class="text-[11px] font-extrabold text-[#2B547E]">🗄️ Customer Detail Inquiry (qmaps-server)</span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button type="button" id="dbInquiryBtn" onclick="runCustomerDatabaseInquiry()"
            class="px-2.5 py-1 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-500 text-[10px] font-bold rounded-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="10.5" cy="10.5" r="6.5"></circle>
              <line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line>
            </svg>
            <span id="dbInquiryLabel">Inquiry</span>
          </button>
          <input type="file" id="dbUploadExcelInput" accept=".xlsx,.xls,.csv" class="hidden" onchange="handleCustDetailExcelUpload(this)" />
          <button type="button" id="dbUploadBtn" onclick="window.triggerCustDetailUploadWithAuth()"
            class="px-2.5 py-1 bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Upload
          </button>
          <button type="button" onclick="exportCustomerDatabaseCsv()"
            class="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Excel
          </button>
          <button type="button" onclick="switchTab('utama')"
            class="px-2.5 py-1 bg-[#D96B6B] hover:bg-rose-600 text-white text-[10px] font-bold rounded-xs cursor-pointer shadow-xs">
            Close
          </button>
        </div>
      </div>

      <div class="bg-[#F1F5F9] border border-slate-300 rounded-xs p-2 grid grid-cols-1 md:grid-cols-4 gap-x-4 gap-y-1.5 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">AMO</label>${buildMultiFilterHtml('dbFilterAmo')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">REGION</label>${buildMultiFilterHtml('dbFilterRegion')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">CUSTOMER</label><input type="text" id="dbFilterCustId" onkeyup="if(event.key==='Enter') filterCustomerDatabase(true)" placeholder="Customer / MDM BP..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700" /></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">KPP STATUS</label>${buildMultiFilterHtml('dbFilterKpp')}</div>

        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">WS. NAME</label>${buildMultiFilterHtml('dbFilterWh')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">CH</label>${buildMultiFilterHtml('dbFilterChannel')}</div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">COMPANY</label><input type="text" id="dbFilterName" onkeyup="if(event.key==='Enter') filterCustomerDatabase(true)" placeholder="Nama Toko / Company..." class="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded-xs text-slate-700" /></div>
        <div class="flex items-center gap-1.5"><label class="w-24 text-right font-semibold text-slate-600 shrink-0">LEADER NAME</label>${buildMultiFilterHtml('dbFilterLeader')}</div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] shrink-0">
        <div class="flex items-center gap-1.5 font-extrabold text-[#2B547E]">
          <span class="bg-[#3A5F85] text-white px-1 rounded-xs text-[9px]">▶</span>
          <span>Sales Customer MNT.</span>
          <span id="dbShowingLabel" class="ml-2 font-semibold text-slate-600">(0 / 0 rows loaded)</span>
        </div>
        <div class="flex items-center gap-2 ml-auto">
          <span class="text-[10px] font-semibold text-slate-500">* Klik 1x: Profile • Klik 2x: Edit.</span>
          <span class="text-[10px] font-semibold text-blue-700">※ Data is retrieved upto 10,000 rows. Click "Add Inquiry" if total count is more than 10,000 rows.</span>
          <button type="button" id="dbAddInquiryBtn" disabled onclick="loadMoreCustomerDatabase()" class="px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0">Additional Inquiry</button>
        </div>
      </div>

      <div class="relative w-full flex-1 min-h-[260px] bg-white border border-slate-400 rounded-xs overflow-hidden shadow-xs">
        <div id="dbLoadingOverlay" class="hidden absolute inset-0 z-30 bg-white/90 backdrop-blur-[2px] flex-col items-center justify-center gap-2.5 px-4">
          <div class="w-10 h-10 rounded-full border-4 border-sky-200 border-t-[#0284C7] animate-spin"></div>
          <span id="dbLoadingText" class="text-[11px] font-extrabold text-[#2B547E]">Retrieving Database...</span>
          <div class="w-56 space-y-1 text-center">
            <div class="flex items-center justify-between text-[10px] font-mono font-extrabold">
              <span id="dbLoadingRowCounter" class="text-slate-700">0 / 0 rows</span>
              <span id="dbLoadingPercentText" class="text-[#0284C7]">0%</span>
            </div>
            <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden border border-slate-300/70">
              <div id="dbLoadingProgressBar" class="h-full bg-gradient-to-r from-[#0284C7] to-[#22C55E]" style="width:0%;"></div>
            </div>
          </div>
        </div>
        <div id="dbScrollContainer" onscroll="if(typeof closeCustDetailProfileCard==='function') closeCustDetailProfileCard(); if(typeof renderCustomerDatabaseTable==='function') renderCustomerDatabaseTable();" class="w-full h-full overflow-x-scroll overflow-y-scroll">
          <table id="customerDatabaseTable" class="table-fixed border-collapse text-[10.5px] whitespace-nowrap">
            <thead id="customerDatabaseTableHead" class="sticky top-0 z-20 bg-[#D9E2EC] text-[#1E3A5F] font-extrabold border-b border-slate-300 select-none"></thead>
            <tbody id="customerDatabaseTableBody" class="divide-y divide-slate-200 text-slate-700">
              <tr><td class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data dari <b>qmaps-server</b>...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
    mainEl.appendChild(sec);
  }

  // =========================================================================
  // MODAL EDIT CUSTOMER (DOUBLE CLICK BARIS) + SAVE ABU-ABU -> BIRU + LOADING BAR
  // =========================================================================
  function ensureCustEditModal() {
    if (document.getElementById('dbEditModal')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="dbEditModal" class="hidden fixed inset-0 z-[100000] bg-slate-950/60 backdrop-blur-[2px] items-center justify-center p-4 font-sans">
        <div class="relative w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl bg-white border border-slate-300 shadow-2xl overflow-hidden text-slate-800">
          <div id="dbEditLoadingOverlay" class="hidden absolute inset-0 z-40 bg-white/90 backdrop-blur-[2px] flex-col items-center justify-center gap-3 px-6">
            <div class="w-9 h-9 rounded-full border-4 border-blue-200 border-t-blue-600 animate-spin"></div>
            <div id="dbEditLoadingText" class="text-[11.5px] font-extrabold text-[#2B547E]">Menyimpan perubahan ke qmaps-server...</div>
            <div class="w-64 h-2 bg-slate-200 rounded-full overflow-hidden border border-slate-300/70">
              <div id="dbEditLoadingBar" class="h-full bg-gradient-to-r from-blue-500 to-sky-400 transition-all duration-300" style="width:35%;"></div>
            </div>
          </div>

          <div class="px-4 py-2.5 bg-[#24415E] text-white flex items-center justify-between shrink-0">
            <div class="flex items-center gap-2 font-extrabold text-xs">
              <span>✏️</span>
              <span id="dbEditModalTitle">Edit Customer Detail</span>
            </div>
            <button type="button" onclick="window.closeCustDetailEditModal()" class="w-6 h-6 rounded bg-white/15 hover:bg-rose-500 text-white text-xs flex items-center justify-center cursor-pointer transition-colors">✕</button>
          </div>

          <form id="dbEditForm" onsubmit="window.saveCustDetailEdit(event)" class="flex flex-col flex-1 min-h-0">
            <div id="dbEditFieldsWrap" class="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-3.5 gap-y-2.5 text-[11px]"></div>

            <div class="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <span id="dbEditStatusHint" class="text-[10px] font-semibold text-slate-400">Belum ada perubahan data.</span>
              <div class="flex items-center gap-2">
                <button type="button" id="dbEditCancelBtn" onclick="window.closeCustDetailEditModal()"
                  class="px-3.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer transition-colors">
                  Cancel
                </button>
                <button type="submit" id="dbEditSaveBtn" disabled
                  class="px-4 py-1.5 rounded bg-slate-300 text-slate-500 border border-slate-300 font-extrabold text-[11px] cursor-not-allowed transition-colors shadow-xs">
                  Save
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    `);
  }

  function setEditSaveButtonState(hasChanges) {
    editingHasChanges = hasChanges;
    const saveBtn = document.getElementById('dbEditSaveBtn');
    const hint = document.getElementById('dbEditStatusHint');
    if (saveBtn) {
      saveBtn.disabled = !hasChanges;
      if (hasChanges) {
        saveBtn.className = 'px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white border border-blue-700 font-extrabold text-[11px] cursor-pointer transition-colors shadow-xs';
      } else {
        saveBtn.className = 'px-4 py-1.5 rounded bg-slate-300 text-slate-500 border border-slate-300 font-extrabold text-[11px] cursor-not-allowed transition-colors shadow-xs';
      }
    }
    if (hint) {
      hint.textContent = hasChanges ? 'Ada perubahan yang belum disimpan.' : 'Belum ada perubahan data.';
      hint.className = hasChanges
        ? 'text-[10px] font-bold text-blue-600'
        : 'text-[10px] font-semibold text-slate-400';
    }
  }

  function setEditLoading(isLoading, text = '', pct = 0) {
    const overlay = document.getElementById('dbEditLoadingOverlay');
    const label = document.getElementById('dbEditLoadingText');
    const bar = document.getElementById('dbEditLoadingBar');
    const cancelBtn = document.getElementById('dbEditCancelBtn');
    const saveBtn = document.getElementById('dbEditSaveBtn');

    if (overlay) {
      overlay.classList.toggle('hidden', !isLoading);
      overlay.classList.toggle('flex', isLoading);
    }
    if (label && text) label.textContent = text;
    if (bar && pct > 0) bar.style.width = `${Math.min(100, pct)}%`;
    if (cancelBtn) cancelBtn.disabled = isLoading;
    if (saveBtn && isLoading) saveBtn.disabled = true;
  }

  function checkEditFormDirty() {
    const form = document.getElementById('dbEditForm');
    if (!form) return;
    let changed = false;
    form.querySelectorAll('[data-edit-key]').forEach(el => {
      const k = el.getAttribute('data-edit-key');
      const curVal = String(el.value ?? '').trim();
      const origVal = String(editingOriginalData[k] ?? '').trim();
      if (curVal !== origVal) changed = true;
    });
    setEditSaveButtonState(changed);
  }

  window.openCustDetailEditModal = function (filteredIdx) {
    window.closeCustDetailProfileCard();
    const row = dbFilteredRows[filteredIdx];
    if (!row) return;

    ensureCustEditModal();
    editingRowRef = row;
    editingOriginalData = {};

    const titleEl = document.getElementById('dbEditModalTitle');
    if (titleEl) {
      titleEl.textContent = `Edit Customer Detail — ${row.customer || ''} ${row.company ? `(${row.company})` : ''}`;
    }

    const wrap = document.getElementById('dbEditFieldsWrap');
    if (wrap) {
      wrap.innerHTML = CUST_DETAIL_HEADERS.map((h, idx) => {
        const key = HEADER_TO_KEY[h];
        const val = window.getDbCellValue(row, h, idx);
        editingOriginalData[key] = String(val ?? '').trim();
        const isWide = normHeader(h) === 'ADDRESS' || normHeader(h) === 'RTW';
        return `
          <div class="${isWide ? 'sm:col-span-2' : ''}">
            <label class="block text-[10px] font-bold text-slate-600 mb-0.5">${esc(h)}</label>
            <input type="text" data-edit-key="${esc(key)}" value="${esc(val)}"
              class="w-full px-2 py-1 rounded border border-slate-300 bg-white focus:bg-[#FFFBEB] focus:border-blue-500 text-[10.5px] text-slate-800 focus:outline-none transition-colors" />
          </div>
        `;
      }).join('');

      wrap.querySelectorAll('[data-edit-key]').forEach(el => {
        el.addEventListener('input', checkEditFormDirty);
        el.addEventListener('change', checkEditFormDirty);
      });
    }

    setEditLoading(false);
    setEditSaveButtonState(false);

    const modal = document.getElementById('dbEditModal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  };

  window.closeCustDetailEditModal = function () {
    editingRowRef = null;
    editingOriginalData = {};
    editingHasChanges = false;
    setEditLoading(false);
    const modal = document.getElementById('dbEditModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  async function executeCustDetailEditSave() {
    if (!editingRowRef || !editingHasChanges) return;

    const rowId = editingRowRef.id;
    if (!rowId) {
      if (typeof showToast === 'function') showToast('ID baris tidak ditemukan. Klik Inquiry ulang.', 'error');
      return;
    }

    const form = document.getElementById('dbEditForm');
    const payload = {};
    form.querySelectorAll('[data-edit-key]').forEach(el => {
      const k = el.getAttribute('data-edit-key');
      payload[k] = String(el.value ?? '').trim();
    });

    setEditLoading(true, 'Menyimpan perubahan ke qmaps-server...', 40);

    try {
      const resp = await fetch(`${API_URL}/${encodeURIComponent(rowId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SYNC_TOKEN}`
        },
        body: JSON.stringify(payload)
      });

      setEditLoading(true, 'Memperbarui tampilan tabel...', 80);

      const res = await resp.json().catch(() => ({}));
      if (!resp.ok || res.success === false) {
        throw new Error(res.message || res.error || `HTTP ${resp.status}`);
      }

      Object.assign(editingRowRef, payload);
      window.refreshDbFilterDropdowns();
      window.renderCustomerDatabaseTable();

      setEditLoading(true, 'Data berhasil diperbarui!', 100);
      await new Promise(r => setTimeout(r, 250));

      window.closeCustDetailEditModal();
      if (typeof showToast === 'function') {
        showToast(`Data customer ${payload.customer || ''} berhasil diperbarui!`, 'success');
      }
    } catch (err) {
      console.error('[CUST DETAIL EDIT]', err);
      setEditLoading(false);
      setEditSaveButtonState(true);
      if (typeof showToast === 'function') {
        showToast('Gagal menyimpan perubahan: ' + err.message, 'error');
      }
    }
  }

  window.saveCustDetailEdit = function (event) {
    if (event) event.preventDefault();
    if (!editingRowRef || !editingHasChanges) return;

    requestActionPassword(
      'Konfirmasi Password Save',
      'Masukkan password untuk menyimpan perubahan data customer.',
      () => {
        executeCustDetailEditSave();
      }
    );
  };

  // =========================================================================
  // PROGRESS BAR & STATE
  // =========================================================================
  function updateDbLoadingProgress(currentRows, totalRows, statusText = '') {
    const counterEl = document.getElementById('dbLoadingRowCounter');
    const pctEl = document.getElementById('dbLoadingPercentText');
    const barEl = document.getElementById('dbLoadingProgressBar');
    const labelEl = document.getElementById('dbLoadingText');

    const safeTotal = Math.max(1, Number(totalRows) || DB_BATCH_LIMIT);
    const safeCurrent = Math.min(safeTotal, Math.max(0, Number(currentRows) || 0));
    const pct = Math.min(100, Math.max(0, Math.round((safeCurrent / safeTotal) * 100)));

    if (labelEl && statusText) labelEl.textContent = statusText;
    if (counterEl) counterEl.textContent = `${safeCurrent.toLocaleString('id-ID')} / ${safeTotal.toLocaleString('id-ID')} rows`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (barEl) barEl.style.width = `${pct}%`;
  }

  function setDbInquiryState(isSearching) {
    const btn = document.getElementById('dbInquiryBtn');
    const addBtn = document.getElementById('dbAddInquiryBtn');
    const label = document.getElementById('dbInquiryLabel');
    const overlay = document.getElementById('dbLoadingOverlay');

    if (btn) {
      btn.disabled = isSearching;
      btn.classList.toggle('bg-[#DC2626]', isSearching);
      btn.classList.toggle('text-[#FACC15]', isSearching);
      btn.classList.toggle('border-red-800', isSearching);
      btn.classList.toggle('bg-[#4A5568]', !isSearching);
      btn.classList.toggle('hover:bg-slate-700', !isSearching);
      btn.classList.toggle('text-white', !isSearching);
      btn.classList.toggle('border-slate-500', !isSearching);
    }
    if (addBtn && isSearching) addBtn.disabled = true;
    if (label) {
      label.classList.toggle('text-[#FACC15]', isSearching);
      label.classList.toggle('text-white', !isSearching);
    }
    if (overlay) {
      overlay.classList.toggle('hidden', !isSearching);
      overlay.classList.toggle('flex', isSearching);
    }
  }

  function updateDbAddInquiryButtonState() {
    const total = dbFilteredRows.length;
    const loaded = Math.min(total, dbVisibleLimit);
    const showingEl = document.getElementById('dbShowingLabel');
    const addBtn = document.getElementById('dbAddInquiryBtn');

    if (showingEl) {
      showingEl.textContent = `(${loaded.toLocaleString('id-ID')} / ${total.toLocaleString('id-ID')} rows loaded)`;
    }
    if (!addBtn) return;

    if (loaded < total) {
      const nextBatch = Math.min(DB_BATCH_LIMIT, total - loaded);
      addBtn.disabled = false;
      addBtn.textContent = `Additional Inquiry (+${nextBatch.toLocaleString('id-ID')})`;
      addBtn.className = 'px-2.5 py-0.5 bg-[#4A5568] hover:bg-slate-700 text-white border border-slate-600 text-[10px] font-bold rounded-xs cursor-pointer transition-colors shrink-0 shadow-2xs';
    } else {
      addBtn.disabled = true;
      addBtn.textContent = 'Additional Inquiry';
      addBtn.className = 'px-2.5 py-0.5 bg-slate-300 text-slate-500 border border-slate-300 text-[10px] font-bold rounded-xs cursor-not-allowed transition-colors shrink-0';
    }
  }

  window.loadMoreCustomerDatabase = async function () {
    window.closeCustDetailProfileCard();
    const total = dbFilteredRows.length;
    if (dbVisibleLimit >= total) return;

    const prevLoaded = dbVisibleLimit;
    const targetLimit = Math.min(total, dbVisibleLimit + DB_BATCH_LIMIT);
    const STEP_CHUNK = 2000;

    setDbInquiryState(true);
    updateDbLoadingProgress(prevLoaded, targetLimit, 'Memuat Baris Tambahan...');

    try {
      while (dbVisibleLimit < targetLimit) {
        await new Promise(r => requestAnimationFrame(() => setTimeout(r, 35)));
        dbVisibleLimit = Math.min(targetLimit, dbVisibleLimit + STEP_CHUNK);
        window.renderCustomerDatabaseTable();
        updateDbAddInquiryButtonState();
        updateDbLoadingProgress(dbVisibleLimit, targetLimit, `Menampilkan ${dbVisibleLimit.toLocaleString('id-ID')} rows...`);
      }
      updateDbLoadingProgress(dbVisibleLimit, targetLimit, 'Selesai!');
      await new Promise(r => setTimeout(r, 120));
      if (typeof showToast === 'function') {
        showToast(`Menampilkan ${dbVisibleLimit.toLocaleString('id-ID')} dari ${total.toLocaleString('id-ID')} baris (+${(dbVisibleLimit - prevLoaded).toLocaleString('id-ID')} rows).`, 'info');
      }
    } finally {
      setDbInquiryState(false);
    }
  };

  window.refreshDbFilterDropdowns = function () {
    window.populateDbSelect('dbFilterAmo', dbAllRows.map(o => o.amo));
    window.populateDbSelect('dbFilterWh', dbAllRows.map(o => o.ws_name));
    window.populateDbSelect('dbFilterRegion', dbAllRows.map(o => o.region));
    window.populateDbSelect('dbFilterChannel', dbAllRows.map(o => o.ch));
    window.populateDbSelect('dbFilterLeader', dbAllRows.map(o => o.leader_name));
    window.populateDbSelect('dbFilterKpp', dbAllRows.map(o => o.kpp_status));
  };

  window.openCustomerDatabase = function () {
    injectCustDetailSection();
    window.closeCustDetailProfileCard();
    if (typeof window.closeOrgTableModule === 'function') window.closeOrgTableModule();
    if (typeof window.closeOrgChartModule === 'function') window.closeOrgChartModule();

    ['tab-mymenu-viewer', 'tab-salesdetail', 'tab-salesreport', 'tab-depstock', 'tab-distdetail', 'tab-product-mnt'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    });
    ['utama', 'customer', 'laporan', 'profile'].forEach(t => {
      const el = document.getElementById(`tab-${t}`);
      if (el) el.classList.add('hidden');
    });

    const dbSection = document.getElementById('tab-database');
    if (dbSection) { dbSection.classList.remove('hidden'); dbSection.classList.add('flex'); }

    const breadcrumb = document.getElementById('gnisBreadcrumbTitle');
    if (breadcrumb) breadcrumb.textContent = '[SMSAA002M1] Customers Information MNT. > Customer Detail Inquiry.';

    const headers = window.getActiveDbHeaders();
    const totalWidth = 40 + headers.reduce((sum, h) => sum + getColWidth(h), 0);
    const tbl = document.getElementById('customerDatabaseTable');
    if (tbl) tbl.style.width = `${totalWidth}px`;

    const thead = document.getElementById('customerDatabaseTableHead');
    if (thead) {
      thead.innerHTML = `
        <tr>
          <th style="width:40px;min-width:40px;max-width:40px;" class="border-r border-slate-300 px-2 py-1.5 text-center sticky left-0 top-0 z-30 bg-[#CBD5E1]">No</th>
          ${headers.map(h => {
            const w = getColWidth(h);
            return `<th style="width:${w}px;min-width:${w}px;max-width:${w}px;" class="border-r border-slate-300 px-2 py-1.5 text-center whitespace-normal break-words leading-tight align-middle bg-[#D9E2EC]" title="${esc(h)}">${esc(h)}</th>`;
          }).join('')}
        </tr>
      `;
    }

    dbHasQueried = false;
    dbFilteredRows = [];
    dbVisibleLimit = DB_BATCH_LIMIT;
    setDbInquiryState(false);
    updateDbAddInquiryButtonState();

    const tbody = document.getElementById('customerDatabaseTableBody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="${headers.length + 1}" class="py-12 text-center text-slate-400 font-semibold">Klik tombol <b>Inquiry</b> untuk menampilkan data dari <b>qmaps-server</b> (atau <b>Upload</b> untuk mengunggah Cust_Detail.xlsx)...</td></tr>`;
    }
  };

  // =========================================================================
  // INQUIRY LANGSUNG KE qmaps-server (/api/cust_detail)
  // =========================================================================
  window.runCustomerDatabaseInquiry = async function () {
    window.closeCustDetailProfileCard();
    setDbInquiryState(true);
    updateDbLoadingProgress(0, DB_BATCH_LIMIT, 'Menghubungi qmaps-server...');

    try {
      const resp = await fetch(`${API_URL}?_t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      if (!json || json.success === false) {
        throw new Error(json?.message || json?.error || 'Gagal memuat data.');
      }

      dbAllRows = Array.isArray(json.rows) ? json.rows : [];
      window.refreshDbFilterDropdowns();

      dbHasQueried = true;
      dbVisibleLimit = DB_BATCH_LIMIT;
      window.filterCustomerDatabase(true);

      const totalCount = dbFilteredRows.length;
      const targetBatch = Math.min(totalCount, DB_BATCH_LIMIT);
      updateDbLoadingProgress(targetBatch, Math.max(1, targetBatch), 'Selesai!');
      await new Promise(r => setTimeout(r, 120));

      if (typeof showToast === 'function') {
        if (totalCount === 0) {
          showToast('Data cust_detail di qmaps-server masih kosong. Klik "Upload" untuk mengunggah Cust_Detail.xlsx.', 'info');
        } else if (totalCount > targetBatch) {
          showToast(`Menampilkan ${targetBatch.toLocaleString('id-ID')} dari ${totalCount.toLocaleString('id-ID')} baris. Klik "Additional Inquiry" untuk menarik 10.000 baris berikutnya.`, 'info');
        } else {
          showToast(`Total ${totalCount.toLocaleString('id-ID')} baris customer berhasil ditampilkan.`, 'success');
        }
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Gagal memuat Customer Detail Inquiry: ' + err.message, 'error');
    } finally {
      setDbInquiryState(false);
    }
  };

  // =========================================================================
  // UPLOAD EXCEL (Cust_Detail.xlsx) LANGSUNG KE qmaps-server (/api/sync/cust_detail)
  // =========================================================================
  async function ensureXlsxLoaded() {
    if (typeof XLSX !== 'undefined') return true;
    if (typeof window.loadExternalScriptOnce === 'function') {
      await window.loadExternalScriptOnce('https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js');
    }
    return typeof XLSX !== 'undefined';
  }

  window.handleCustDetailExcelUpload = async function (inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    inputEl.value = '';

    setDbInquiryState(true);
    updateDbLoadingProgress(0, 100, `Membaca file ${file.name}...`);

    try {
      const okXlsx = await ensureXlsxLoaded();
      if (!okXlsx) throw new Error('Library SheetJS (XLSX) belum tersedia.');

      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetName = wb.SheetNames[0];
      const ws = wb.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });

      if (!rawRows.length) {
        throw new Error('File Excel kosong atau tidak memiliki baris data.');
      }

      const CHUNK_SIZE = 500;
      const total = rawRows.length;
      let sent = 0;

      for (let i = 0; i < total; i += CHUNK_SIZE) {
        const chunk = rawRows.slice(i, i + CHUNK_SIZE);
        const resp = await fetch(SYNC_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${SYNC_TOKEN}`
          },
          body: JSON.stringify({
            replace_all: i === 0,
            rows: chunk
          })
        });
        const res = await resp.json().catch(() => ({}));
        if (!resp.ok || res.success === false) {
          throw new Error(res.message || res.error || `HTTP ${resp.status}`);
        }
        sent += chunk.length;
        updateDbLoadingProgress(sent, total, `Mengunggah ke qmaps-server (${sent.toLocaleString('id-ID')}/${total.toLocaleString('id-ID')})...`);
      }

      if (typeof showToast === 'function') {
        showToast(`Berhasil mengunggah ${sent.toLocaleString('id-ID')} baris dari ${file.name} ke qmaps-server!`, 'success');
      }
      await window.runCustomerDatabaseInquiry();
    } catch (err) {
      console.error('[CUST DETAIL UPLOAD]', err);
      if (typeof showToast === 'function') showToast('Gagal upload Excel: ' + err.message, 'error');
    } finally {
      setDbInquiryState(false);
    }
  };

  // =========================================================================
  // FILTER MULTI-CHECKLIST & VIRTUAL SCROLL RENDER
  // =========================================================================
  window.filterCustomerDatabase = function (resetPage = false) {
    if (!dbHasQueried) return;
    window.closeCustDetailProfileCard();
    if (resetPage) dbVisibleLimit = DB_BATCH_LIMIT;

    const sAmo = multiFilterSelected['dbFilterAmo'];
    const sWh = multiFilterSelected['dbFilterWh'];
    const sReg = multiFilterSelected['dbFilterRegion'];
    const sChn = multiFilterSelected['dbFilterChannel'];
    const sKpp = multiFilterSelected['dbFilterKpp'];
    const sLeader = multiFilterSelected['dbFilterLeader'];

    const fId = (document.getElementById('dbFilterCustId')?.value || '').trim().toUpperCase();
    const fName = (document.getElementById('dbFilterName')?.value || '').trim().toUpperCase();

    dbFilteredRows = dbAllRows.filter(o => {
      const vAmo = String(o.amo || '').trim().toUpperCase();
      const vWh = String(o.ws_name || '').trim().toUpperCase();
      const vReg = String(o.region || '').trim().toUpperCase();
      const vChn = String(o.ch || '').trim().toUpperCase();
      const vKpp = String(o.kpp_status || '').trim().toUpperCase();
      const vLeader = String(o.leader_name || '').trim().toUpperCase();
      const vId = `${o.customer || ''} ${o.mdm_bp_no || ''}`.toUpperCase();
      const vName = String(o.company || '').toUpperCase();

      if (sAmo.size > 0 && !sAmo.has(vAmo)) return false;
      if (sWh.size > 0 && !sWh.has(vWh)) return false;
      if (sReg.size > 0 && !sReg.has(vReg)) return false;
      if (sChn.size > 0 && !sChn.has(vChn)) return false;
      if (sKpp.size > 0 && !sKpp.has(vKpp)) return false;
      if (sLeader.size > 0 && !sLeader.has(vLeader)) return false;
      if (fId && !vId.includes(fId)) return false;
      if (fName && !vName.includes(fName)) return false;
      return true;
    });

    if (resetPage) {
      const sb = document.getElementById('dbScrollContainer');
      if (sb) sb.scrollTop = 0;
    }

    updateDbAddInquiryButtonState();
    window.renderCustomerDatabaseTable();
  };

  window.renderCustomerDatabaseTable = function () {
    const tbody = document.getElementById('customerDatabaseTableBody');
    const scrollBox = document.getElementById('dbScrollContainer');
    if (!tbody) return;

    const headers = window.getActiveDbHeaders();
    const colCount = headers.length + 1;
    const pageItems = dbFilteredRows.slice(0, dbVisibleLimit);
    const total = pageItems.length;

    updateDbAddInquiryButtonState();

    if (total === 0) {
      tbody.innerHTML = `<tr><td colspan="${colCount}" class="py-8 text-center text-slate-400">Tidak ada data customer yang cocok dengan filter.</td></tr>`;
      return;
    }

    const scrollTop = scrollBox ? scrollBox.scrollTop : 0;
    const viewHeight = scrollBox ? (scrollBox.clientHeight || 440) : 440;
    const buffer = 10;

    const firstVisible = Math.max(0, Math.floor(scrollTop / DB_ROW_HEIGHT) - buffer);
    const visibleCount = Math.ceil(viewHeight / DB_ROW_HEIGHT) + (buffer * 2);
    const lastVisible = Math.min(total, firstVisible + visibleCount);

    const topPad = firstVisible * DB_ROW_HEIGHT;
    const bottomPad = Math.max(0, (total - lastVisible) * DB_ROW_HEIGHT);

    let html = '';
    if (topPad > 0) html += `<tr style="height:${topPad}px;"><td colspan="${colCount}" style="padding:0;border:0;"></td></tr>`;

    for (let i = firstVisible; i < lastVisible; i++) {
      const o = pageItems[i];
      let cells = '';
      for (let cIdx = 0; cIdx < headers.length; cIdx++) {
        const h = headers[cIdx];
        const w = getColWidth(h);
        const val = window.getDbCellValue(o, h, cIdx);
        const isLatlong = normHeader(h) === 'LATLONG';
        const isUrl = /^https?:\/\//i.test(val.trim());

        let content;
        if (isLatlong && val.trim() && val.trim() !== '-') {
          const mapsUrl = buildMapsUrlFromLatlong(val);
          if (mapsUrl) {
            content = `
              <div class="flex items-center gap-1 min-w-0">
                <a href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer"
                  onclick="event.stopPropagation()" ondblclick="event.stopPropagation()"
                  title="Buka lokasi di Google Maps"
                  class="inline-flex items-center justify-center w-5 h-5 rounded-xs hover:scale-110 transition-transform shrink-0">
                  ${get3dLocationIconSvg('w-4.5 h-4.5', 'tbl')}
                </a>
                <span class="truncate">${esc(val)}</span>
              </div>
            `;
          } else {
            content = esc(val);
          }
        } else if (isUrl) {
          const cleanUrl = cleanImageUrl(val);
          content = `<a href="${esc(cleanUrl)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" ondblclick="event.stopPropagation()" class="text-blue-600 underline">Lihat</a>`;
        } else {
          content = esc(val || '-');
        }

        cells += `<td style="width:${w}px;min-width:${w}px;max-width:${w}px;" class="border-r border-slate-200 px-2 py-0.5 truncate" title="${esc(val || '-')}">${content}</td>`;
      }
      const isActive = activeProfileIdx === i;
      html += `
        <tr style="height:${DB_ROW_HEIGHT}px;" ${isActive ? 'data-db-active="1"' : ''}
          onclick="window.showCustDetailProfileCard(${i}, event)"
          ondblclick="window.openCustDetailEditModal(${i})"
          title="Klik 1x: lihat Profile • Klik 2x: edit data"
          class="${isActive ? 'bg-[#DBEAFE]' : 'hover:bg-[#EBF4FF]'} cursor-pointer select-none">
          <td style="width:40px;min-width:40px;max-width:40px;" class="border-r border-slate-200 px-2 py-0.5 text-center sticky left-0 z-10 bg-[#F1F5F9] font-bold text-slate-600">${i + 1}</td>
          ${cells}
        </tr>
      `;
    }

    if (bottomPad > 0) html += `<tr style="height:${bottomPad}px;"><td colspan="${colCount}" style="padding:0;border:0;"></td></tr>`;
    tbody.innerHTML = html;
  };

  // =========================================================================
  // EXPORT EXCEL
  // =========================================================================
  window.exportCustomerDatabaseCsv = async function () {
    if (!dbFilteredRows || !dbFilteredRows.length) {
      if (typeof showToast === 'function') showToast('Tidak ada data untuk di-download. Klik Inquiry terlebih dahulu.', 'warning');
      return;
    }
    const countEl = document.getElementById('dbExcelConfirmCount');
    if (countEl) {
      countEl.textContent = `Total data yang akan di-download: ${dbFilteredRows.length} entries`;
      document.getElementById('dbExcelConfirmModal')?.classList.remove('hidden');
      return;
    }
    await window.confirmDbExcelDownload();
  };

  window.closeDbExcelConfirm = function () {
    document.getElementById('dbExcelConfirmModal')?.classList.add('hidden');
  };

  window.confirmDbExcelDownload = async function () {
    window.closeDbExcelConfirm();
    if (!dbFilteredRows.length) return;
    const okXlsx = await ensureXlsxLoaded();
    if (!okXlsx) return;

    const headers = window.getActiveDbHeaders();
    const sheetData = [
      ['No', ...headers],
      ...dbFilteredRows.map((o, i) => [i + 1, ...headers.map((h, cIdx) => window.getDbCellValue(o, h, cIdx))])
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Cust_Detail');
    XLSX.writeFile(wb, `Cust_Detail_${new Date().toISOString().slice(0, 10)}.xlsx`);
    if (typeof showToast === 'function') {
      showToast(`File Excel (${dbFilteredRows.length.toLocaleString('id-ID')} rows) berhasil di-download!`, 'success');
    }
  };

  window.isDbTabActiveAndQueried = function () {
    const dbTab = document.getElementById('tab-database');
    return Boolean(dbTab && !dbTab.classList.contains('hidden') && dbHasQueried);
  };

  window.mountCustDetailInquiryView = async function () {
    injectCustDetailSection();
    window.openCustomerDatabase();
  };
})();