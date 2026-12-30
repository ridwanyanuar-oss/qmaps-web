// QMAPS MASTER STUDIO — GITHUB IDE MODULE (CF DEPLOY STATUS)
// File: qmaps/js/qmaps-studio-github.js
(function () {
  window.__QMS_GH_READY__ = true;
  const Q = window.QMS || (window.QMS = {});
  const GH_CFG_KEY = 'qmaps_studio_gh_cfg_v1', CF_CFG_KEY = 'qmaps_studio_cf_cfg_v1', CF_WORKER = 'qmaps-portal';

  let ghCfg = Q.loadJson(GH_CFG_KEY, { owner:'', repo:'', branch:'main', token:'' });
  let ghTree = [], ghFilter = '', ghViewMode = 'tree', ghCurrentFolder = '', ghCurrentPath = '';
  let ghCurrentSha = '', ghCurrentSize = 0, ghCurrentDownloadUrl = '', ghCurrentBase64 = '';
  let ghIsBinary = false, ghOriginalContent = '', ghEditorContent = '';
  let ghStatusMsg = 'Click ⟳ to load repo.', ghLoading = false, ghAutoTried = false;
  let ghOpenFolders = new Set(['qmaps', 'qmaps/js']);
  let ghActionState = { status:'idle', name:'', url:'' }, ghActionTimer = null, ghDeploySince = 0, ghPollCount = 0;
  let ghNewFileName = '', ghAddMenuOpen = false, ghMoreMenuOpen = false, ghCommitModalOpen = false;
  let ghCommitMsgDraft = '', ghWrapLines = false, ghUploadFiles = [], ghUploadCommitMsg = 'Add files via upload';

  const isImg = n => /\.(png|jpe?g|gif|webp|svg|ico|bmp)$/i.test(n);
  const isAud = n => /\.(mp3|wav|ogg|m4a)$/i.test(n);
  const isVid = n => /\.(mp4|webm|mov)$/i.test(n);
  const isBin = n => isImg(n) || isAud(n) || isVid(n) || /\.(pdf|zip|apk|aab|woff2?|ttf|bin)$/i.test(n);
  const ghHeaders = () => { const h = { Accept:'application/vnd.github+json' }; if (ghCfg.token) h.Authorization = `Bearer ${ghCfg.token.trim()}`; return h; };
  const getCf = () => Q.getCfCfg ? Q.getCfCfg() : Q.loadJson(CF_CFG_KEY, {});
  const cfDashUrl = (acc) => acc ? `https://dash.cloudflare.com/${encodeURIComponent(acc)}/workers/services/view/${CF_WORKER}/production/deployments` : '';

  async function ghPutRawFile(path, content, message, isB64 = false) {
    if (!ghCfg.owner || !ghCfg.repo || !ghCfg.token) throw new Error('GitHub config (Owner, Repo, PAT) is incomplete.');
    const url = `https://api.github.com/repos/${encodeURIComponent(ghCfg.owner)}/${encodeURIComponent(ghCfg.repo)}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
    let sha = '';
    try { const r = await fetch(`${url}?ref=${encodeURIComponent(ghCfg.branch || 'main')}`, { headers:ghHeaders(), cache:'no-store' }); if (r.ok) sha = (await r.json()).sha || ''; } catch (_) {}
    const body = { message, content:isB64 ? content : Q.utf8ToBase64(content), branch:ghCfg.branch || 'main', ...(sha ? { sha } : {}) };
    const res = await fetch(url, { method:'PUT', headers:{ ...ghHeaders(), 'Content-Type':'application/json' }, body:JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    return data;
  }
  window.__qmsGhPutRawFile = ghPutRawFile;

  function renderActionBadge() {
    const s = ghActionState, lnk = (txt) => s.url ? `<a href="${Q.esc(s.url)}" target="_blank" rel="noopener" class="underline ml-1">${txt}</a>` : '';
    if (s.status === 'running' || s.status === 'queued') return `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-800 text-[10px] font-bold"><span class="w-3 h-3 rounded-full border-2 border-amber-600 border-t-transparent animate-spin inline-block"></span><span>CF Deploy: ${s.status === 'queued' ? 'Queued' : 'Running'}</span>${lnk('View')}</span>`;
    if (s.status === 'success') return `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-bold">✓ CF Deploy: Ready${s.name ? ` (${Q.esc(s.name)})` : ''}${lnk('Log')}</span>`;
    if (s.status === 'failure') return `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-700 text-[10px] font-bold">✕ CF Deploy: Failed${lnk('Log')}</span>`;
    return '';
  }
  const updateActionBadges = () => { const h = renderActionBadge(); document.querySelectorAll('.gh-action-badge-slot').forEach(el => { el.innerHTML = h; }); };

  async function checkAction(notifyDone) {
    const cf = getCf(), dash = cfDashUrl(cf.accountId);
    if (!cf.accountId || !cf.token) { ghActionState = { status:'idle', name:'', url:dash }; return updateActionBadges(); }
    const apiPath = `/accounts/${encodeURIComponent(cf.accountId)}/workers/scripts/${CF_WORKER}/deployments`;
    try {
      const json = Q.cfFetch ? await Q.cfFetch(apiPath, 'GET') : await (async () => {
        const base = (cf.proxyUrl || '').trim(), url = base ? `${base.replace(/\/+$/, '')}${apiPath}` : `https://api.cloudflare.com/client/v4${apiPath}`;
        const r = await fetch(url, { headers:{ Authorization:`Bearer ${cf.token.trim()}` }, cache:'no-store' });
        const d = await r.json(); if (!r.ok || d.success === false) throw new Error(d.errors?.[0]?.message || `HTTP ${r.status}`); return d;
      })();
      const list = json.result?.deployments || json.result || [];
      const dep = Array.isArray(list) ? list[0] : null;
      if (!dep) return;
      const vid = String(dep.versions?.[0]?.version_id || dep.id || '').slice(0, 8);
      const depMs = dep.created_on ? Date.parse(dep.created_on) : 0;
      if (notifyDone && ghDeploySince > 0) {
        ghPollCount++;
        if (depMs > ghDeploySince) {
          ghActionState = { status:'success', name:vid, url:dash };
          clearInterval(ghActionTimer); ghActionTimer = null; ghDeploySince = 0;
          Q.notify(`Cloudflare Deploy Ready (${vid})`, 'success');
        } else if (ghPollCount >= 36) {
          ghActionState = { status:'failure', name:'timeout', url:dash };
          clearInterval(ghActionTimer); ghActionTimer = null; ghDeploySince = 0;
          Q.notify('CF Deploy timeout. Cek log di Cloudflare Dashboard.', 'error');
        } else ghActionState = { status:'running', name:vid, url:dash };
      } else ghActionState = { status:'success', name:vid, url:dash };
      updateActionBadges();
    } catch (_) {
      if (notifyDone && ++ghPollCount >= 6) {
        ghActionState = { status:'failure', name:'', url:dash };
        clearInterval(ghActionTimer); ghActionTimer = null;
      }
      updateActionBadges();
    }
  }
  window.__qmsStartGhActionPolling = () => {
    if (ghActionTimer) clearInterval(ghActionTimer);
    const cf = getCf(); ghDeploySince = Date.now() - 2000; ghPollCount = 0;
    ghActionState = { status:'queued', name:'', url:cfDashUrl(cf.accountId) }; updateActionBadges();
    setTimeout(() => checkAction(true), 4000);
    ghActionTimer = setInterval(() => checkAction(true), 5000);
  };

  function buildTree(files) {
    const root = { dirs:{}, files:[] };
    files.forEach(f => {
      const parts = f.path.split('/'); let cur = root;
      for (let i = 0; i < parts.length - 1; i++) { const d = parts[i]; if (!cur.dirs[d]) cur.dirs[d] = { name:d, path:parts.slice(0, i + 1).join('/'), dirs:{}, files:[] }; cur = cur.dirs[d]; }
      cur.files.push({ name:parts[parts.length - 1], path:f.path });
    });
    return root;
  }

  function renderTreeHtml(node, depth = 0, forceOpen = false) {
    const esc = Q.esc; let html = '';
    Object.keys(node.dirs).sort().forEach(k => {
      const d = node.dirs[k], open = forceOpen || ghOpenFolders.has(d.path), act = ghViewMode === 'tree' && ghCurrentFolder === d.path;
      html += `<div class="flex items-center rounded ${act ? 'bg-[#eaeef2]' : 'hover:bg-[#f6f8fa]'}" style="padding-left:${6 + depth * 12}px"><button type="button" data-f="${esc(d.path)}" onclick="window.__ghToggleFolder(this.dataset.f)" class="w-4 h-6 text-[10px] text-[#656d76] cursor-pointer">${open ? '▾' : '▸'}</button><button type="button" data-f="${esc(d.path)}" onclick="window.__ghSelectFolder(this.dataset.f)" class="flex-1 text-left py-1 pr-2 text-[10.5px] truncate cursor-pointer">📁 ${esc(d.name)}</button></div>${open ? renderTreeHtml(d, depth + 1, forceOpen) : ''}`;
    });
    node.files.forEach(f => {
      const act = (ghViewMode === 'file' || ghViewMode === 'edit') && ghCurrentPath === f.path;
      html += `<button type="button" data-p="${esc(f.path)}" onclick="window.__ghOpenFile(this.dataset.p)" style="padding-left:${24 + depth * 12}px" class="w-full text-left py-1 pr-2 rounded text-[10.5px] truncate cursor-pointer ${act ? 'bg-[#eaeef2] font-semibold' : 'hover:bg-[#f6f8fa]'}">📄 ${esc(f.name)}</button>`;
    });
    return html;
  }

  function renderBreadcrumb() {
    const esc = Q.esc, isFile = ghViewMode === 'file' || ghViewMode === 'edit', raw = isFile ? ghCurrentPath : ghCurrentFolder;
    const parts = raw ? raw.split('/').filter(Boolean) : [];
    let html = `<button type="button" onclick="window.__ghSelectFolder('')" class="text-[#0969da] font-bold hover:underline cursor-pointer shrink-0">${esc(ghCfg.repo || 'repo')}</button>`;
    parts.forEach((p, idx) => {
      const full = parts.slice(0, idx + 1).join('/'), isLast = isFile && idx === parts.length - 1;
      html += `<span class="text-[#656d76] mx-0.5">/</span>`;
      html += isLast && ghViewMode === 'edit' ? `<input id="ghNewFileNameInp" value="${esc(ghNewFileName)}" oninput="window.__ghUpdateNewName(this.value)" placeholder="Name your file..." class="px-2 py-0.5 rounded border border-[#0969da] text-[10.5px] w-40"/>`
        : isLast ? `<span class="font-semibold text-[#1f2328] truncate">${esc(p)}</span>`
        : `<button type="button" data-f="${esc(full)}" onclick="window.__ghSelectFolder(this.dataset.f)" class="text-[#0969da] font-semibold hover:underline cursor-pointer shrink-0">${esc(p)}</button>`;
    });
    if (ghViewMode === 'new') html += `<span class="text-[#656d76] mx-0.5">/</span><input id="ghNewFileNameInp" value="${esc(ghNewFileName)}" oninput="window.__ghUpdateNewName(this.value)" placeholder="Name your file..." class="px-2 py-0.5 rounded border border-[#0969da] text-[10.5px] w-40"/>`;
    return html;
  }

  async function ghLoadTree(isAuto = false) {
    if (!ghCfg.owner || !ghCfg.repo) { if (!isAuto) { Q.setSubTab('settings'); Q.renderAll(); } return; }
    ghLoading = true; ghStatusMsg = 'Loading repository...'; Q.renderContent();
    try {
      const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(ghCfg.owner)}/${encodeURIComponent(ghCfg.repo)}/git/trees/${encodeURIComponent(ghCfg.branch || 'main')}?recursive=1`, { headers:ghHeaders(), cache:'no-store' });
      const data = await res.json(); if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
      ghTree = (data.tree || []).filter(it => it.type === 'blob').sort((a, b) => a.path.localeCompare(b.path));
      ghStatusMsg = `${ghCfg.owner}/${ghCfg.repo} (${ghTree.length} files)`;
      checkAction(false);
    } catch (e) { ghStatusMsg = `Failed: ${e.message}`; Q.notify(e.message, 'error'); }
    finally { ghLoading = false; Q.renderContent(); }
  }

  async function ghOpenFile(path) {
    ghAddMenuOpen = false; ghMoreMenuOpen = false; ghLoading = true; Q.renderContent();
    try {
      const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(ghCfg.owner)}/${encodeURIComponent(ghCfg.repo)}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(ghCfg.branch || 'main')}`, { headers:ghHeaders(), cache:'no-store' });
      const d = await res.json(); if (!res.ok) throw new Error(d.message || `HTTP ${res.status}`);
      ghCurrentPath = path; ghCurrentFolder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
      if (ghCurrentFolder) { const p = ghCurrentFolder.split('/'); for (let i = 1; i <= p.length; i++) ghOpenFolders.add(p.slice(0, i).join('/')); }
      ghCurrentSha = d.sha || ''; ghCurrentSize = d.size || 0; ghCurrentDownloadUrl = d.download_url || '';
      ghCurrentBase64 = String(d.content || '').replace(/\s+/g, '');
      ghIsBinary = isBin(path) || (d.encoding === 'none' && !ghCurrentBase64);
      ghOriginalContent = (!ghIsBinary && ghCurrentBase64) ? Q.base64ToUtf8(ghCurrentBase64) : '';
      ghEditorContent = ghOriginalContent; ghViewMode = 'file'; ghNewFileName = '';
    } catch (e) { Q.notify(e.message, 'error'); }
    finally { ghLoading = false; Q.renderContent(); }
  }

  Q.renderGithubPanel = function (el, subTab) {
    const esc = Q.esc;
    if (subTab === 'settings') {
      el.innerHTML = `<div class="max-w-xl space-y-3 text-[11px]"><h3 class="text-xs font-bold">GitHub Repository Configuration</h3><div class="grid grid-cols-2 gap-3"><div><label class="block font-semibold mb-1">Owner</label><input id="ghOwnerInp" value="${esc(ghCfg.owner)}" class="w-full px-3 py-1.5 border rounded"/></div><div><label class="block font-semibold mb-1">Repo</label><input id="ghRepoInp" value="${esc(ghCfg.repo)}" class="w-full px-3 py-1.5 border rounded"/></div><div><label class="block font-semibold mb-1">Branch</label><input id="ghBranchInp" value="${esc(ghCfg.branch || 'main')}" class="w-full px-3 py-1.5 border rounded"/></div><div><label class="block font-semibold mb-1">PAT Token</label><input id="ghTokenInp" type="password" value="${esc(ghCfg.token)}" class="w-full px-3 py-1.5 border rounded"/></div></div><button type="button" onclick="window.__ghSaveCfg()" class="px-4 py-1.5 rounded bg-[#1a73e8] text-white font-bold cursor-pointer">Save &amp; Connect</button></div>`;
      return;
    }
    if (!ghTree.length && !ghLoading && !ghAutoTried && ghCfg.owner && ghCfg.repo) { ghAutoTried = true; setTimeout(() => ghLoadTree(true), 0); }

    const filtered = ghTree.filter(f => !ghFilter || f.path.toLowerCase().includes(ghFilter.toLowerCase()));
    const isEditing = ghViewMode === 'edit' || ghViewMode === 'new', isFileOpen = ghViewMode === 'file' && Boolean(ghCurrentPath);
    const parent = ghCurrentFolder.includes('/') ? ghCurrentFolder.slice(0, ghCurrentFolder.lastIndexOf('/')) : '';
    const lineCount = Math.max(1, String(ghEditorContent || '').split('\n').length);

    let rightBody = '';
    if (ghViewMode === 'tree') {
      const prefix = ghCurrentFolder ? `${ghCurrentFolder}/` : '', dirs = new Set(), files = [];
      ghTree.forEach(it => { if (!it.path.startsWith(prefix)) return; const rest = it.path.slice(prefix.length), sl = rest.indexOf('/'); if (sl > -1) dirs.add(rest.slice(0, sl)); else if (rest) files.push({ name:rest, path:it.path }); });
      rightBody = `<div class="flex-1 flex flex-col min-h-0 border border-[#d0d7de] rounded-md overflow-hidden bg-white"><div class="px-3 py-1.5 bg-[#f6f8fa] border-b border-[#d0d7de] text-[10.5px] text-[#656d76] shrink-0">${esc(ghStatusMsg)}</div><div class="flex-1 min-h-0 overflow-y-auto"><table class="w-full border-collapse text-[11px]"><tbody class="divide-y divide-[#d8dee4]">${ghCurrentFolder ? `<tr class="hover:bg-[#f6f8fa] cursor-pointer" onclick="window.__ghSelectFolder('${esc(parent)}')"><td class="py-1.5 px-3 font-semibold text-[#0969da]">📁 ..</td></tr>` : ''}${[...dirs].sort().map(d => { const f = ghCurrentFolder ? `${ghCurrentFolder}/${d}` : d; return `<tr class="hover:bg-[#f6f8fa] cursor-pointer" data-f="${esc(f)}" onclick="window.__ghSelectFolder(this.dataset.f)"><td class="py-1.5 px-3">📁 ${esc(d)}</td></tr>`; }).join('')}${files.map(f => `<tr class="hover:bg-[#f6f8fa] cursor-pointer" data-p="${esc(f.path)}" onclick="window.__ghOpenFile(this.dataset.p)"><td class="py-1.5 px-3">📄 ${esc(f.name)}</td></tr>`).join('')}</tbody></table></div></div>`;
    } else if (ghViewMode === 'upload') {
      rightBody = `<div class="space-y-3 overflow-y-auto flex-1 min-h-0"><div ondragover="event.preventDefault()" ondrop="window.__ghHandleDrop(event)" class="border-2 border-dashed border-[#d0d7de] rounded-md bg-white py-10 text-center"><div class="font-semibold text-[12px]">Drag files here to add them to your repository</div><label class="text-[#0969da] hover:underline text-[11px] cursor-pointer">Or choose your files<input type="file" multiple class="hidden" onchange="window.__ghHandleFilePick(this.files)"/></label></div>${ghUploadFiles.map((f, i) => `<div class="px-3 py-1 border rounded flex justify-between text-[10.5px]"><span>${esc(f.name)} (${Q.formatBytes(f.size)})</span><button type="button" onclick="window.__ghRemoveUpload(${i})" class="text-rose-600 cursor-pointer">Remove</button></div>`).join('')}<div class="border border-[#d0d7de] rounded-md p-3 space-y-2 bg-white"><input value="${esc(ghUploadCommitMsg)}" oninput="window.__ghSetUploadMsg(this.value)" class="w-full px-3 py-1.5 border rounded text-[11px]"/><div class="flex gap-2"><button type="button" onclick="window.__ghCommitUploads()" class="px-3 py-1 rounded bg-[#1f883d] text-white text-[11px] font-semibold cursor-pointer">Commit changes</button><button type="button" onclick="window.__ghCancelView()" class="px-3 py-1 rounded border text-[#cf222e] text-[11px] font-semibold cursor-pointer">Cancel</button></div></div></div>`;
    } else if (ghViewMode === 'file' && ghIsBinary) {
      const src = ghCurrentBase64 ? `data:application/octet-stream;base64,${ghCurrentBase64}` : ghCurrentDownloadUrl;
      rightBody = `<div class="flex-1 flex flex-col min-h-0 border border-[#d0d7de] rounded-md bg-white overflow-hidden"><div class="px-3 py-1.5 bg-[#f6f8fa] border-b flex justify-between text-[10.5px] shrink-0"><span>${Q.formatBytes(ghCurrentSize)}</span><a href="${esc(src)}" download="${esc(ghCurrentPath.split('/').pop())}" class="text-[#0969da] font-bold">Download</a></div><div class="flex-1 overflow-auto p-6 flex justify-center items-start">${isImg(ghCurrentPath) ? `<img src="${esc(src)}" class="max-h-[55vh] object-contain"/>` : isAud(ghCurrentPath) ? `<audio controls src="${esc(src)}" class="w-full max-w-md"></audio>` : isVid(ghCurrentPath) ? `<video controls src="${esc(src)}" class="max-h-[55vh]"></video>` : 'Binary file.'}</div></div>`;
    } else {
      const lnHtml = Array.from({ length:lineCount }, (_, i) => i + 1).join('<br>');
      rightBody = `<div class="flex-1 flex flex-col min-h-0 border border-[#d0d7de] rounded-md overflow-hidden bg-white"><div class="px-3 py-1.5 bg-[#f6f8fa] border-b border-[#d0d7de] flex justify-between items-center text-[10.5px] shrink-0"><span class="text-[#656d76]" id="ghLineCountLbl">${lineCount} lines • ${Q.formatBytes(ghEditorContent.length)}</span><div class="flex gap-1">${!isEditing ? `<button type="button" onclick="window.__ghStartEdit()" class="px-2 py-0.5 rounded border border-[#d0d7de] bg-white font-semibold cursor-pointer">✎ Edit</button>` : `<button type="button" onclick="window.__ghToggleWrap()" class="px-2 py-0.5 rounded border border-[#d0d7de] bg-white cursor-pointer">${ghWrapLines ? 'Soft wrap' : 'No wrap'}</button>`}</div></div><div class="flex-1 flex min-h-0 overflow-hidden bg-white"><div id="ghLineNums" class="w-11 shrink-0 py-2 pr-2.5 pl-1 border-r border-[#eaeef2] text-right text-[10.5px] leading-[17px] text-[#656d76] select-none overflow-hidden">${lnHtml}</div><textarea id="ghCodeTextarea" ${!isEditing ? 'readonly' : ''} oninput="window.__ghEditBuf(this.value)" onscroll="const ln=document.getElementById('ghLineNums'); if(ln) ln.scrollTop=this.scrollTop;" wrap="${ghWrapLines ? 'soft' : 'off'}" spellcheck="false" class="flex-1 w-full p-2 text-[10.5px] leading-[17px] text-[#1f2328] focus:outline-none resize-none overflow-auto">${esc(ghEditorContent)}</textarea></div></div>`;
    }

    el.innerHTML = `<div class="flex flex-row flex-1 min-h-0 h-full border border-[#d0d7de] rounded-md overflow-hidden bg-white relative">
      <div class="border-r border-[#d0d7de] flex flex-col min-h-0 bg-white shrink-0" style="width:230px;"><div class="px-3 py-2 flex items-center justify-between border-b border-[#eaeef2] shrink-0"><span class="font-semibold text-[11px]">Files</span><div class="flex gap-1"><button type="button" onclick="window.__ghLoadTree()" title="Refresh repo" class="w-6 h-6 rounded hover:bg-[#f3f4f6] cursor-pointer">⟳</button><button type="button" onclick="window.__ghNewFile()" title="New file" class="w-6 h-6 rounded hover:bg-[#f3f4f6] cursor-pointer">+</button></div></div><div class="p-2 border-b border-[#eaeef2] shrink-0"><input value="${esc(ghFilter)}" oninput="window.__ghFilterFiles(this.value)" placeholder="Go to file" class="w-full px-2 py-1 border border-[#d0d7de] rounded text-[10.5px]"/></div><div id="ghTreeList" class="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-0.5">${renderTreeHtml(buildTree(filtered), 0, Boolean(ghFilter.trim()))}</div></div>
      <div class="flex-1 flex flex-col min-w-0 min-h-0 bg-white"><div class="px-3 py-2 border-b border-[#eaeef2] flex items-center justify-between gap-2 shrink-0"><div class="flex items-center flex-wrap gap-0.5 text-[11px] min-w-0">${renderBreadcrumb()}</div><div class="flex items-center gap-1.5 shrink-0"><span class="gh-action-badge-slot"></span>${isEditing ? `<button type="button" onclick="window.__ghCancelView()" class="px-2.5 py-1 rounded border border-[#d0d7de] bg-[#f6f8fa] text-[10.5px] font-semibold cursor-pointer">Cancel changes</button><button type="button" onclick="window.__ghOpenCommitModal()" class="px-2.5 py-1 rounded bg-[#1f883d] text-white text-[10.5px] font-semibold cursor-pointer">Commit changes...</button>` : `${ghViewMode === 'tree' ? `<div class="relative"><button type="button" onclick="window.__ghToggleAddMenu(event)" class="px-2.5 py-1 rounded border border-[#d0d7de] bg-[#f6f8fa] text-[10.5px] font-semibold cursor-pointer">Add file ▾</button>${ghAddMenuOpen ? `<div class="absolute right-0 mt-1 w-40 bg-white border border-[#d0d7de] rounded shadow-lg z-50 py-1 text-[10.5px]"><button type="button" onclick="window.__ghNewFile()" class="w-full px-3 py-1.5 text-left hover:bg-[#f6f8fa] cursor-pointer">+ Create new file</button><button type="button" onclick="window.__ghStartUpload()" class="w-full px-3 py-1.5 text-left hover:bg-[#f6f8fa] cursor-pointer">↑ Upload files</button></div>` : ''}</div>` : ''}${isFileOpen ? `<div class="relative"><button type="button" onclick="window.__ghToggleMoreMenu(event)" class="px-2 py-1 rounded border border-[#d0d7de] bg-[#f6f8fa] text-[11px] font-bold leading-none cursor-pointer">⋯</button>${ghMoreMenuOpen ? `<div class="absolute right-0 mt-1 w-40 bg-white border border-[#d0d7de] rounded shadow-xl z-50 py-1 text-[10.5px]"><button type="button" onclick="window.__ghCopyPath('${esc(ghCurrentPath)}'); window.__ghCloseMenus();" class="w-full px-3 py-1.5 text-left hover:bg-[#f6f8fa] cursor-pointer">Copy path</button><button type="button" onclick="window.__ghCloseMenus(); window.__ghDeleteFile();" class="w-full px-3 py-1.5 text-left hover:bg-rose-50 text-[#cf222e] font-medium border-t mt-1 pt-1.5 cursor-pointer">Delete file</button></div>` : ''}</div>` : ''}`}</div></div><div class="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">${rightBody}</div></div>
      ${ghCommitModalOpen ? `<div class="fixed inset-0 z-[1900] bg-slate-950/45 flex items-center justify-center p-4" onclick="if(event.target===this) window.__ghCloseCommitModal()"><div class="w-full max-w-md bg-white rounded-lg border shadow-2xl overflow-hidden text-[11px]"><div class="px-4 py-2.5 border-b font-semibold">Commit changes</div><div class="p-4"><input id="ghCommitMsgModal" value="${esc(ghCommitMsgDraft)}" oninput="window.__ghSetCommitDraft(this.value)" class="w-full px-3 py-1.5 border rounded"/></div><div class="px-4 py-2 bg-[#f6f8fa] border-t flex justify-end gap-2"><button type="button" onclick="window.__ghCloseCommitModal()" class="px-3 py-1 border rounded bg-white cursor-pointer">Cancel</button><button type="button" onclick="window.__ghConfirmCommitModal()" class="px-3 py-1 rounded bg-[#1f883d] text-white font-semibold cursor-pointer">Commit changes</button></div></div></div>` : ''}
    </div>`;
    updateActionBadges();
  };

  window.__ghSaveCfg = () => { ghCfg = { owner:document.getElementById('ghOwnerInp').value.trim(), repo:document.getElementById('ghRepoInp').value.trim(), branch:document.getElementById('ghBranchInp').value.trim() || 'main', token:document.getElementById('ghTokenInp').value.trim() }; ghAutoTried = false; Q.saveJson(GH_CFG_KEY, ghCfg); Q.setSubTab('editor'); Q.renderSubTabs(); ghLoadTree(false); };
  window.__ghLoadTree = () => ghLoadTree(false);
  window.__ghOpenFile = ghOpenFile;
  window.__ghFilterFiles = v => { ghFilter = v; const el = document.getElementById('ghTreeList'); if (el) el.innerHTML = renderTreeHtml(buildTree(ghTree.filter(f => !v || f.path.toLowerCase().includes(v.toLowerCase()))), 0, Boolean(v.trim())); };
  window.__ghToggleFolder = p => { ghOpenFolders.has(p) ? ghOpenFolders.delete(p) : ghOpenFolders.add(p); Q.renderContent(); };
  window.__ghSelectFolder = p => { ghCurrentFolder = p; ghViewMode = 'tree'; ghCurrentPath = ''; if (p) ghOpenFolders.add(p); Q.renderContent(); };
  window.__ghToggleAddMenu = e => { e.stopPropagation(); ghMoreMenuOpen = false; ghAddMenuOpen = !ghAddMenuOpen; Q.renderContent(); };
  window.__ghToggleMoreMenu = e => { e.stopPropagation(); ghAddMenuOpen = false; ghMoreMenuOpen = !ghMoreMenuOpen; Q.renderContent(); };
  window.__ghCloseMenus = () => { ghAddMenuOpen = false; ghMoreMenuOpen = false; Q.renderContent(); };
  window.__ghToggleWrap = () => { ghWrapLines = !ghWrapLines; Q.renderContent(); };
  window.__ghCopyPath = p => navigator.clipboard?.writeText(p).then(() => Q.notify('Path copied.', 'info'));
  window.__ghStartEdit = () => { ghNewFileName = ghCurrentPath.split('/').pop(); ghViewMode = 'edit'; Q.renderContent(); };
  window.__ghNewFile = () => { ghAddMenuOpen = false; ghViewMode = 'new'; ghNewFileName = ''; ghEditorContent = ''; Q.renderContent(); };
  window.__ghStartUpload = () => { ghAddMenuOpen = false; ghViewMode = 'upload'; ghUploadFiles = []; Q.renderContent(); };
  window.__ghCancelView = () => { ghEditorContent = ghOriginalContent; ghViewMode = ghCurrentPath && ghViewMode === 'edit' ? 'file' : 'tree'; Q.renderContent(); };
  window.__ghUpdateNewName = v => { ghNewFileName = v; };
  window.__ghEditBuf = v => { ghEditorContent = v; const c = String(v).split('\n').length, ln = document.getElementById('ghLineNums'), l = document.getElementById('ghLineCountLbl'); if (ln) ln.innerHTML = Array.from({ length:c }, (_, i) => i + 1).join('<br>'); if (l) l.textContent = `${c} lines • ${Q.formatBytes(v.length)}`; };
  window.__ghOpenCommitModal = () => { ghCommitMsgDraft = `Update ${ghNewFileName || ghCurrentPath.split('/').pop() || 'file'}`; ghCommitModalOpen = true; Q.renderContent(); };
  window.__ghCloseCommitModal = () => { ghCommitModalOpen = false; Q.renderContent(); };
  window.__ghSetCommitDraft = v => { ghCommitMsgDraft = v; };
  window.__ghConfirmCommitModal = async () => {
    ghCommitModalOpen = false; const target = (ghCurrentFolder ? `${ghCurrentFolder}/${ghNewFileName.trim()}` : ghNewFileName.trim()) || ghCurrentPath;
    try { await ghPutRawFile(target, ghEditorContent, ghCommitMsgDraft || `Update ${target}`); ghCurrentPath = target; ghOriginalContent = ghEditorContent; ghViewMode = 'file'; if (!ghTree.some(x => x.path === target)) ghTree.push({ path:target, type:'blob' }); Q.notify('Commit & Push succeeded!'); window.__qmsStartGhActionPolling(); }
    catch (e) { Q.notify(e.message, 'error'); } Q.renderContent();
  };
  window.__ghDeleteFile = async () => {
    if (!ghCurrentPath || !confirm(`Delete ${ghCurrentPath}?`)) return;
    try { const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(ghCfg.owner)}/${encodeURIComponent(ghCfg.repo)}/contents/${ghCurrentPath.split('/').map(encodeURIComponent).join('/')}`, { method:'DELETE', headers:{ ...ghHeaders(), 'Content-Type':'application/json' }, body:JSON.stringify({ message:`Delete ${ghCurrentPath}`, sha:ghCurrentSha, branch:ghCfg.branch || 'main' }) }); if (!r.ok) throw new Error('Delete failed'); ghTree = ghTree.filter(x => x.path !== ghCurrentPath); ghCurrentPath = ''; ghViewMode = 'tree'; Q.notify('File deleted.'); window.__qmsStartGhActionPolling(); }
    catch (e) { Q.notify(e.message, 'error'); } Q.renderContent();
  };
  const readUploads = fl => Array.from(fl || []).forEach(f => { const rd = new FileReader(); rd.onload = () => { ghUploadFiles.push({ name:f.name, size:f.size, base64:String(rd.result).split(',')[1] || '' }); Q.renderContent(); }; rd.readAsDataURL(f); });
  window.__ghHandleDrop = e => { e.preventDefault(); readUploads(e.dataTransfer?.files); };
  window.__ghHandleFilePick = readUploads;
  window.__ghRemoveUpload = i => { ghUploadFiles.splice(i, 1); Q.renderContent(); };
  window.__ghSetUploadMsg = v => { ghUploadCommitMsg = v; };
  window.__ghCommitUploads = async () => {
    for (const f of ghUploadFiles) { const p = ghCurrentFolder ? `${ghCurrentFolder}/${f.name}` : f.name; await ghPutRawFile(p, f.base64, ghUploadCommitMsg || 'Add files via upload', true); if (!ghTree.some(x => x.path === p)) ghTree.push({ path:p, type:'blob' }); }
    ghUploadFiles = []; ghViewMode = 'tree'; Q.notify('Upload finished!'); window.__qmsStartGhActionPolling(); Q.renderContent();
  };
})();