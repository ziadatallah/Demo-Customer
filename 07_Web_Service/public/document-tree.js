// Document tree (owner, 6 December 2026: "generate a graphical document tree in the app based on all the CDRLs
// generated"). Three views of the program register's documents:
//  - Product structure: Program, then Systems and LRUs (Parent Unit), then software, hardware and tool items
//    (Parent System; an item used by several units keeps one box, with dashed lines from its other parents).
//    Each box lists that level's documents by milestone, colored by SOI.
//  - Plan hierarchy: the PSCP, then System, Software and Hardware columns from plans down to review records.
//  - By milestone: the lifecycle milestones left to right, each milestone's documents by discipline.
// Used by Program Documents (List / Document tree) and by the Build tab (Document tree after a build).
// window.isafDocTree.render(host, {documents, structure, match, onOpen}); structure is the program's units and
// items as the last build saw them (repository_build.js programStructure); without it the tree is inferred from
// the documents' item ids.
(() => {
  const MILESTONES = ['CoDR', 'SRR', 'SOI-1', 'PDR', 'SOI-2', 'CDR', 'TRR', 'SOI-3', 'SOI-4', 'EnvironmentalQual', 'ToolQual', 'TIA'];
  // SOI-1 blue, SOI-2 green, SOI-3 amber, SOI-4 purple (the owner's reference pictures); the system milestones
  // take a shade of the SOI they lead into. All keep white text readable.
  const COLORS = {'CoDR': '#475569', 'SRR': '#2563eb', 'SOI-1': '#1d4ed8', 'PDR': '#3f7f4f', 'SOI-2': '#15803d', 'CDR': '#166534',
    'TRR': '#a16207', 'SOI-3': '#b45309', 'SOI-4': '#6d28d9', 'EnvironmentalQual': '#0e7490', 'ToolQual': '#0f766e', 'TIA': '#7c2d12'};
  const LABELS = {EnvironmentalQual: 'Env. Qual', ToolQual: 'Tool Qual'};
  const TYPES = [['PLN', 'Plans'], ['STD', 'Standards'], ['SPEC', 'Requirements and design'], ['PROC', 'Procedures'],
    ['RPT', 'Reports and analyses'], ['REG', 'Indexes and records'], ['CHK', 'Review records and checklists'], ['OTHER', 'Imported and other']];
  const DISCIPLINES = [['SYS', 'System'], ['SW', 'Software'], ['HW', 'Hardware']];
  const COMPLEX = /^(FPGA|ASIC|PLD|CPLD|SOC|COMPLEX)/i;
  const state = {view: 'product', reviews: false, zoom: 1, older: false};
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const PN_CLASS = /-(SYS|SW|HW)-(PLN|STD|SPEC|PROC|RPT|REG|CHK)-\d/;
  const discipline = d => d.discipline || PN_CLASS.exec(d.pn || '')?.[1] || (/^sw\./.test(d.item || '') ? 'SW' : /^hw\./.test(d.item || '') ? 'HW' : 'SYS');
  const docType = d => d.docType || PN_CLASS.exec(d.pn || '')?.[2] || (d.generationKey ? 'RPT' : 'OTHER');
  const milestoneRank = m => { const i = MILESTONES.indexOf(m); return i < 0 ? MILESTONES.length : i; };
  const byMilestone = (a, b) => milestoneRank(a) - milestoneRank(b) || String(a).localeCompare(String(b));
  const color = m => COLORS[m] || '#6b7280';
  const label = m => LABELS[m] || m || 'No milestone';
  const list = v => Array.isArray(v) ? v.map(String).filter(Boolean) : String(v || '').split(/[,;]/).map(s => s.trim()).filter(Boolean);

  // ---- Model: the nodes of the product structure and the documents each one owns ----------------------------
  function model(documents, structure) {
    const s = structure && typeof structure === 'object' ? structure : {};
    const nodes = new Map();
    const add = (id, kind, row = {}) => { if (!nodes.has(id)) nodes.set(id, {id, kind, row, name: row.name || id, docs: [], parents: [], children: []}); return nodes.get(id); };
    add('program', 'program', {name: s.program || 'Program'});
    for (const r of s.systems || []) add(r.id, 'unit', r);
    for (const r of s.software_items || []) add(r.id, 'software', r);
    for (const r of s.hardware_items || []) add(r.id, 'hardware', r);
    for (const r of s.tools || []) add(r.id, 'tool', r);
    // Items the structure does not name (no build since this view existed, or imported documents): from the id.
    for (const d of documents) if (d.item && !nodes.has(d.item)) add(d.item, /^sw\./.test(d.item) ? 'software' : /^hw\./.test(d.item) ? 'hardware' : /^tool\./.test(d.item) ? 'tool' : 'unit');
    for (const d of documents) (nodes.get(d.item) || nodes.get('program')).docs.push(d);
    const known = id => id && id !== 'program' && nodes.has(id) && nodes.get(id).kind === 'unit';
    for (const n of nodes.values()) {
      if (n.kind === 'program') continue;
      const parents = n.kind === 'unit' ? list(n.row.parent_unit).filter(known) : n.kind === 'tool' ? [] : list(n.row.parent_system).filter(known);
      n.parents = parents.length ? parents : ['program'];
    }
    // A unit whose parent chain loops (the validator blocks this) hangs from the program instead.
    for (const n of nodes.values()) if (n.kind === 'unit') { const seen = new Set([n.id]); let p = n.parents[0]; while (p && p !== 'program') { if (seen.has(p)) { n.parents = ['program']; break; } seen.add(p); p = nodes.get(p)?.parents[0]; } }
    for (const n of nodes.values()) if (n.kind !== 'program') nodes.get(n.parents[0]).children.push(n);
    return nodes;
  }
  function kindLabel(n) {
    if (n.kind === 'program') return 'Program';
    if (n.kind === 'unit') return n.row.unit_type || 'System';
    if (n.kind === 'software') return 'Software item';
    if (n.kind === 'tool') return 'Tool';
    const t = n.row.technology || '';
    return COMPLEX.test(t) ? `Complex hardware item · ${t}` : t ? `Hardware item · ${t.replace(/_/g, ' ').toLowerCase()}` : 'Hardware item';
  }

  // ---- Pieces --------------------------------------------------------------------------------------------------
  // A document's short code (PSCP, SDD), which the tree groups and labels by; the register's title is the full name
  // (owner, 7 December 2026). Documents registered before then have no code and their title is the code.
  const codeOf = d => d.code || d.title;
  function docButton(d, ctx, text = codeOf(d)) {
    const dim = ctx.match && !ctx.match(d) ? ' dt-dim' : '';
    return `<button type="button" class="dt-doc${dim}" data-doc="${esc(d.id)}" title="${esc(`${d.pn} · ${d.title}${d.milestone ? ' · ' + d.milestone : ''}`)}">${esc(text)}</button>`;
  }
  function milestoneTag(m) { return `<span class="dt-tag" style="background:${color(m)}">${esc(label(m))}</span>`; }
  // One row per milestone: the deliverables, then the review records folded into a count unless shown.
  function docRows(docs, ctx) {
    const groups = new Map();
    for (const d of docs) { const m = d.milestone || ''; if (!groups.has(m)) groups.set(m, []); groups.get(m).push(d); }
    return [...groups.keys()].sort(byMilestone).map(m => {
      const all = groups.get(m).sort((a, b) => String(codeOf(a)).localeCompare(String(codeOf(b)), 'en', {numeric: true}));
      const main = all.filter(d => docType(d) !== 'CHK'), reviews = all.filter(d => docType(d) === 'CHK');
      const shown = ctx.reviews ? all : main;
      const more = !ctx.reviews && reviews.length ? `<button type="button" class="dt-more" data-reviews="1" title="Show review records and checklists">+${reviews.length} review${reviews.length === 1 ? '' : 's'}</button>` : '';
      return `<div class="dt-row">${milestoneTag(m)}<span class="dt-docs">${shown.map(d => docButton(d, ctx)).join('')}${more}</span></div>`;
    }).join('') || '<p class="dt-none">No documents at this level.</p>';
  }
  // Document types with a count; a type held by several items opens a list of them.
  function typeChips(docs, ctx, nodes) {
    const groups = new Map();
    for (const d of docs) { const k = codeOf(d); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(d); }
    const firstMilestone = ds => ds.map(d => d.milestone || '').sort(byMilestone)[0];
    return [...groups.entries()].sort((a, b) => byMilestone(firstMilestone(a[1]), firstMilestone(b[1])) || a[0].localeCompare(b[0], 'en', {numeric: true})).map(([title, ds]) => {
      const m = firstMilestone(ds), dim = ctx.match && !ds.some(ctx.match) ? ' dt-dim' : '';
      if (ds.length === 1) return `<span class="dt-chip${dim}" style="--c:${color(m)}">${docButton(ds[0], ctx)}</span>`;
      const owners = ds.map(d => docButton(d, ctx, `${nodes.get(d.item)?.name || 'Program'} · ${d.pn}`)).join('');
      return `<details class="dt-chip dt-multi${dim}" style="--c:${color(m)}"><summary>${esc(title)} <b>×${ds.length}</b></summary><div class="dt-owners">${owners}</div></details>`;
    }).join('') || '<p class="dt-none">None.</p>';
  }
  function box(id, head, body, cls = '') { return `<div class="dt-box ${cls}" data-node="${esc(id)}"><div class="dt-head">${head}</div><div class="dt-body">${body}</div></div>`; }

  // ---- Views ---------------------------------------------------------------------------------------------------
  function productView(nodes, ctx, edges) {
    const head = n => {
      const dash = String(n.row.pn_dash || '').trim().replace(/^-+/, ''), meta = [n.row.pn && `PN ${n.row.pn}${dash ? '-' + dash : ''}`, n.row.dal && `DAL ${n.row.dal}`, `${n.docs.length} document${n.docs.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
      const shared = n.parents.length > 1 ? `<div class="dt-shared">One document set, used by ${n.parents.length} units</div>` : '';
      return `<div class="dt-kind">${esc(kindLabel(n))}</div><div class="dt-name">${esc(n.name)}</div><div class="dt-meta">${esc(meta)}</div>${shared}`;
    };
    const leaf = n => n.kind !== 'program' && n.kind !== 'unit';
    // Tools without documents are left out; the program's own items (tools, items with no unit) sit beside it so the
    // units stay near the top.
    const sub = n => {
      const tools = n.children.filter(c => c.kind === 'tool' && c.docs.length);
      const items = n.children.filter(c => leaf(c) && c.kind !== 'tool'), units = n.children.filter(c => !leaf(c));
      const side = n.kind === 'program';
      for (const c of items) edges.push({from: n.id, to: c.id, kind: side ? 'side' : 'col'});
      if (tools.length) edges.push({from: n.id, to: 'tools', kind: 'side'});
      for (const c of units) edges.push({from: n.id, to: c.id, kind: 'row'});
      for (const c of n.children) for (const extra of c.parents.slice(1)) edges.push({from: extra, to: c.id, kind: 'shared'});
      // Qualified tools share one box, a row per tool, so a long tool list does not push the units down.
      const toolsBox = tools.length ? box('tools', `<div class="dt-kind">Tool qualification</div><div class="dt-name">Qualified tools</div><div class="dt-meta">${tools.length} tool${tools.length === 1 ? '' : 's'} · ${tools.reduce((t, c) => t + c.docs.length, 0)} documents</div>`,
        tools.map(c => `<div class="dt-row"><span class="dt-tool-name" title="${esc(c.name)}">${esc(c.name)}</span><span class="dt-docs">${[...c.docs].sort((a, b) => byMilestone(a.milestone, b.milestone) || String(codeOf(a)).localeCompare(String(codeOf(b)))).map(d => docButton(d, ctx)).join('')}</span></div>`).join(''), 'dt-tool') : '';
      const cards = items.map(c => box(c.id, head(c), docRows(c.docs, ctx), 'dt-' + c.kind)).join('') + toolsBox;
      const itemsHtml = cards ? `<div class="dt-items${side ? ' dt-items-side' : ''}">${cards}</div>` : '';
      const own = box(n.id, head(n), docRows(n.docs, ctx), 'dt-' + n.kind);
      return `<div class="dt-sub">${side ? `<div class="dt-top">${own}${itemsHtml}</div>` : own + itemsHtml}`
        + (units.length ? `<div class="dt-units">${units.map(sub).join('')}</div>` : '') + '</div>';
    };
    return `<div class="dt-product">${sub(nodes.get('program'))}</div>`;
  }
  function planView(nodes, ctx, edges, documents) {
    const roots = documents.filter(d => codeOf(d) === 'PSCP');
    const rest = documents.filter(d => codeOf(d) !== 'PSCP');
    const rootBody = roots.length ? roots.map(d => docButton(d, ctx, `PSCP · ${d.pn}`)).join('') : '<p class="dt-none">No PSCP in this register.</p>';
    let html = `<div class="dt-plan"><div class="dt-plan-root">${box('plan:root', '<div class="dt-kind">Certification plan</div><div class="dt-name">Project Specific Certification Plan</div><div class="dt-meta">Governs every plan below</div>', rootBody, 'dt-program')}</div><div class="dt-plan-cols">`;
    for (const [disc, name] of DISCIPLINES) {
      const docs = rest.filter(d => discipline(d) === disc && (ctx.reviews || docType(d) !== 'CHK'));
      const hidden = ctx.reviews ? 0 : rest.filter(d => discipline(d) === disc && docType(d) === 'CHK').length;
      if (!docs.length && !hidden) continue;
      html += `<div class="dt-plan-col"><div class="dt-col-title">${esc(name)}</div>`;
      let prev = 'plan:root', first = true;
      for (const [type, typeName] of TYPES) {
        const ds = docs.filter(d => docType(d) === type);
        if (!ds.length && !(type === 'CHK' && hidden)) continue;
        const id = `plan:${disc}:${type}`;
        const body = ds.length ? typeChips(ds, ctx, nodes) : `<button type="button" class="dt-more" data-reviews="1">+${hidden} review records</button>`;
        html += box(id, `<div class="dt-name">${esc(typeName)}</div><div class="dt-meta">${ds.length || hidden} document${(ds.length || hidden) === 1 ? '' : 's'}</div>`, body, 'dt-tier');
        edges.push({from: prev, to: id, kind: first ? 'row' : 'down'}); prev = id; first = false;
      }
      html += '</div>';
    }
    return html + '</div></div>';
  }
  function milestoneView(nodes, ctx, edges, documents) {
    const groups = new Map();
    for (const d of documents) { const m = d.milestone || ''; if (!groups.has(m)) groups.set(m, []); groups.get(m).push(d); }
    const order = [...groups.keys()].sort(byMilestone);
    let prev = null, html = '<div class="dt-flow">';
    for (const m of order) {
      const all = groups.get(m), docs = ctx.reviews ? all : all.filter(d => docType(d) !== 'CHK'), hidden = all.length - docs.length;
      const id = `ms:${m}`;
      let body = '';
      for (const [disc, name] of DISCIPLINES) { const ds = docs.filter(d => discipline(d) === disc); if (ds.length) body += `<div class="dt-section"><div class="dt-section-title">${esc(name)}</div>${typeChips(ds, ctx, nodes)}</div>`; }
      if (hidden) body += `<button type="button" class="dt-more" data-reviews="1">+${hidden} review records</button>`;
      html += box(id, `<div class="dt-ms-head" style="background:${color(m)}">${esc(label(m))}</div><div class="dt-meta">${all.length} document${all.length === 1 ? '' : 's'}</div>`, body || '<p class="dt-none">Only review records.</p>', 'dt-ms');
      if (prev) edges.push({from: prev, to: id, kind: 'right'});
      prev = id;
    }
    return html + '</div>';
  }

  // ---- Lines between boxes -------------------------------------------------------------------------------------
  function drawEdges(canvas, edges) {
    canvas.querySelector('svg.dt-lines')?.remove();
    const pos = el => { let x = 0, y = 0, e = el; while (e && e !== canvas) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return {x, y, w: el.offsetWidth, h: el.offsetHeight}; };
    const find = id => canvas.querySelector(`.dt-box[data-node="${CSS.escape(id)}"]`);
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'dt-lines'); svg.setAttribute('width', canvas.scrollWidth); svg.setAttribute('height', canvas.scrollHeight); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<defs><marker id="dtArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#475569"/></marker><marker id="dtArrowShared" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#0f766e"/></marker></defs>';
    for (const e of edges) {
      const a = find(e.from), b = find(e.to); if (!a || !b) continue;
      const p = pos(a), c = pos(b), path = document.createElementNS(ns, 'path');
      let d;
      if (e.kind === 'col') { const rail = p.x + 18; d = `M${rail},${p.y + p.h} V${c.y + 22} H${c.x - 2}`; }
      else if (e.kind === 'side') { const rail = p.x + p.w + 18; d = `M${p.x + p.w},${p.y + 30} H${rail} V${c.y + 22} H${c.x - 2}`; }
      else if (e.kind === 'down') d = `M${c.x + c.w / 2},${p.y + p.h} V${c.y - 2}`;
      else if (e.kind === 'right') d = `M${p.x + p.w},${c.y + 18} H${c.x - 2}`;
      else if (e.kind === 'shared') { const sx = p.x + p.w / 2, sy = p.y + p.h, tx = c.x + c.w - 30, ty = c.y; d = `M${sx},${sy} C${sx},${sy + 90} ${tx},${ty - 90} ${tx},${ty - 2}`; }
      else { const sx = p.x + p.w / 2, sy = p.y + p.h, tx = c.x + c.w / 2, ty = c.y, mid = Math.max(sy + 14, ty - 22); d = `M${sx},${sy} V${mid} H${tx} V${ty - 2}`; }
      path.setAttribute('d', d); path.setAttribute('class', 'dt-line dt-line-' + e.kind);
      path.setAttribute('marker-end', e.kind === 'shared' ? 'url(#dtArrowShared)' : 'url(#dtArrow)');
      svg.appendChild(path);
    }
    canvas.prepend(svg);
  }

  // ---- Render --------------------------------------------------------------------------------------------------
  // Generated documents the latest full build did not produce (a unit or item removed from the configuration, a
  // document type no longer generated for it) stay in the register but are left out of the tree unless asked for.
  // Current: produced by the latest "all" build or any build after it; imported documents always count.
  function stale(documents, builds) {
    const list = Array.isArray(builds) ? builds : [], lastAll = list.map(b => b.phase).lastIndexOf('all');
    if (lastAll < 0) return new Set();
    const seen = new Set(list.slice(lastAll).flatMap(b => (b.entries || []).map(e => e.documentId)));
    return new Set(documents.filter(d => d.generationKey && !seen.has(d.id)).map(d => d.id));
  }
  function render(host, opts = {}) {
    const all = (opts.documents || []).filter(d => d && d.id), old = stale(all, opts.builds);
    const documents = state.older ? all : all.filter(d => !old.has(d.id));
    const nodes = model(documents, opts.structure);
    const ctx = {reviews: state.reviews, match: opts.match || null};
    const edges = [];
    const body = state.view === 'plan' ? planView(nodes, ctx, edges, documents) : state.view === 'milestone' ? milestoneView(nodes, ctx, edges, documents) : productView(nodes, ctx, edges);
    const present = [...new Set(documents.map(d => d.milestone || ''))].sort(byMilestone);
    const legend = present.map(m => `<span class="dt-legend-item">${milestoneTag(m)}</span>`).join('')
      + (state.view === 'product' ? '<span class="dt-legend-item"><svg width="34" height="10" aria-hidden="true"><path d="M0,5 H30" class="dt-line"/></svg> references the part numbers of</span>'
        + (edges.some(e => e.kind === 'shared') ? '<span class="dt-legend-item"><svg width="34" height="10" aria-hidden="true"><path d="M0,5 H30" class="dt-line dt-line-shared"/></svg> also used here (one document set)</span>' : '') : '');
    const viewButton = (v, text) => `<button type="button" data-view="${v}" aria-pressed="${state.view === v}">${text}</button>`;
    host.innerHTML = `<div class="dt-root">
      <div class="dt-bar"><span class="dt-views" role="group" aria-label="Tree view">${viewButton('product', 'Product structure')}${viewButton('plan', 'Plan hierarchy')}${viewButton('milestone', 'By milestone')}</span>
        <label class="dt-check"><input type="checkbox" data-toggle="reviews"${state.reviews ? ' checked' : ''}> Show review records</label>
        ${old.size ? `<label class="dt-check" title="Documents in the register that the latest full build did not produce, such as those of a unit or item removed from the configuration"><input type="checkbox" data-toggle="older"${state.older ? ' checked' : ''}> Show ${old.size} document${old.size === 1 ? '' : 's'} not in the latest build</label>` : ''}
        <span class="dt-zoom" role="group" aria-label="Zoom"><button type="button" data-zoom="out" title="Zoom out" aria-label="Zoom out">−</button><span class="dt-zoom-value">${Math.round(state.zoom * 100)}%</span><button type="button" data-zoom="in" title="Zoom in" aria-label="Zoom in">+</button><button type="button" data-zoom="fit">Fit</button><button type="button" data-zoom="reset">100%</button></span>
        <span class="dt-count">${documents.length} document${documents.length === 1 ? '' : 's'}</span></div>
      ${documents.length ? `<div class="dt-legend">${legend}</div>` : ''}
      ${documents.length ? `<div class="dt-scroll"><div class="dt-canvas" style="zoom:${state.zoom}">${body}</div></div>` : '<p class="dt-none">No documents yet. Build the configuration, or import documents, to see the tree.</p>'}
    </div>`;
    const canvas = host.querySelector('.dt-canvas'), again = () => render(host, opts);
    // Lines follow the boxes: drawn after layout and again whenever the canvas changes size (window resized,
    // a list opened), since the plan and milestone views are centered.
    host._dtObserver?.disconnect();
    if (canvas) { let queued = false; const redraw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; drawEdges(canvas, edges); }); };
      redraw(); if (window.ResizeObserver) { host._dtObserver = new ResizeObserver(redraw); host._dtObserver.observe(canvas); host._dtObserver.observe(host); } }
    host.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; again(); }));
    host.querySelector('[data-toggle="reviews"]').addEventListener('change', e => { state.reviews = e.target.checked; again(); });
    host.querySelector('[data-toggle="older"]')?.addEventListener('change', e => { state.older = e.target.checked; again(); });
    host.querySelectorAll('[data-reviews]').forEach(b => b.addEventListener('click', () => { state.reviews = true; again(); }));
    host.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => {
      const z = b.dataset.zoom, scroll = host.querySelector('.dt-scroll');
      if (z === 'in') state.zoom = Math.min(1.5, +(state.zoom + 0.1).toFixed(2));
      else if (z === 'out') state.zoom = Math.max(0.3, +(state.zoom - 0.1).toFixed(2));
      else if (z === 'reset') state.zoom = 1;
      else if (canvas && scroll) state.zoom = Math.max(0.3, Math.min(1, +(scroll.clientWidth / (canvas.scrollWidth + 8)).toFixed(2)));
      if (canvas) canvas.style.zoom = state.zoom; host.querySelector('.dt-zoom-value').textContent = `${Math.round(state.zoom * 100)}%`;
    }));
    host.querySelectorAll('.dt-doc').forEach(b => b.addEventListener('click', e => { e.preventDefault(); opts.onOpen?.(b.dataset.doc); }));
  }

  // The Build tab's tree opens in its own window over the app.
  function openDialog(opts) {
    let dialog = document.getElementById('docTreeDialog');
    if (!dialog) {
      dialog = document.createElement('dialog'); dialog.id = 'docTreeDialog'; dialog.className = 'dt-dialog';
      dialog.innerHTML = '<div class="dt-dialog-head"><h3>Document tree</h3><button type="button" class="secondary" data-close>Close</button></div><div class="dt-dialog-body"></div>';
      document.body.appendChild(dialog);
      dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    }
    dialog.querySelector('h3').textContent = opts.title || 'Document tree';
    const open = opts.onOpen;
    render(dialog.querySelector('.dt-dialog-body'), {...opts, onOpen: id => { dialog.close(); open?.(id); }});
    if (!dialog.open) dialog.showModal();
  }

  window.isafDocTree = {render, openDialog, _model: model, _discipline: discipline, _docType: docType, _stale: stale};
})();
