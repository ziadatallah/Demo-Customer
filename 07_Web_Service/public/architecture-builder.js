// Graphical architecture builder (IDEA_PARKING_LOT.md, "Graphical architecture builder"; built in nightly chunks on
// feature/graphical-builder from 4 December 2026, plan and log in 00_Docs/developer/GRAPHICAL_BUILDER_PROGRESS.md).
//
// A Diagram view beside the Config Data tabs: a palette on the left (the program type, System, LRU) and a canvas
// with one block for the Program and one per row of the System/LRU sheet, each unit drawn under the unit its
// Parent Unit names. The links are the data: a line is the child's `parent_unit` cell, with no edge table, so the
// diagram and the grid cannot disagree. Every render reads `configData` afresh and keeps no copy of the model.
//
// Chunk 2: blocks laid out automatically as a top-down tree. Chunk 3: drag a System or LRU from the palette onto the
// canvas to add a row through the same path as the tab's Add Item button (`intakeUI.addRow`, so ids, the row limit,
// the required marks and the licensed caps come with it); click a block to select it; drag it, or use the arrow
// keys, to move it. Positions are view state held in memory, keyed on the row object (so they follow a renamed id or
// a reordered sheet) and never written to the register sheets; chunk 6 saves them in the advisory Layout sheet.
// Chunk 4: links. Drag the dot at the top of a unit onto a System block to make that System
// its Parent Unit, or onto the Program block to clear it (or click the dot, or press L on the block, then choose the
// parent). Every link is asked of `unitLinks.canLink` first, the rule the validator uses too: only a System can be a
// parent, no loops, no parent for an LRU in an LRU program; one parent per unit, so a new link replaces the old one.
// An accepted link writes the child's Parent Unit through `writeConfigValue` in index.html, the grid's own write.
// Chunk 5: the property dialog. Double-click a block (or select it and press Enter, or use "Edit fields") to open a
// dialog holding that item's fields: for a unit, the System/LRU card's fields (`configArrayKeys`, `configCardField`:
// getFieldMeta, the required marks, the help buttons and makeValueCell's controls); for the Program block, the
// Program tab's rows (`configObjectRows`). The dialog sits inside #configTabContent, so the tab's own input and change
// listeners do the writing (applyConfigInput, writeConfigValue, the id rename that updates every reference, TBD), and
// the item counts are read-only there as on the grid. Its Parent Unit list grays the Systems canLink refuses.
// Chunk 6: delete a unit (Delete key or the Delete button; a System with units inside asks whether to keep them, with
// their Parent Unit cleared, or delete them too; owner, 6 December 2026), positions saved with the workbook in the
// advisory "19. Diagram Layout" sheet (configDraftMods._layout, written by diagram_layout.py, read back as
// configData._layout), and Auto-arrange, which drops every saved position and returns to the automatic layout.
// Chunk 8a: undo and redo of the diagram's own changes (add, move, link, delete, auto-arrange, and one edit session in
// the property dialog), from the bar's Undo and Redo buttons or Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl+Y. Each step
// keeps a copy of configData and configDraftMods (the configuration draft, its open decisions and its saved layout)
// and of the block positions, and puts it back in place, so the rows keep their identity. A change made outside the
// diagram (a tab, Program Intake, Discard) clears the history rather than being undone with it.
// Chunk 8b: pan and zoom. The blocks sit in one scaled group, so the model keeps its own coordinates at every zoom
// (positions saved in the layout sheet do not depend on it). Zoom with the -, 100% (back to 100%), + and Fit buttons
// on the canvas, Ctrl/Cmd and the mouse wheel or a trackpad pinch (around the pointer), or the -, + and 0 keys; drag
// the empty canvas to pan. Zoom is view state only, kept while the page is open.
// Chunk 8c: software and hardware item blocks (shown unless "Show items" is cleared). An item sits in a column beside
// the first unit its Parent System names, joined by a bus line; a further parent (one load installed in two LRUs) has
// its own solid line too (owner, 7 December 2026: solid lines only). The line is the item's `parent_system` cell, a list: drag the dot on an item's left onto a
// System or LRU to add that unit (the others are kept), or onto the Program block to clear it, as asked of
// `unitLinks.canAttachItem` first (V147: in an LRU program with more than one LRU an item needs at least one). To take
// one unit off an item, use its fields (double-click), as on the grid. The palette adds items through `intakeUI.addRow`
// (dropped on a unit, the item starts inside it), Delete removes one through `removeRow`, and the dialog shows the item's
// Software or Hardware Items card. Item positions are saved too, keyed "sw:<id>" and "hw:<id>".
//
// Visio-style editing (owner, 8 December 2026): select several blocks (Shift or Ctrl/Cmd and a click, a selection
// rectangle on the empty canvas, Ctrl/Cmd+A), move them together, edit their shared fields in one dialog (fields not
// shared are disabled), delete them together, and move a line's middle segments by their handles. Panning is the middle
// button or Space and a drag. Details in GRAPHICAL_BUILDER_PROGRESS.md (8 December 2026).
//
// Hand-rolled SVG, no third-party code and no CDN (customers run on-premise). The link rules come from the browser
// build of 03_Build_Engine/src/unit_links.js (public/unit-links.js, global `unitLinks`), so they are written once.
(() => {
  const SVG = 'http://www.w3.org/2000/svg';
  const UNIT = {w: 196, h: 66}, PROGRAM = {w: 264, h: 70}, GAP_X = 22, GAP_Y = 56, PAD = 24, HEAD = 20;
  const COLORS = {program: '#0f1f36', SYSTEM: '#1F3A5F', LRU: '#3A6B9F', '': '#64748b', software_items: '#047857', hardware_items: '#1d4ed8'};
  // Software and hardware items (chunk 8c): smaller blocks in a column beside their unit's sub-units.
  const ITEM = {w: 172, h: 42}, ITEM_GAP = 8, ITEM_INDENT = 22;
  const SECTIONS = ['software_items', 'hardware_items'], LISTS = ['systems', ...SECTIONS];
  const ITEM_KIND = {software_items: 'Software item', hardware_items: 'Hardware item'};
  const ITEM_TAB = {software_items: 'Software Items', hardware_items: 'Hardware Items'};
  const ITEM_LAYOUT = {software_items: 'sw:', hardware_items: 'hw:'};
  const BROKEN = '#B23A3A', WARN = '#B7791F';
  const PROGRAM_TYPES = {AIRCRAFT: 'Aircraft', SYSTEM: 'System', LRU: 'LRU'};
  const links = () => window.unitLinks;
  const str = v => String(v ?? '').trim();
  const config = () => (typeof configData !== 'undefined' ? configData : null);
  const ROOM = 160, LANE = 12, NUDGE = 10, NUDGE_BIG = 50, DRAG_START = 4, DOUBLE_CLICK = 450;
  // The Program block's key in the saved layout (unit ids never contain brackets).
  const PROGRAM_KEY = '(program)', LAYOUT_LIMIT = 100000;
  const ZOOM_MIN = 0.3, ZOOM_MAX = 2, ZOOM_STEP = 1.25;
  // Pan and zoom (chunk 8b): the scale of the drawing, and where to scroll after the next redraw (a zoom keeps the
  // point under the pointer, or the middle of the view, where it was).
  let zoom = 1, pendingScroll = null;
  // Screen pixels per CSS pixel. The page root carries CSS zoom (ui-scale.css, 0.8 by default), so a pointer's client
  // coordinates are not the canvas's CSS pixels: measured, as index.html does for its pick lists, never assumed to be 1.
  const pageScale = () => { const e = host?.querySelector('.ab-scroll') || host, w = e?.offsetWidth; return w ? (e.getBoundingClientRect().width / w) || 1 : 1; };
  // A pointer position (client coordinates) in the drawing's own coordinates, at any page scale and zoom.
  const toModel = (svg, cx, cy) => { const r = svg.getBoundingClientRect(), k = pageScale() * zoom; return {x: (cx - r.left) / k, y: (cy - r.top) / k}; };

  // ---- View state, in memory only --------------------------------------------------------------------------------
  // Positions and the selection are keyed on the configuration's own objects (the program object and each row of
  // `configData.systems`). A newly loaded workbook brings new objects, so its blocks start from the auto-layout.
  let positions = new WeakMap();
  let selected = null;
  // Visio-style selection (owner, 8 December 2026): `picked` holds every selected block, `selected` the one clicked last
  // (the primary, which keeps the keyboard focus). A click selects one block; Shift or Ctrl/Cmd and a click adds or
  // removes one; a drag on the empty canvas draws a selection rectangle (blocks wholly inside are selected; with Shift
  // or Ctrl/Cmd they are added); Ctrl/Cmd+A selects every block; Escape clears. Dragging any selected block moves them
  // all, as do the arrow keys; Delete removes them all after one confirmation; Edit fields opens one dialog for them all.
  let picked = new Set();
  // The blocks of the current drawing ({g, n} by key), for moving a selection together; and whether Space is held (pan).
  let drawnBlocks = new Map(), spaceDown = false;
  const isPicked = obj => !!obj && picked.has(obj);
  function select(obj) { selected = obj || null; picked = new Set(obj ? [obj] : []); selLink = null; }
  // Drop the selected blocks that no longer qualify (a deleted row, hidden items); the primary moves to the last left.
  function prune(keep) {
    picked = new Set([...picked].filter(keep));
    if (!picked.has(selected)) selected = [...picked].at(-1) || null;
  }
  // The selection as rows still on their sheets, the primary last.
  const pickedObjs = (cfg = config()) => [...picked].filter(o => sectionOf(o, cfg));
  let status = '';
  // A link being chosen with the keyboard or by clicking the dot: {row}, the unit whose parent is being set.
  let linking = null;
  // The open property dialog (chunk 5), and the last plain click, to tell a double-click (the diagram is redrawn after
  // every click, so the browser's own dblclick never reaches the same element twice).
  let fieldsDialog = null, lastClick = null;
  // Item blocks shown (chunk 8c); a view choice, kept while the page is open.
  let showItems = true;
  const objOf = n => (n.kind === 'program' ? n.obj : n.row);
  // Which list of the configuration holds `obj`: 'program', 'systems', 'software_items', 'hardware_items' or ''.
  const sectionOf = (obj, cfg = config()) => (!obj || !cfg ? '' : obj === cfg.program ? 'program' : LISTS.find(s => (cfg[s] || []).includes(obj)) || '');

  // ---- Model: the blocks and the line each unit hangs from ------------------------------------------------------
  // A unit's parent is the row its Parent Unit names (by id or name, as the engine reads it). Where that cannot be
  // drawn (the name matches no row, or the chain loops) the unit hangs from the Program with a broken line, so a
  // workbook the checks would block still opens. A parent that is not a System is drawn where the data puts it,
  // with a broken line, because only a System can contain other units (V153).
  function model(cfg) {
    const L = links();
    const program = cfg?.program || {};
    const type = str(program.type).toUpperCase();
    const rows = (cfg?.systems || []).map((row, index) => ({row, index})).filter(({row}) => str(row?.id) || str(row?.name));
    const units = rows.map(r => r.row);
    const looping = new Set(L.cyclicUnits(units));
    const alone = new Set(L.parentlessLrus(units, type)), lruParents = new Set(L.lruProgramParents(units, type));
    const root = {key: 'program', kind: 'program', obj: cfg?.program || null, name: str(program.name) || 'Program', type, children: [], items: [], ...PROGRAM,
      meta: [str(program.short_name) !== str(program.name) ? str(program.short_name) : '', str(program.customer_name)].filter(Boolean).join(' · ')};
    const nodes = rows.map(({row, index}) => {
      const t = L.unitTypeOf(row);
      return {key: `systems[${index}]`, kind: 'unit', row, index, unitType: t, id: str(row.id), name: str(row.name) || str(row.id),
        kindLabel: t === 'SYSTEM' ? 'System' : t === 'LRU' || type === 'LRU' ? 'LRU' : 'Unit, Type not set',
        pn: str(row.pn) ? `${str(row.pn)}${L.dashOf(row.pn_dash)}` : '', children: [], items: [], ...UNIT};
    });
    const byRow = new Map(nodes.map(n => [n.row, n]));
    for (const n of nodes) {
      const named = str(n.row.parent_unit), parentRow = named ? L.containingSystem(n.row, units) : null;
      n.parent = root; n.broken = ''; n.warn = '';
      if (!named) { /* a standalone unit, directly in the program */ }
      else if (!parentRow) n.broken = `Parent Unit "${named}" matches no row on the System/LRU sheet.`;
      else if (looping.has(n.row)) n.broken = parentRow === n.row ? 'This unit names itself as its Parent Unit.' : `The Parent Unit chain loops back to this unit (through ${str(parentRow.id) || str(parentRow.name)}).`;
      else {
        n.parent = byRow.get(parentRow);
        if (!L.isSystemUnit(parentRow)) n.broken = `${n.parent.id || n.parent.name} is not a System; only a System can contain other units.`;
        else if (lruParents.has(n.row)) n.broken = 'In an LRU program an LRU stands alone and has no Parent Unit.';
      }
      // An LRU with no parent in an Aircraft or System program: allowed, with a warning (owner, 6 December 2026).
      if (alone.has(n.row)) n.warn = `An LRU with no parent, directly in the ${type === 'AIRCRAFT' ? 'Aircraft' : 'System'} program. Allowed; link it to a System if it is part of one.`;
      n.parent.children.push(n);
    }
    // Items (chunk 8c): each hangs from the first unit its Parent System names; the others are "also in" lines. A name
    // that matches no unit, or no parent where the program needs one (V147), is drawn red like a rejected Parent Unit.
    const items = [];
    if (showItems) for (const section of SECTIONS) (cfg?.[section] || []).forEach((row, index) => {
      if (!row || !(str(row.id) || str(row.name))) return;
      items.push({key: `${section}[${index}]`, kind: 'item', section, row, index, id: str(row.id), name: str(row.name) || str(row.id), kindLabel: ITEM_KIND[section],
        pn: str(row.pn) ? `${str(row.pn)}${L.dashOf(row.pn_dash)}` : '', children: [], items: [], also: [], ...ITEM});
    });
    const ids = new Set(units.map(u => str(u.id)).filter(Boolean));
    for (const n of items) {
      const named = L.parentIds(n.row), parents = [...new Set(L.parentUnits(n.row, units))].map(r => byRow.get(r)).filter(Boolean);
      const unresolved = L.unresolvedParents(n.row, units), dupes = L.duplicateParents(n.row);
      n.parent = parents[0] || root; n.also = parents.slice(1); n.broken = ''; n.warn = '';
      if (unresolved.length) n.broken = `Parent System ${unresolved.map(p => `"${p}"`).join(', ')} matches no row on the System/LRU sheet.`;
      else if (!named.length && type === 'LRU' && ids.size > 1) n.broken = `This LRU program lists ${ids.size} LRUs, so Parent System must name at least one.`;
      if (dupes.length) n.warn = `Parent System names ${dupes.join(', ')} more than once; the repeat is ignored.`;
      n.parent.items.push(n);
    }
    return {program: root, units: nodes, items, type, byKey: new Map([root, ...nodes, ...items].map(n => [n.key, n]))};
  }

  // ---- Auto-layout: a top-down tree, children in sheet order, subtrees side by side -------------------------------
  // A unit's items stand in one column to the right of its sub-units, on the same row, so a unit with both keeps them
  // apart and an LRU's items read as a list under it.
  function measure(n) {
    const kids = n.children.reduce((s, c, i) => s + measure(c) + (i ? GAP_X : 0), 0), col = n.items.length ? ITEM_INDENT + ITEM.w : 0;
    n.inner = kids + (kids && col ? GAP_X : 0) + col;
    n.span = Math.max(n.w, n.inner);
    return n.span;
  }
  function place(n, left, top) {
    n.y = top;
    const below = top + n.h + GAP_Y, from = left + (n.span - n.inner) / 2;
    let x = from;
    for (const c of n.children) { place(c, x, below); x += c.span + GAP_X; }
    const colX = from + n.inner - ITEM.w;
    n.items.forEach((it, i) => { it.x = colX; it.y = below + i * (ITEM.h + ITEM_GAP); });
    const centre = n.children.length && !n.items.length ? (n.children[0].x + n.children[0].w / 2 + n.children.at(-1).x + n.children.at(-1).w / 2) / 2 : n.inner ? from + n.inner / 2 : left + n.span / 2;
    n.x = Math.min(Math.max(centre - n.w / 2, left), left + n.span - n.w);
  }
  const overlap = (a, b, gap = 0) => !(a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.y + a.h + gap <= b.y || b.y + b.h + gap <= a.y);
  // Blocks the user has placed keep their place. Once any block is placed, every block on the canvas is held where it
  // is (pinAll), so adding a row never rearranges the others; a block with no place yet (a row added on the grid)
  // keeps its tree position when that is free, and otherwise takes the first free spot in the rows below.
  function layout(m) {
    measure(m.program);
    place(m.program, PAD, PAD);
    const all = [m.program, ...m.units, ...m.items];
    const pinned = [], loose = [];
    for (const n of all) {
      const p = objOf(n) && positions.get(objOf(n));
      if (p) { n.x = p.x; n.y = p.y; n.pinned = true; pinned.push(n); } else loose.push(n);
    }
    if (pinned.length && loose.length) {
      const taken = [...pinned];
      const step = UNIT.w + GAP_X, across = Math.max(4, Math.floor((Math.max(...taken.map(n => n.x + n.w)) - PAD) / step) + 1);
      let row = Math.max(...pinned.map(n => n.y + n.h)) + GAP_Y, col = 0;
      for (const n of loose) {
        if (taken.some(t => overlap(n, t, 8))) {
          do {
            n.x = PAD + col * step; n.y = row;
            if (++col >= across) { col = 0; row += UNIT.h + GAP_Y; }
          } while (taken.some(t => overlap(n, t, 8)));
        }
        taken.push(n);
      }
    }
    return {width: Math.ceil(Math.max(...all.map(n => n.x + n.w)) + PAD), height: Math.ceil(Math.max(...all.map(n => n.y + n.h)) + PAD)};
  }
  // Hold every block where it is now drawn, and record the layout for Save Configuration Workbook.
  function pinAll(m) {
    for (const n of [m.program, ...m.units, ...m.items]) if (objOf(n)) positions.set(objOf(n), {x: Math.round(n.x), y: Math.round(n.y)});
    recordLayout();
  }

  // ---- Saved positions (chunk 6): the advisory "19. Diagram Layout" sheet -----------------------------------------
  // Read once per loaded workbook from configData._layout ({block id: {x, y}}, the Program as "(program)"). A position
  // that is missing, for an id no longer on the sheet, or not two sensible numbers is ignored: that block takes the
  // automatic layout. Saved again, keyed on the current ids, as configDraftMods._layout whenever a block is placed, so a
  // renamed id keeps its position (positions in memory are keyed on the row object).
  const savedAt = v => {
    const x = Number(v?.x), y = Number(v?.y);
    return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x <= LAYOUT_LIMIT && y <= LAYOUT_LIMIT ? {x: Math.round(x), y: Math.round(y)} : null;
  };
  // The saved key of a block: "(program)", the unit id, or "sw:" / "hw:" and the item id.
  function layoutKey(obj, cfg = config()) {
    const section = sectionOf(obj, cfg);
    return section === 'program' ? PROGRAM_KEY : section === 'systems' ? str(obj.id) : SECTIONS.includes(section) && str(obj.id) ? ITEM_LAYOUT[section] + str(obj.id) : '';
  }
  function byLayoutKey(cfg, key) {
    if (key === PROGRAM_KEY) return cfg.program || null;
    for (const section of SECTIONS) if (key.startsWith(ITEM_LAYOUT[section])) return (cfg[section] || []).find(r => str(r?.id) === key.slice(ITEM_LAYOUT[section].length)) || null;
    return (cfg.systems || []).find(r => str(r?.id) === key) || null;
  }
  const ROUTE_KEY = /^route:(.+)>(.+)#(\d{1,2})\.(\d{1,2})$/;
  function seedLayout(cfg) {
    const saved = cfg?._layout;
    if (!saved || typeof saved !== 'object') return;
    // Moved line segments: "route:<child>><parent>#<segments>.<segment>", X for a vertical segment, Y for a horizontal one.
    for (const [key, v] of Object.entries(saved)) {
      const r = ROUTE_KEY.exec(key), at = savedAt(v);
      if (!r || !at) continue;
      const c = byLayoutKey(cfg, r[1]), p = byLayoutKey(cfg, r[2]), segs = Number(r[3]), i = Number(r[4]);
      if (!c || !p || !(i > 0 && i < segs - 1)) continue;
      const old = routeFor(c, p), route = old && old.segs === segs ? old : {segs, at: {}};
      route.at[i] = vertical(i) ? at.x : at.y;
      setRoute(c, p, route);
    }
    const p = cfg.program && savedAt(saved[PROGRAM_KEY]);
    if (p) positions.set(cfg.program, p);
    for (const row of cfg.systems || []) { const q = str(row?.id) && savedAt(saved[str(row.id)]); if (q) positions.set(row, q); }
    for (const section of SECTIONS) for (const row of cfg[section] || []) { const q = str(row?.id) && savedAt(saved[ITEM_LAYOUT[section] + str(row.id)]); if (q) positions.set(row, q); }
  }
  function layoutSnapshot(cfg = config()) {
    const out = {};
    if (!cfg) return out;
    const p = cfg.program && positions.get(cfg.program);
    if (p) out[PROGRAM_KEY] = {x: p.x, y: p.y};
    for (const row of cfg.systems || []) { const q = positions.get(row); if (q && str(row?.id)) out[str(row.id)] = {x: q.x, y: q.y}; }
    for (const section of SECTIONS) for (const row of cfg[section] || []) { const q = positions.get(row); if (q && str(row?.id)) out[ITEM_LAYOUT[section] + str(row.id)] = {x: q.x, y: q.y}; }
    for (const c of [cfg.program, ...LISTS.flatMap(k => cfg[k] || [])]) {
      const byParent = c && routes.get(c), ck = byParent && layoutKey(c, cfg);
      if (!ck) continue;
      for (const [p, route] of byParent) {
        const pk = layoutKey(p, cfg);
        if (!pk) continue;
        for (const [i, at] of Object.entries(route.at)) out[`route:${ck}>${pk}#${route.segs}.${i}`] = vertical(Number(i)) ? {x: at, y: 0} : {x: 0, y: at};
      }
    }
    return out;
  }
  function recordLayout() {
    const cfg = config();
    if (!cfg || typeof configDraftMods === 'undefined') return;
    const snap = layoutSnapshot(cfg);
    cfg._layout = snap;
    configDraftMods._layout = snap;
  }

  // ---- Drawing -----------------------------------------------------------------------------------------------------
  const el = (name, attrs = {}, parent) => {
    const e = document.createElementNS(SVG, name);
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) e.setAttribute(k, String(v));
    if (parent) parent.appendChild(e);
    return e;
  };
  const fit = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);
  // A label that must stay inside its block: trimmed by characters first (fit), then by its measured width once drawn
  // (clampTexts), because a character count cannot tell a narrow name from a wide one.
  function fitText(parent, cls, x, y, text, roughMax, width) {
    const t = el('text', {class: cls, x, y, 'data-max': Math.max(10, Math.round(width))}, parent);
    t.dataset.full = text;
    t.textContent = fit(text, roughMax);
    return t;
  }
  function clampTexts(scope) {
    for (const t of scope.querySelectorAll('text[data-max]')) {
      const full = t.dataset.full ?? t.textContent, max = Number(t.dataset.max);
      t.textContent = full;
      if (!(typeof t.getComputedTextLength === 'function') || t.getComputedTextLength() <= max) continue;
      let lo = 0, hi = full.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        t.textContent = full.slice(0, mid).trimEnd() + '…';
        if (t.getComputedTextLength() <= max) lo = mid; else hi = mid - 1;
      }
      t.textContent = full.slice(0, lo).trimEnd() + '…';
    }
  }
  // A rounded block with a colored heading band carrying its kind.
  function block(svg, n) {
    if (n.kind === 'item') return itemBlock(svg, n);
    const color = n.kind === 'program' ? COLORS.program : COLORS[n.unitType] || (n.kindLabel === 'LRU' ? COLORS.LRU : COLORS['']);
    const isSelected = isPicked(objOf(n)), isLinking = !!linking && n.row === linking.row;
    const g = el('g', {class: `ab-block ab-${n.kind}${isSelected ? ' ab-selected' : ''}${isSelected && picked.size > 1 && objOf(n) === selected ? ' ab-primary' : ''}${isLinking ? ' ab-linking' : ''}`, transform: `translate(${n.x},${n.y})`, 'data-key': n.key, ...(n.id ? {'data-id': n.id} : {}),
      tabindex: 0, role: 'button', 'aria-pressed': String(isSelected)}, svg);
    const label = n.kind === 'program'
      ? `Program: ${n.name}${n.type ? `, ${PROGRAM_TYPES[n.type] || n.type} program` : ''}`
      : `${n.kindLabel}: ${n.name}${n.id && n.id !== n.name ? ` (${n.id})` : ''}${n.pn ? `, PN ${n.pn}` : ''}${n.broken ? `. ${n.broken}` : ''}${n.warn ? `. ${n.warn}` : ''}`;
    el('title', {}, g).textContent = label;
    g.setAttribute('aria-label', `${label}. ${linking ? 'Enter makes it the parent of the unit or item being linked; Escape cancels.' : `Arrow keys move it${n.kind === 'unit' ? '; L sets its parent' : ''}.`}`);
    el('rect', {class: 'ab-halo', x: -5, y: -5, width: n.w + 10, height: n.h + 10, rx: 10}, g);
    el('rect', {class: 'ab-body', width: n.w, height: n.h, rx: 7, stroke: n.broken ? BROKEN : n.warn ? WARN : color}, g);
    el('path', {class: 'ab-head', d: `M0,${HEAD} V7 Q0,0 7,0 H${n.w - 7} Q${n.w},0 ${n.w},7 V${HEAD} Z`, fill: color}, g);
    const kind = n.kind === 'program' ? (n.type ? `${PROGRAM_TYPES[n.type] || n.type} program` : 'Program') : n.kindLabel;
    el('text', {class: 'ab-kind', x: 9, y: 14}, g).textContent = kind.toUpperCase();
    fitText(g, 'ab-name', 9, HEAD + 19, n.name, n.kind === 'program' ? 29 : 24, n.w - 18);
    const meta = n.kind === 'program' ? n.meta : [n.id && n.id !== n.name ? n.id : '', n.pn && `PN ${n.pn}`].filter(Boolean).join(' · ');
    if (meta) fitText(g, 'ab-meta', 9, HEAD + 36, meta, n.kind === 'program' ? 42 : 31, n.w - 18);
    if (n.broken) el('text', {class: 'ab-flag', x: n.w - 9, y: 14, 'text-anchor': 'end'}, g).textContent = '!';
    else if (n.warn) {
      el('circle', {class: 'ab-flag-warn', cx: n.w - 13, cy: 10, r: 7}, g);
      el('text', {class: 'ab-flag', x: n.w - 13, y: 14, 'text-anchor': 'middle'}, g).textContent = '!';
    }
    // The link dot: where the line from the parent arrives. Drag it onto the parent (chunk 4).
    if (n.kind === 'unit') {
      const h = el('g', {class: 'ab-handle', transform: `translate(${n.w / 2},0)`, 'data-handle': n.key}, g);
      el('title', {}, h).textContent = 'Drag onto a System to make it the Parent Unit, or onto the Program to clear it.';
      el('circle', {class: 'ab-handle-hit', r: 11}, h);
      el('circle', {class: 'ab-handle-dot', r: 5.5, stroke: color}, h);
    }
    return g;
  }
  // An item: a slim block with a colored edge (software teal, hardware brown), its name, and its id and PN; the link dot
  // is on its left, where the line from its unit arrives.
  function itemBlock(svg, n) {
    const color = COLORS[n.section];
    const isSelected = isPicked(n.row), isLinking = !!linking && n.row === linking.row;
    const g = el('g', {class: `ab-block ab-item${isSelected ? ' ab-selected' : ''}${isSelected && picked.size > 1 && n.row === selected ? ' ab-primary' : ''}${isLinking ? ' ab-linking' : ''}`, transform: `translate(${n.x},${n.y})`, 'data-key': n.key, ...(n.id ? {'data-id': n.id} : {}),
      'data-section': n.section, tabindex: 0, role: 'button', 'aria-pressed': String(isSelected)}, svg);
    const inside = [n.parent, ...n.also].filter(p => p.kind === 'unit').map(p => p.name);
    const label = `${n.kindLabel}: ${n.name}${n.id && n.id !== n.name ? ` (${n.id})` : ''}${n.pn ? `, PN ${n.pn}` : ''}${inside.length ? `, in ${inside.join(' and ')}` : ', no Parent System'}${n.broken ? `. ${n.broken}` : ''}${n.warn ? `. ${n.warn}` : ''}`;
    el('title', {}, g).textContent = label;
    g.setAttribute('aria-label', `${label}. ${linking ? 'Enter makes it the parent of the unit being linked; Escape cancels.' : 'Arrow keys move it; L adds a unit to its Parent System.'}`);
    el('rect', {class: 'ab-halo', x: -5, y: -5, width: n.w + 10, height: n.h + 10, rx: 9}, g);
    el('rect', {class: 'ab-body', width: n.w, height: n.h, rx: 6, stroke: n.broken ? BROKEN : n.warn ? WARN : color}, g);
    el('path', {class: 'ab-item-edge', d: `M6,0 V${n.h} Q0,${n.h} 0,${n.h - 6} V6 Q0,0 6,0 Z`, fill: color}, g);
    fitText(g, 'ab-name ab-item-name', 12, 17, n.name, 23, n.w - 20 - (n.broken || n.warn ? 16 : 0));
    const meta = [n.section === 'software_items' ? 'SW' : 'HW', n.id && n.id !== n.name ? n.id : '', n.pn && `PN ${n.pn}`].filter(Boolean).join(' · ');
    fitText(g, 'ab-meta', 12, 32, meta, 30, n.w - 20);
    if (n.broken) el('text', {class: 'ab-flag', x: n.w - 8, y: 15, 'text-anchor': 'end'}, g).textContent = '!';
    else if (n.warn) {
      el('circle', {class: 'ab-flag-warn', cx: n.w - 11, cy: 10, r: 6}, g);
      el('text', {class: 'ab-flag', x: n.w - 11, y: 14, 'text-anchor': 'middle'}, g).textContent = '!';
    }
    const h = el('g', {class: 'ab-handle', transform: `translate(0,${n.h / 2})`, 'data-handle': n.key}, g);
    el('title', {}, h).textContent = 'Drag onto a System or LRU to add it to this item\'s Parent System, or onto the Program to clear it.';
    el('circle', {class: 'ab-handle-hit', r: 11}, h);
    el('circle', {class: 'ab-handle-dot', r: 5, stroke: color}, h);
    return g;
  }
  // An item's line runs from its unit's bottom into the gap below it, along the bus beside the item column, and into
  // the dot on the item's left; a second parent's line takes the same route from that unit (itemPoints). A unit's line
  // is an elbow from the parent's bottom to the child's top, where its link dot is. When the user has put the child
  // level with or above its parent, the line drops into the gap below the parent, runs up the gutter beside the child
  // and enters its top from the gap above it, so it never runs along a row of blocks (unitPoints).
  // Every line drawn, so a moved block takes the lines at both its ends with it: {el, hit, handles, group, p, c}.
  const pathOf = l => toD(pointsOf(l));
  function line(svg, n, p = n.parent, also = false) {
    const broken = n.broken && (n.kind !== 'item' || p.kind === 'program');
    const l = {p, c: n};
    l.group = el('g', {class: `ab-link-group${isSelLink(l) ? ' ab-link-selected' : ''}`, 'data-child': n.key, 'data-parent': p.key}, svg);
    l.el = el('path', {class: `ab-link${n.kind === 'item' ? ' ab-link-item' : ''}${also ? ' ab-link-also' : ''}${broken ? ' ab-link-broken' : ''}`, 'data-child': n.key, 'data-parent': p.key}, l.group);
    l.hit = el('path', {class: 'ab-link-hit'}, l.group);
    el('title', {}, l.hit).textContent = 'Click to select this line; drag a segment between the ends to move it.';
    l.handles = el('g', {class: 'ab-seg-handles'}, l.group);
    drawLine(l);
    return l;
  }
  function draw(m) {
    const size = layout(m);
    const svg = el('svg', {class: 'ab-canvas', width: Math.ceil((size.width + ROOM) * zoom), height: Math.ceil((size.height + ROOM) * zoom), role: 'group'});
    // Everything is drawn in one group scaled by the zoom, in the model's own coordinates.
    const stage = el('g', {class: 'ab-stage', transform: zoom === 1 ? null : `scale(${zoom})`}, svg);
    const systems = m.units.filter(n => n.unitType === 'SYSTEM').length, broken = m.units.filter(n => n.broken).length;
    svg.setAttribute('aria-label', `Architecture of ${m.program.name}: ${systems} system${systems === 1 ? '' : 's'} and ${m.units.length - systems} other unit${m.units.length - systems === 1 ? '' : 's'}${broken ? `, ${broken} with a Parent Unit the checks reject` : ''}${m.items.length ? `; ${m.items.length} software and hardware item${m.items.length === 1 ? '' : 's'}` : ''}.`);
    const lines = el('g', {class: 'ab-links'}, stage);
    const paths = [];
    for (const n of m.units) paths.push(line(lines, n));
    for (const n of m.items) { paths.push(line(lines, n)); for (const p of n.also) paths.push(line(lines, n, p, true)); }
    for (const l of paths) wireLine(l, m, svg);
    drawnBlocks = new Map();
    for (const n of [m.program, ...m.units, ...m.items]) { const g = block(stage, n); drawnBlocks.set(n.key, {g, n}); wire(g, n, m, paths); }
    // The empty canvas (owner, 8 December 2026: the drawing area behaves as Visio's). A drag draws a selection
    // rectangle: the blocks wholly inside it are selected (added to the selection with Shift or Ctrl/Cmd). A click
    // cancels a link being chosen, or clears the selection. The view pans with the middle button, or with Space held
    // and a drag, as well as with the scroll bars and the wheel.
    svg.addEventListener('pointerdown', e => {
      if (e.target !== svg && !e.target.classList?.contains('ab-marquee')) return;
      const pan = e.button === 1 || (e.button === 0 && spaceDown);
      if (e.button !== 0 && !pan) return;
      e.preventDefault();
      const scroll = svg.parentNode, from = {x: e.clientX, y: e.clientY, left: scroll.scrollLeft, top: scroll.scrollTop}, k = pageScale();
      const adding = e.shiftKey || e.ctrlKey || e.metaKey, start = toModel(svg, e.clientX, e.clientY), base = new Set(adding ? picked : []);
      let dragging = false, box = null, inside = [];
      svg.setPointerCapture?.(e.pointerId);
      const onMove = ev => {
        if (ev.pointerId !== e.pointerId) return;
        if (!dragging && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < DRAG_START) return;
        if (!dragging) { dragging = true; svg.classList.add(pan ? 'ab-panning' : 'ab-selecting'); }
        if (pan) { scroll.scrollLeft = from.left - (ev.clientX - from.x) / k; scroll.scrollTop = from.top - (ev.clientY - from.y) / k; return; }
        const at = toModel(svg, ev.clientX, ev.clientY);
        const r = {x: Math.min(start.x, at.x), y: Math.min(start.y, at.y), w: Math.abs(at.x - start.x), h: Math.abs(at.y - start.y)};
        box ??= el('rect', {class: 'ab-marquee'}, stage);
        for (const [a, v] of Object.entries({x: r.x, y: r.y, width: r.w, height: r.h})) box.setAttribute(a, v);
        inside = [...drawnBlocks.values()].filter(d => d.n.x >= r.x && d.n.y >= r.y && d.n.x + d.n.w <= r.x + r.w && d.n.y + d.n.h <= r.y + r.h);
        for (const d of drawnBlocks.values()) d.g.classList.toggle('ab-selected', base.has(objOf(d.n)) || inside.includes(d));
      };
      const onUp = ev => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
        if (svg.hasPointerCapture?.(ev.pointerId)) svg.releasePointerCapture(ev.pointerId);
        svg.classList.remove('ab-panning', 'ab-selecting');
        box?.remove();
        if (pan) return;
        if (dragging && ev.type !== 'pointercancel') {
          picked = new Set([...base, ...inside.map(d => objOf(d.n))]);
          selected = inside.length ? objOf(inside.at(-1).n) : [...picked].at(-1) || null;
          linking = null;
          status = picked.size ? `${picked.size} block${picked.size === 1 ? '' : 's'} selected.${picked.size > 1 ? ' Drag one to move them all; Edit fields opens their shared fields.' : ''}` : 'No block lies wholly inside the rectangle.';
          rerender(!!selected);
          return;
        }
        if (dragging) { rerender(); return; }
        if (linking) { linking = null; status = 'No link drawn.'; rerender(); }
        else if ((picked.size || selLink) && !adding) { select(null); status = ''; rerender(); }
      };
      window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
    });
    // The middle button would otherwise start the browser's own autoscroll.
    svg.addEventListener('auxclick', e => { if (e.button === 1) e.preventDefault(); });
    return svg;
  }

  // ---- Connector routes (owner, 8 December 2026: "move the connectors using their mid nodes", as in Visio) -----------
  // Every line is orthogonal and starts with a vertical segment from the parent, so segment i is vertical when i is even
  // and horizontal when it is odd. The first and last segments meet the blocks; each segment between them can be
  // dragged by its middle handle (or by the segment itself) across its own direction, and the segments beside it
  // stretch to follow. A moved segment is kept as one coordinate, for that line and that number of segments; if the
  // blocks move so that the line's shape changes, the line goes back to its automatic route. Double-click a line to put
  // it back yourself. Held per child and parent object, like positions, and saved in the Diagram Layout sheet as rows
  // "route:<child>><parent>#<segments>.<segment>" (X for a vertical segment, Y for a horizontal one).
  let routes = new WeakMap(), selLink = null;
  const routeFor = (c, p) => routes.get(c)?.get(p) || null;
  function setRoute(c, p, route) {
    let byParent = routes.get(c);
    if (!route) { byParent?.delete(p); return; }
    if (!byParent) routes.set(c, byParent = new Map());
    byParent.set(p, route);
  }
  // The automatic routes, as points.
  function unitPoints(n) {
    const p = n.parent, px = p.x + p.w / 2, py = p.y + p.h, cx = n.x + n.w / 2;
    if (n.y >= py) { const mid = (py + n.y) / 2; return [[px, py], [px, mid], [cx, mid], [cx, n.y]]; }
    const lane = py + LANE, above = n.y - LANE;
    const gx = n.x >= p.x + p.w ? n.x - LANE : n.x + n.w <= p.x ? n.x + n.w + LANE : Math.max(n.x + n.w, p.x + p.w) + LANE;
    return [[px, py], [px, lane], [gx, lane], [gx, above], [cx, above], [cx, n.y]];
  }
  function itemPoints(p, n) {
    const px = p.x + p.w / 2, py = p.y + p.h, iy = n.y + n.h / 2, bx = n.x - ITEM_INDENT / 2;
    const lane = n.y >= py + 8 ? py + Math.min(GAP_Y / 2, (n.y - py) / 2) : py + LANE;
    return [[px, py], [px, lane], [bx, lane], [bx, iy], [n.x, iy]];
  }
  const vertical = i => i % 2 === 0;
  function moveSegment(pts, i, at) {
    const k = vertical(i) ? 0 : 1;
    pts[i][k] = at; pts[i + 1][k] = at;
  }
  // The points of a line: the automatic route with any moved segments applied.
  function pointsOf(l, extra = null) {
    const pts = l.c.kind === 'item' ? itemPoints(l.p, l.c) : unitPoints(l.c), route = routeFor(objOf(l.c), objOf(l.p));
    const segs = pts.length - 1;
    if (route && route.segs === segs) for (const [i, at] of Object.entries(route.at)) if (i > 0 && i < segs - 1) moveSegment(pts, Number(i), at);
    if (extra) moveSegment(pts, extra.i, extra.at);
    return pts;
  }
  const toD = pts => `M${pts.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(' L')}`;
  const isSelLink = l => !!selLink && selLink.c === objOf(l.c) && selLink.p === objOf(l.p);
  // Redraw a line, its wide invisible hit path and, when it is the selected line, its segment handles.
  function drawLine(l, extra = null) {
    const pts = pointsOf(l, extra), d = toD(pts);
    l.el.setAttribute('d', d);
    l.hit.setAttribute('d', d);
    l.handles.replaceChildren();
    if (!isSelLink(l)) return;
    for (let i = 1; i < pts.length - 2; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      const h = el('rect', {class: `ab-seg-handle ${vertical(i) ? 'ab-seg-v' : 'ab-seg-h'}`, x: mx - 5, y: my - 5, width: 10, height: 10, rx: 2, 'data-seg': i}, l.handles);
      el('title', {}, h).textContent = vertical(i) ? 'Drag left or right to move this segment.' : 'Drag up or down to move this segment.';
    }
  }
  // The middle segment nearest a point, or -1 (the end segments stay on the blocks).
  function nearestSegment(pts, x, y) {
    let best = -1, dist = Infinity;
    for (let i = 1; i < pts.length - 2; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const d = vertical(i) ? Math.abs(x - ax) + Math.max(0, Math.min(ay, by) - y, y - Math.max(ay, by)) : Math.abs(y - ay) + Math.max(0, Math.min(ax, bx) - x, x - Math.max(ax, bx));
      if (d < dist) { dist = d; best = i; }
    }
    return dist <= 10 ? best : -1;
  }
  function wireLine(l, m, svg) {
    const start = e => {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      if (linking) { linking = null; }
      const at0 = toModel(svg, e.clientX, e.clientY), pts = pointsOf(l);
      const seg = e.target.dataset?.seg ? Number(e.target.dataset.seg) : nearestSegment(pts, at0.x, at0.y);
      const was = isSelLink(l), from = {x: e.clientX, y: e.clientY};
      select(null);
      selLink = {c: objOf(l.c), p: objOf(l.p)};
      l.group.classList.add('ab-link-selected');
      drawLine(l);
      let moving = false, at = null;
      const onMove = ev => {
        if (ev.pointerId !== e.pointerId || seg < 0) return;
        if (!moving && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < DRAG_START) return;
        moving = true;
        const p = toModel(svg, ev.clientX, ev.clientY);
        at = Math.max(0, Math.round(vertical(seg) ? p.x : p.y));
        drawLine(l, {i: seg, at});
      };
      const onUp = ev => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
        const name = `the line from ${describe(l.p)} to ${describe(l.c)}`;
        const now = Date.now(), again = !moving && was && !!lastClick && lastClick.obj === l.el && now - lastClick.t < DOUBLE_CLICK;
        lastClick = moving || again ? null : {obj: l.el, t: now};
        if (moving && ev.type !== 'pointercancel' && at !== null) {
          const before = capture(`move ${name}`), c = objOf(l.c), p = objOf(l.p), segs = pts.length - 1, old = routeFor(c, p);
          const route = {segs, at: {...(old && old.segs === segs ? old.at : {}), [seg]: at}};
          setRoute(c, p, route);
          recordLayout(); remember(before);
          status = `Moved a segment of ${name}. Double-click the line to put it back on its automatic route.`;
        } else if (again && routeFor(objOf(l.c), objOf(l.p))) {
          const before = capture(`reset ${name}`);
          setRoute(objOf(l.c), objOf(l.p), null);
          recordLayout(); remember(before);
          status = `Put ${name} back on its automatic route.`;
        } else status = `Selected ${name}. Drag a square handle to move a segment; double-click to reset the route.`;
        rerender();
      };
      window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
    };
    l.hit.addEventListener('pointerdown', start);
    l.handles.addEventListener('pointerdown', start);
  }

  // ---- Select and move -------------------------------------------------------------------------------------------
  const describe = n => (n.kind === 'program' ? `the Program block` : `${n.kindLabel} ${n.name}${n.id && n.id !== n.name ? ` (${n.id})` : ''}`);
  // Move a block on screen without redrawing the rest: its own line and the lines to its children follow it.
  function moveTo(g, n, x, y, paths) {
    n.x = Math.max(0, Math.round(x)); n.y = Math.max(0, Math.round(y));
    g.setAttribute('transform', `translate(${n.x},${n.y})`);
    for (const l of paths) if (l.p === n || l.c === n) drawLine(l);
  }
  function wire(g, n, m, paths) {
    const handle = g.querySelector('.ab-handle');
    if (handle) dragLink(handle, g, n, m);
    g.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      // Choosing a parent: a click on a block makes it the parent.
      if (linking) { const row = linking.row; link(row, n, m); return; }
      const obj = objOf(n), adding = e.shiftKey || e.ctrlKey || e.metaKey, wasPicked = isPicked(obj);
      // Dragging a selected block moves every selected block; dragging another (without Shift or Ctrl/Cmd) selects it
      // alone first, as in Visio. Shift or Ctrl/Cmd and a drag adds the block to the selection and moves them all.
      if (!wasPicked && !adding) select(obj);
      else if (!wasPicked) { picked.add(obj); selected = obj; }
      const group = [...drawnBlocks.values()].filter(d => isPicked(objOf(d.n)));
      const from = {x: e.clientX, y: e.clientY}, origin = new Map(group.map(d => [d, {x: d.n.x, y: d.n.y}])), k = pageScale() * zoom;
      let moving = false;
      // Raise the blocks above the others before capturing the pointer (moving a node in the DOM drops a capture).
      for (const d of group) d.g.parentNode.appendChild(d.g);
      g.parentNode.appendChild(g);
      g.focus({preventScroll: true});
      g.setPointerCapture?.(e.pointerId);
      const onMove = ev => {
        if (ev.pointerId !== e.pointerId) return;
        const dx = ev.clientX - from.x, dy = ev.clientY - from.y;
        if (!moving && Math.hypot(dx, dy) < DRAG_START) return;
        if (!moving) { moving = true; for (const d of group) d.g.classList.add('ab-dragging'); }
        // The group keeps its shape: no block goes past the canvas's top or left edge.
        const minX = Math.min(...group.map(d => origin.get(d).x)), minY = Math.min(...group.map(d => origin.get(d).y));
        const mx = Math.max(-minX, dx / k), my = Math.max(-minY, dy / k);
        for (const d of group) moveTo(d.g, d.n, origin.get(d).x + mx, origin.get(d).y + my, paths);
      };
      const onUp = ev => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
        if (g.hasPointerCapture?.(ev.pointerId)) g.releasePointerCapture(ev.pointerId);
        const now = Date.now(), again = !moving && !adding && !!lastClick && lastClick.obj === obj && now - lastClick.t < DOUBLE_CLICK;
        lastClick = moving || again || adding ? null : {obj, t: now};
        const what = group.length > 1 ? `${group.length} blocks` : describe(n);
        if (moving && ev.type !== 'pointercancel') { const before = capture(`move ${what}`); pinAll(m); remember(before); status = `Moved ${what}.`; }
        else if (moving) { for (const d of group) moveTo(d.g, d.n, origin.get(d).x, origin.get(d).y, paths); status = ''; }
        else if (adding && wasPicked) { picked.delete(obj); if (selected === obj) selected = [...picked].at(-1) || null; status = picked.size ? `${picked.size} block${picked.size === 1 ? '' : 's'} selected.` : ''; }
        else if (adding) status = `${picked.size} blocks selected. Edit fields opens their shared fields.`;
        // A click (no drag) on one block of a selection selects that block alone, as in Visio.
        else { select(obj); status = `Selected ${describe(n)}.`; }
        rerender(true);
        if (again) openFields(obj);
      };
      window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
    });
    g.addEventListener('keydown', e => {
      const step = e.shiftKey ? NUDGE_BIG : NUDGE;
      const by = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step]}[e.key];
      if (by) {
        e.preventDefault();
        // The arrow keys move every selected block when this one is selected, else this block alone.
        if (!isPicked(objOf(n))) select(objOf(n));
        const group = [...drawnBlocks.values()].map(d => d.n).filter(x => isPicked(objOf(x)));
        const mx = Math.max(by[0], -Math.min(...group.map(x => x.x))), my = Math.max(by[1], -Math.min(...group.map(x => x.y)));
        // A run of arrow presses on one selection is one step to undo.
        const what = group.length > 1 ? `${group.length} blocks` : describe(n);
        const before = capture(`move ${what}`);
        for (const x of group) { x.x += mx; x.y += my; }
        selected = objOf(n); pinAll(m); remember(before, `nudge:${group.map(x => x.key).join(',')}`); status = `Moved ${what}.`;
        rerender(true);
      } else if ((e.key === 'Enter' || e.key === ' ') && linking) {
        e.preventDefault();
        link(linking.row, n, m);
      } else if (e.key === 'Enter' && isPicked(objOf(n))) {
        // Enter on a selected block opens its fields, as a double-click does; with several selected, their shared fields.
        e.preventDefault();
        if (picked.size > 1) openFields(null); else openFields(objOf(n));
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        select(objOf(n)); status = `Selected ${describe(n)}. Press Enter to edit its fields.`;
        rerender(true);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !linking && picked.size > 1 && isPicked(objOf(n))) {
        e.preventDefault();
        askDeleteMany();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && n.kind !== 'program' && !linking) {
        e.preventDefault();
        select(n.row);
        askDelete(n.row);
      } else if ((e.key === 'l' || e.key === 'L') && n.kind !== 'program' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        startLinking(n);
      } else if (e.key === 'Escape' && linking) {
        e.preventDefault();
        const row = linking.row;
        linking = null; select(row); status = 'No link drawn.';
        rerender(true);
      } else if (e.key === 'Escape' && (selected || picked.size)) {
        e.preventDefault();
        select(null); status = '';
        rerender(true, n.key);
      }
    });
  }

  // ---- Links (chunk 4): the child's Parent Unit, checked by unitLinks.canLink before anything is written --------
  const nodeAt = (x, y) => {
    const g = document.elementFromPoint(x, y)?.closest?.('.ab-block');
    return g && host?.contains(g) ? g : null;
  };
  // What the link would do, for the target the pointer is over: canLink's verdict, with the Program as "no parent".
  // For an item, canAttachItem (a line adds a unit to its Parent System); for a unit, canLink (its one Parent Unit).
  const verdict = (m, child, target) => (child.kind === 'item'
    ? (target.kind === 'item' ? {ok: false, reason: 'Only a System or LRU can contain an item.', value: []} : links().canAttachItem(config()?.systems || [], child.row, target.kind === 'program' ? null : target.row, m.type))
    : target.kind === 'item' ? {ok: false, reason: 'An item cannot contain a unit; only a System can.'} : links().canLink(config()?.systems || [], child.row, target.kind === 'program' ? null : target.row, m.type));
  function startLinking(n) {
    linking = {row: n.row};
    select(n.row);
    status = n.kind === 'item'
      ? `Adding a unit to the Parent System of ${describe(n)}: click a System or LRU block (or the Program block to clear it), or focus one and press Enter. Escape cancels.`
      : `Setting the parent of ${describe(n)}: click a System block (or the Program block to clear it), or focus one and press Enter. Escape cancels.`;
    rerender(true);
  }
  // Drag from the dot to the parent. A rubber line follows the pointer; the block under it shows whether the link is
  // allowed (green) or refused (red, with the reason in the status line). A click on the dot without dragging starts
  // choosing the parent by clicking, as L does from the keyboard.
  function dragLink(handle, g, n, m) {
    handle.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      if (linking) { linking = null; }
      const svg = g.ownerSVGElement;
      const from = n.kind === 'item' ? {x: n.x, y: n.y + n.h / 2} : {x: n.x + n.w / 2, y: n.y}, start = {x: e.clientX, y: e.clientY};
      let rubber = null, over = null;
      const statusEl = host.querySelector('.ab-status');
      const mark = (target, ok) => {
        if (over && over !== target) over.classList.remove('ab-target-ok', 'ab-target-no');
        over = target;
        if (target) { target.classList.toggle('ab-target-ok', ok); target.classList.toggle('ab-target-no', !ok); }
      };
      const onMove = ev => {
        if (ev.pointerId !== e.pointerId) return;
        if (!rubber && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < DRAG_START) return;
        if (!rubber) rubber = el('path', {class: 'ab-rubber'}, g.parentNode);
        const at = toModel(svg, ev.clientX, ev.clientY);
        rubber.setAttribute('d', `M${from.x},${from.y} L${at.x},${at.y}`);
        const target = nodeAt(ev.clientX, ev.clientY), tn = target && m.byKey.get(target.dataset.key);
        if (!tn || tn === n) { mark(null); if (statusEl) statusEl.textContent = n.kind === 'item' ? `Drop on a System or LRU to add it to the Parent System of ${describe(n)}, or on the Program to clear it.` : `Drop on a System to make it the parent of ${describe(n)}, or on the Program to clear it.`; return; }
        if (target === over) return;
        const v = verdict(m, n, tn);
        mark(target, v.ok);
        if (statusEl) statusEl.textContent = !v.ok ? `Not allowed: ${v.reason}`
          : n.kind === 'item' ? (v.already ? `${describe(n)} is already ${tn.kind === 'program' ? 'without a Parent System' : `in ${describe(tn)}`}.` : tn.kind === 'program' ? `Release to clear the Parent System of ${describe(n)}.` : `Release to add ${describe(tn)} to the Parent System of ${describe(n)}.`)
          : `Release to put ${describe(n)} ${tn.kind === 'program' ? 'directly in the Program' : `inside ${describe(tn)}`}.`;
      };
      const onUp = ev => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
        rubber?.remove(); mark(null);
        if (!rubber) { startLinking(n); return; }
        const target = ev.type === 'pointercancel' ? null : nodeAt(ev.clientX, ev.clientY), tn = target && m.byKey.get(target.dataset.key);
        if (!tn || tn === n) { select(n.row); status = `No link drawn: release the line on a ${n.kind === 'item' ? 'System or LRU' : 'System'} block or on the Program block.`; rerender(true); return; }
        link(n.row, tn, m);
      };
      window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
    });
  }
  // Write the link: the child's Parent Unit, through the grid's own write (writeConfigValue in index.html). A refused
  // link writes nothing and says why.
  function link(childRow, target, m) {
    linking = null;
    const item = m.items.find(u => u.row === childRow);
    if (item) { linkItem(item, target, m); return; }
    const rows = config()?.systems || [], i = rows.indexOf(childRow), child = m.units.find(u => u.row === childRow);
    select(childRow);
    if (i < 0 || !child) { status = 'That unit is no longer on the sheet; no link drawn.'; rerender(true); return; }
    if (typeof window.writeConfigValue !== 'function') { status = 'Links cannot be drawn in this view.'; rerender(true); return; }
    const v = verdict(m, child, target);
    if (!v.ok) { status = `Not linked: ${v.reason}`; rerender(true); return; }
    const before = links().containingSystem(childRow, rows), after = target.kind === 'program' ? null : target.row;
    if (before === after && (after || !str(childRow.parent_unit))) {
      status = `${describe(child)} is already ${after ? `inside ${describe(target)}` : 'directly in the Program'}.${v.warning ? ` ${v.warning}` : ''}`;
      rerender(true); return;
    }
    // Once the user has placed blocks, every block stays where it is and only the line moves. Before that the diagram
    // is still the automatic tree, and the unit moves under its new parent.
    const step = capture(after ? `put ${describe(child)} inside ${describe(target)}` : `put ${describe(child)} directly in the Program`);
    if ([m.program, ...m.units].some(u => u.pinned)) pinAll(m);
    window.writeConfigValue(`systems[${i}].parent_unit`, v.value);
    remember(step);
    const was = before ? ` (was inside ${describe(m.units.find(u => u.row === before))})` : '';
    status = after ? `${describe(child)} is now inside ${describe(target)}${was}.` : `${describe(child)} now sits directly in the Program${was}.${v.warning ? ` ${v.warning}` : ''}`;
    if (typeof searchConfig === 'function') searchConfig();
    window.configCheck?.schedule?.(300);
    rerender(true);
  }

  // An item's line (chunk 8c): the unit is added to its Parent System list, the others kept; the Program clears the list.
  // Written through writeConfigValue as a list, as the grid's Parent System pick list writes it.
  function linkItem(child, target, m) {
    const rows = config()?.[child.section] || [], i = rows.indexOf(child.row);
    select(child.row);
    if (i < 0) { status = 'That item is no longer on its sheet; no link drawn.'; rerender(true); return; }
    if (typeof window.writeConfigValue !== 'function') { status = 'Links cannot be drawn in this view.'; rerender(true); return; }
    const v = verdict(m, child, target);
    if (!v.ok) { status = `Not linked: ${v.reason}`; rerender(true); return; }
    if (v.already) { status = target.kind === 'program' ? `${describe(child)} has no Parent System already.` : `${describe(child)} is already in ${describe(target)}.`; rerender(true); return; }
    const was = [child.parent, ...child.also].filter(p => p.kind === 'unit');
    const step = capture(target.kind === 'program' ? `clear the Parent System of ${describe(child)}` : `add ${describe(target)} to the Parent System of ${describe(child)}`);
    if ([m.program, ...m.units, ...m.items].some(u => u.pinned)) pinAll(m);
    window.writeConfigValue(`${child.section}[${i}].parent_system`, v.value);
    remember(step);
    status = target.kind === 'program'
      ? `${describe(child)} now has no Parent System${was.length ? ` (was in ${was.map(describe).join(' and ')})` : ''}.`
      : `${describe(child)} is now in ${describe(target)}${was.length ? `, and still in ${was.map(describe).join(' and ')}` : ''}. To take a unit off, open its fields.`;
    if (typeof searchConfig === 'function') searchConfig();
    window.configCheck?.schedule?.(300);
    rerender(true);
  }

  // ---- Property dialog (chunk 5): the item's fields, the same controls as its Config Data tab ---------------------
  // Built from index.html's own field renderers and placed inside #configTabContent, so every edit goes through the
  // tab's delegated listeners exactly as on the grid: nothing here writes a value. Edits apply as they are typed, as on
  // the grid; Save Configuration Workbook writes them to the workbook. Closing redraws the diagram.
  const fieldRenderers = () => ['configArrayKeys', 'configCardField', 'configObjectRows'].every(f => typeof window[f] === 'function');
  const shownName = row => (str(row?.name) && str(row?.id) && str(row.name) !== str(row.id) ? `${str(row.name)} (${str(row.id)})` : str(row?.name) || str(row?.id));
  function openFields(obj) {
    const cfg = config();
    if (!obj && picked.size > 1) { openShared(pickedObjs(cfg)); return; }
    if (!cfg || !host || !obj) return;
    const section = sectionOf(obj, cfg), isProgram = section === 'program', isItem = SECTIONS.includes(section);
    const rows = isItem ? cfg[section] : cfg.systems || [], i = isProgram ? -1 : rows.indexOf(obj);
    if (!isProgram && i < 0) { status = `That ${isItem ? 'item' : 'unit'} is no longer on its sheet.`; rerender(true); return; }
    if (!fieldRenderers()) { status = 'The fields cannot be opened in this view; use the Config Data tabs.'; rerender(true); return; }
    closeFields();
    linking = null; select(obj); lastClick = null;
    // The whole edit session in the dialog is one step to undo.
    const before = capture(`edit the fields of ${isProgram ? 'the Program block' : shownName(obj) || (isItem ? 'the item' : 'the unit')}`);
    const type = str(cfg.program?.type).toUpperCase();
    if (isProgram && typeof syncApprovalBasis === 'function') syncApprovalBasis();
    const unitType = isProgram || isItem ? '' : links().unitTypeOf(obj);
    const kind = isProgram ? (PROGRAM_TYPES[type] ? `${PROGRAM_TYPES[type]} program` : 'Program') : isItem ? ITEM_KIND[section]
      : unitType === 'SYSTEM' ? 'System' : unitType === 'LRU' || type === 'LRU' ? 'LRU' : 'Unit, Type not set';
    const tab = isProgram ? 'Program' : isItem ? ITEM_TAB[section] : typeof systemsTabName === 'function' ? systemsTabName() : 'System/LRU';
    const body = isProgram
      ? `<table class="config-table ab-dialog-table"><thead><tr><th>Field</th><th>Value</th></tr></thead><tbody>${window.configObjectRows(cfg.program, 'program')}</tbody></table>`
      : `<div class="config-card-fields">${window.configArrayKeys(rows, section).map(k => window.configCardField(section, k, obj, i)).join('')}</div>`;
    const dlg = document.createElement('dialog');
    dlg.className = 'ab-dialog';
    dlg.setAttribute('aria-labelledby', 'abDialogTitle');
    dlg.dataset.item = isProgram ? 'program' : `${section}[${i}]`;
    // The card's own heading markup, so index.html's refreshConfigCardTitle keeps the title in step with Name and ID.
    dlg.innerHTML = '<article class="config-card ab-dialog-card"><header class="config-card-head"><h4 id="abDialogTitle"><span class="ab-dialog-kind"></span>'
      + '<span class="config-card-title"></span></h4><button type="button" class="secondary ab-dialog-close">Close</button></header>'
      + '<p class="hint ab-dialog-note"></p><p class="ab-dialog-status" id="configRowStatus" role="status" aria-live="polite"></p>'
      + `<div class="ab-dialog-body">${body}</div></article>`;
    const head = dlg.querySelector('h4');
    head.dataset.fallback = isProgram ? 'Program' : `Item ${i + 1}`;
    const pill = dlg.querySelector('.ab-dialog-kind');
    pill.textContent = kind;
    pill.style.background = isProgram ? COLORS.program : isItem ? COLORS[section] : COLORS[unitType] || (kind === 'LRU' ? COLORS.LRU : COLORS['']);
    const title = dlg.querySelector('.config-card-title'), name = str(obj.name), id = isProgram ? '' : str(obj.id);
    title.textContent = name || id || head.dataset.fallback;
    if (name && id) { const tag = document.createElement('span'); tag.className = 'config-card-id'; tag.textContent = id; title.appendChild(tag); }
    dlg.querySelector('.ab-dialog-note').textContent = `The same fields as the ${tab} tab. Changes apply as you type; Save Configuration Workbook writes them to the workbook.`;
    host.appendChild(dlg);
    fieldsDialog = dlg;
    // The grid's finishing touches, on the dialog's fields (the only fields under #configTabContent while the diagram
    // is shown): TBD controls, date pickers, required marks and empty required fields outlined.
    if (typeof enhanceTBDFields === 'function') enhanceTBDFields();
    if (typeof enhanceDateInputs === 'function') enhanceDateInputs(dlg);
    if (typeof refreshConfigRequired === 'function') refreshConfigRequired();
    if (typeof refreshMissingFields === 'function') refreshMissingFields();
    if (section === 'systems') guardParentUnit(dlg, obj, i, type);
    let changed = false, escapeHadMenu = false;
    dlg.addEventListener('input', () => { changed = true; });
    dlg.addEventListener('change', e => {
      changed = true;
      if (section === 'systems' && e.target?.dataset?.path === `systems[${rows.indexOf(obj)}].parent_unit`) parentUnitChanged(dlg, obj, e.target, type);
    });
    dlg.querySelector('.ab-dialog-close').addEventListener('click', () => dlg.close());
    // Escape first closes an open help note or pick list inside the dialog, as on the tab; the next one closes the dialog.
    dlg.addEventListener('keydown', e => { if (e.key === 'Escape') escapeHadMenu = !!dlg.querySelector('.popover.open, .multi-pick-menu:not([hidden])'); }, true);
    dlg.addEventListener('cancel', e => { if (escapeHadMenu) e.preventDefault(); escapeHadMenu = false; });
    dlg.addEventListener('close', () => {
      const dropped = fieldsDialog !== dlg;
      if (!dropped) fieldsDialog = null;
      dlg.remove();
      if (typeof closePopovers === 'function') closePopovers();
      if (typeof closeMultiPicks === 'function') closeMultiPicks();
      if (dropped) return;
      remember(before);
      const label = isProgram ? 'the Program block' : shownName(obj) || (isItem ? 'the item' : 'the unit');
      status = changed ? `Updated the fields of ${label}.` : `Closed the fields of ${label}.`;
      if (changed) { if (typeof searchConfig === 'function') searchConfig(); window.configCheck?.schedule?.(300); }
      if (host?.querySelector('.ab-root')) rerender(true);
    });
    dlg.showModal();
    const first = [...dlg.querySelectorAll('.ab-dialog-body input, .ab-dialog-body select, .ab-dialog-body textarea, .ab-dialog-body button')]
      .find(e => !e.disabled && !e.readOnly && e.type !== 'hidden' && e.tabIndex !== -1 && e.getAttribute('aria-hidden') !== 'true' && !e.classList.contains('info-btn') && e.offsetParent !== null);
    (first || dlg.querySelector('.ab-dialog-close')).focus();
  }
  // ---- Fields of several blocks at once (owner, 8 December 2026) ------------------------------------------------------
  // "When selected, I should be able to open the field window and modify any field that are common to both items. The
  // other non common fields should be disabled." One dialog lists every field of the selected blocks, in the order of
  // their tabs. A field every selected block has can be changed, and the change is written to each of them through the
  // grid's own write (writeConfigValue), its TBD decision included. Where the blocks hold different values the field
  // shows empty, marked "(multiple values)", and nothing is written until it is changed. A field only some of them have
  // is shown disabled, as are ID and Name, which are each block's own. The Program block shares no field with a unit or
  // an item, so its fields are left to its own dialog. The whole session is one step to undo.
  const MULTI = '⁣(multiple values)';
  const OWN_KEYS = new Set(['id', 'name']);
  const sameValue = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');
  function openShared(objs) {
    const cfg = config();
    if (!cfg || !host) return;
    objs = objs.filter(o => sectionOf(o, cfg));
    if (objs.length < 2) { openFields(objs[0] || null); return; }
    if (!fieldRenderers()) { status = 'The fields cannot be opened in this view; use the Config Data tabs.'; rerender(true); return; }
    closeFields();
    linking = null; lastClick = null;
    const before = capture(`edit the fields of ${objs.length} blocks`);
    const type = str(cfg.program?.type).toUpperCase();
    const blocks = objs.map(o => { const section = sectionOf(o, cfg); return {o, section, i: section === 'program' ? -1 : cfg[section].indexOf(o)}; });
    const lists = blocks.filter(b => b.section !== 'program'), withProgram = lists.length < blocks.length;
    const keysOf = new Map([...new Set(lists.map(b => b.section))].map(sec => [sec, window.configArrayKeys(cfg[sec], sec)]));
    const union = [...new Set(lists.flatMap(b => keysOf.get(b.section)))];
    const shared = k => !withProgram && lists.every(b => keysOf.get(b.section).includes(k)) && !OWN_KEYS.has(k);
    const holder = k => lists.find(b => keysOf.get(b.section).includes(k));
    const kinds = new Map();
    for (const b of blocks) {
      const t = b.section === 'program' ? 'Program' : SECTIONS.includes(b.section) ? ITEM_KIND[b.section]
        : links().unitTypeOf(b.o) === 'SYSTEM' ? 'System' : links().unitTypeOf(b.o) === 'LRU' || type === 'LRU' ? 'LRU' : 'Unit, Type not set';
      kinds.set(t, (kinds.get(t) || 0) + 1);
    }
    const dlg = document.createElement('dialog');
    dlg.className = 'ab-dialog ab-dialog-shared';
    dlg.setAttribute('aria-labelledby', 'abDialogTitle');
    dlg.innerHTML = '<article class="config-card ab-dialog-card"><header class="config-card-head"><h4 id="abDialogTitle"><span class="ab-dialog-kind"></span>'
      + '<span class="config-card-title"></span></h4><button type="button" class="secondary ab-dialog-close">Close</button></header>'
      + '<p class="hint ab-dialog-note"></p><p class="ab-dialog-status" id="configRowStatus" role="status" aria-live="polite"></p>'
      + `<div class="ab-dialog-body"><div class="config-card-fields">${union.map(k => { const b = holder(k); return window.configCardField(b.section, k, b.o, b.i); }).join('')}</div></div></article>`;
    const pill = dlg.querySelector('.ab-dialog-kind');
    pill.textContent = `${objs.length} blocks`;
    pill.style.background = COLORS.program;
    const plural = {'Program': 'Program', 'System': 'Systems', 'LRU': 'LRUs', 'Unit, Type not set': 'Units, Type not set', 'Software item': 'Software items', 'Hardware item': 'Hardware items'};
    dlg.querySelector('.config-card-title').textContent = [...kinds].map(([t, n]) => `${n} ${n === 1 ? t : plural[t] || t}`).join('; ');
    dlg.querySelector('.ab-dialog-note').textContent = withProgram
      ? 'The Program block shares no field with a unit or an item, so every field is disabled here. Select it alone to edit its fields, or leave it out of the selection.'
      : `A change applies to all ${objs.length} selected blocks. Fields they do not all have, and each block's own ID and Name, are disabled. "(multiple values)" means the blocks differ; nothing is written until you change it.`;
    // Each field: its key, the block whose control it shows, and whether it is shared.
    for (const box of dlg.querySelectorAll('.config-field')) {
      const control = box.querySelector('[data-path]');
      if (!control) continue;
      const k = control.dataset.path.split('.').at(-1), b = holder(k), ok = shared(k);
      box.dataset.key = k;
      if (!ok) {
        box.classList.add('ab-field-off');
        for (const c of box.querySelectorAll('input, select, textarea, button:not(.info-btn)')) c.disabled = true;
        const why = document.createElement('span');
        why.className = 'ab-field-why';
        why.textContent = OWN_KEYS.has(k) ? 'Each block has its own' : 'Not shared by all selected blocks';
        box.querySelector('.config-field-label')?.appendChild(why);
        continue;
      }
      const differ = lists.some(x => !sameValue(x.o[k], b.o[k]));
      if (!differ) continue;
      box.classList.add('ab-field-mixed');
      if (control.tagName === 'SELECT' && !control.multiple) {
        const o = document.createElement('option');
        o.value = MULTI; o.textContent = '(multiple values)';
        control.insertBefore(o, control.firstChild);
        control.value = MULTI;
      } else if (control.tagName === 'SELECT') {
        const summary = box.querySelector('.multi-pick-summary');
        if (summary) summary.textContent = '(multiple values)';
      } else { control.value = ''; control.placeholder = '(multiple values)'; }
    }
    host.appendChild(dlg);
    fieldsDialog = dlg;
    if (typeof enhanceTBDFields === 'function') enhanceTBDFields();
    if (typeof enhanceDateInputs === 'function') enhanceDateInputs(dlg);
    // A field shown empty because the blocks differ is not missing: every block holds a value.
    const unmarkMixed = () => { for (const c of dlg.querySelectorAll('.ab-field-mixed [data-path]')) { c.classList.remove('field-missing'); c.removeAttribute('aria-invalid'); } };
    if (typeof refreshConfigRequired === 'function') refreshConfigRequired();
    unmarkMixed();
    // A shared Parent Unit list grays every System that any selected unit may not take (canLink).
    const units = lists.filter(b => b.section === 'systems');
    const parentSel = dlg.querySelector('select[data-path$=".parent_unit"]');
    if (parentSel && units.length === lists.length) for (const o of parentSel.options) {
      if (!o.value || o.value === MULTI) continue;
      const target = (cfg.systems || []).find(r => str(r.id) === o.value);
      const refused = target && units.map(b => links().canLink(cfg.systems, b.o, target, type)).find(v => !v.ok);
      o.disabled = !!refused;
      if (refused) { o.textContent = `${o.textContent} (not allowed)`; o.title = refused.reason; }
    }
    let changed = false, escapeHadMenu = false;
    // The mixed marker is not a value: choosing it again writes nothing (and the tab's own listener never sees it).
    const guard = e => { if (e.target?.value === MULTI) e.stopPropagation(); };
    dlg.addEventListener('input', guard);
    dlg.addEventListener('change', guard);
    // After the tab's listener has written the field of the block it shows, the same value (and TBD decision) goes
    // to every other selected block.
    const spread = e => {
      const path = e.target?.dataset?.path;
      if (!path || e.target.value === MULTI) return;
      const k = path.split('.').at(-1), b = holder(k);
      if (!b || !shared(k)) return;
      setTimeout(() => {
        const value = b.o[k], decided = typeof decisionFor === 'function' && decisionFor(path);
        let skipped = 0;
        for (const x of lists) {
          if (x === b) continue;
          const p = `${x.section}[${cfg[x.section].indexOf(x.o)}].${k}`;
          if (k === 'parent_unit' && x.section === 'systems' && str(value)) {
            const target = (cfg.systems || []).find(r => str(r.id) === str(value));
            if (target && !links().canLink(cfg.systems, x.o, target, type).ok) { skipped++; continue; }
          }
          if (typeof openDecisionList === 'function' && typeof commitOpenDecisions === 'function') {
            const has = openDecisionList().some(d => d.path === p);
            if (decided && !has) commitOpenDecisions([...openDecisionList(), decisionEntry({dataset: {path: p}}, x.o[k])]);
            else if (!decided && has) commitOpenDecisions(openDecisionList().filter(d => d.path !== p));
          }
          if (!decided) window.writeConfigValue(p, Array.isArray(value) ? [...value] : value);
        }
        changed = true;
        box(e.target)?.classList.remove('ab-field-mixed');
        const out = dlg.querySelector('.ab-dialog-status');
        if (out) out.textContent = skipped ? `Applied to ${lists.length - skipped} of ${lists.length} blocks; ${skipped} cannot take that Parent Unit.` : `Applied to all ${lists.length} blocks.`;
        if (typeof refreshConfigRequired === 'function') refreshConfigRequired();
        unmarkMixed();
      }, 0);
    };
    const box = t => t?.closest?.('.config-field');
    dlg.addEventListener('input', spread);
    dlg.addEventListener('change', spread);
    dlg.querySelector('.ab-dialog-close').addEventListener('click', () => dlg.close());
    dlg.addEventListener('keydown', e => { if (e.key === 'Escape') escapeHadMenu = !!dlg.querySelector('.popover.open, .multi-pick-menu:not([hidden])'); }, true);
    dlg.addEventListener('cancel', e => { if (escapeHadMenu) e.preventDefault(); escapeHadMenu = false; });
    dlg.addEventListener('close', () => {
      const dropped = fieldsDialog !== dlg;
      if (!dropped) fieldsDialog = null;
      dlg.remove();
      if (typeof closePopovers === 'function') closePopovers();
      if (typeof closeMultiPicks === 'function') closeMultiPicks();
      if (dropped) return;
      remember(before);
      status = changed ? `Updated the shared fields of ${objs.length} blocks.` : `Closed the shared fields of ${objs.length} blocks.`;
      if (changed) { if (typeof searchConfig === 'function') searchConfig(); window.configCheck?.schedule?.(300); }
      if (host?.querySelector('.ab-root')) rerender(true);
    });
    dlg.showModal();
    const first = [...dlg.querySelectorAll('.ab-dialog-body input, .ab-dialog-body select, .ab-dialog-body textarea')]
      .find(e => !e.disabled && !e.readOnly && e.type !== 'hidden' && e.tabIndex !== -1 && e.getAttribute('aria-hidden') !== 'true' && e.offsetParent !== null);
    (first || dlg.querySelector('.ab-dialog-close')).focus();
  }

  // Close the dialog without the usual redraw (another workbook, or another dialog opening).
  function closeFields() {
    const d = fieldsDialog;
    fieldsDialog = null;
    if (d?.open) d.close(); else d?.remove();
  }
  // The dialog's Parent Unit list is the grid's (Systems only, never the unit itself). On the diagram it also grays
  // the Systems canLink refuses (a System already inside this unit, which would make a loop; any parent for an LRU in
  // an LRU program), with the reason as the option's tooltip, so the dialog cannot draw what a drawn line may not.
  function guardParentUnit(dlg, row, i, type) {
    const sel = dlg.querySelector(`select[data-path="systems[${i}].parent_unit"]`), rows = config()?.systems || [];
    if (!sel) return;
    for (const o of sel.options) {
      o.dataset.label ??= o.textContent;
      const target = o.value && rows.find(r => str(r.id) === o.value);
      const v = target && !o.selected ? links().canLink(rows, row, target, type) : null;
      o.disabled = !!v && !v.ok;
      o.textContent = o.disabled ? `${o.dataset.label} (not allowed)` : o.dataset.label;
      if (o.disabled) o.title = v.reason; else o.removeAttribute('title');
    }
  }
  // Say what the new Parent Unit means, with canLink's warning (an LRU directly in the program) or its refusal (a value
  // kept from the workbook that the checks reject).
  function parentUnitChanged(dlg, row, sel, type) {
    const rows = config()?.systems || [], value = sel.value, out = dlg.querySelector('.ab-dialog-status');
    guardParentUnit(dlg, row, rows.indexOf(row), type);
    // TBD is a decision still open, not a Parent Unit: nothing to say about it.
    if (!out || (typeof CONFIG_TBD_OPTION !== 'undefined' && value === CONFIG_TBD_OPTION)) return;
    const v = links().canLink(rows, row, value || null, type);
    const parent = value && rows.find(r => str(r.id) === value);
    out.textContent = !v.ok ? `The checks will reject this Parent Unit: ${v.reason}`
      : value ? `Parent Unit: now inside ${shownName(parent) || value}.` : `No Parent Unit: directly in the program.${v.warning ? ` ${v.warning}` : ''}`;
  }

  // ---- Palette: the program type (set on the Program tab), System and LRU (drag onto the canvas to add) -------------
  const canAddUnits = () => !!window.intakeUI?.addRow && window.intakeUI.canAddRows?.('systems') !== false;
  function palette(m) {
    const aside = document.createElement('aside');
    aside.className = 'ab-palette';
    aside.setAttribute('aria-label', 'Palette');
    const entry = (kind, title, note, reason) => {
      const d = document.createElement('div');
      const live = kind !== 'Program' && !reason;
      d.className = `ab-entry ab-entry-${kind.toLowerCase()}${reason ? ' ab-entry-capped' : ''}`;
      d.dataset.kind = kind;
      d.setAttribute('role', kind === 'Program' ? 'note' : 'button');
      if (kind !== 'Program') { d.tabIndex = 0; d.setAttribute('aria-disabled', String(!live)); }
      d.title = reason || (live ? `Drag onto the canvas to add a${kind === 'LRU' ? 'n' : ''} ${title}${kind === 'SOFTWARE' || kind === 'HARDWARE' ? ' (onto a System or LRU to put it inside)' : ''}, or press Enter to add one at a free spot.` : note);
      d.innerHTML = `<span class="ab-swatch" aria-hidden="true"></span><span><strong></strong><small></small></span>`;
      d.querySelector('strong').textContent = title;
      d.querySelector('small').textContent = reason ? (canAddUnits() ? 'Licensed limit reached' : reason) : note;
      if (kind !== 'Program') d.setAttribute('aria-label', `${title}. ${d.title}`);
      if (live) dragFromPalette(d, kind, title, m);
      aside.appendChild(d);
    };
    const h = document.createElement('h3');
    h.textContent = 'Palette';
    aside.appendChild(h);
    entry('Program', PROGRAM_TYPES[m.type] ? `${PROGRAM_TYPES[m.type]} program` : 'Program', 'Program Type, set on the Program tab', '');
    const cap = k => (!canAddUnits() ? 'Units cannot be added in this view.' : typeof window.unitCapBlock === 'function' ? window.unitCapBlock(k) : '');
    // An LRU program lists LRUs only, as the System/LRU tab's Add button does.
    if (m.type !== 'LRU') entry('SYSTEM', 'System', 'Contains LRUs or subsystems', cap('SYSTEM'));
    entry('LRU', 'LRU', 'Line-replaceable unit', cap('LRU'));
    // Items (chunk 8c): not capped; dropped on a System or LRU, the item starts inside it.
    const itemCap = section => (!window.intakeUI?.addRow || window.intakeUI.canAddRows?.(section) === false ? 'Items cannot be added in this view.' : '');
    entry('SOFTWARE', 'Software item', 'Drop on a System or LRU to put it inside', itemCap('software_items'));
    entry('HARDWARE', 'Hardware item', 'Drop on a System or LRU to put it inside', itemCap('hardware_items'));
    const legend = document.createElement('div');
    legend.className = 'ab-legend';
    legend.innerHTML = '<span><svg width="28" height="8" aria-hidden="true"><path class="ab-link" d="M0,4 H28"/></svg>Parent Unit</span>'
      + '<span><svg width="28" height="8" aria-hidden="true"><path class="ab-link ab-link-broken" d="M0,4 H28"/></svg>Parent Unit the checks reject</span>'
      + (m.type === 'LRU' ? '' : '<span><svg width="28" height="14" aria-hidden="true"><circle class="ab-flag-warn" cx="14" cy="7" r="6"/></svg>LRU with no parent (allowed)</span>');
    aside.appendChild(legend);
    return aside;
  }
  // Drag a palette entry: a ghost block follows the pointer; released over the canvas it adds the row there.
  function dragFromPalette(d, kind, title, m) {
    d.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      const from = {x: e.clientX, y: e.clientY};
      let ghost = null;
      const scroll = host?.querySelector('.ab-scroll');
      const over = ev => { const r = scroll?.getBoundingClientRect(); return !!r && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; };
      d.setPointerCapture?.(e.pointerId);
      const onMove = ev => {
        if (ev.pointerId !== e.pointerId) return;
        if (!ghost && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < DRAG_START) return;
        if (!ghost) {
          ghost = document.createElement('div');
          ghost.className = `ab-ghost ab-ghost-${kind.toLowerCase()}`;
          ghost.setAttribute('aria-hidden', 'true');
          ghost.textContent = title;
          document.body.appendChild(ghost);
        }
        // Drawn at the canvas's zoom, so it lands the size it shows.
        // A fixed element under the page's own zoom: its left and top are CSS pixels, so the pointer is divided by it.
        const k = pageScale();
        ghost.style.transform = zoom === 1 ? '' : `scale(${zoom})`;
        const size = kind === 'SOFTWARE' || kind === 'HARDWARE' ? ITEM : UNIT;
        ghost.style.left = `${ev.clientX / k - size.w * zoom / 2}px`;
        ghost.style.top = `${ev.clientY / k - size.h * zoom / 2}px`;
        scroll?.classList.toggle('ab-drop-target', over(ev));
      };
      const onUp = ev => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
        if (d.hasPointerCapture?.(ev.pointerId)) d.releasePointerCapture(ev.pointerId);
        scroll?.classList.remove('ab-drop-target');
        const dragged = !!ghost;
        ghost?.remove();
        if (!dragged) { status = `Drag ${title} onto the canvas to add one, or press Enter on it to add one at a free spot.`; rerender(); return; }
        if (ev.type === 'pointercancel' || !over(ev)) { status = `Released outside the canvas; no ${title} was added.`; rerender(); return; }
        const at = toModel(host.querySelector('.ab-canvas'), ev.clientX, ev.clientY);
        if (kind === 'SOFTWARE' || kind === 'HARDWARE') {
          // Dropped on a System or LRU: the item starts inside it and takes its place in that unit's column.
          const target = nodeAt(ev.clientX, ev.clientY), tn = target && m.byKey.get(target.dataset.key);
          createItem(kind === 'SOFTWARE' ? 'software_items' : 'hardware_items', title, m, tn?.kind === 'unit' ? null : {x: at.x - ITEM.w / 2, y: at.y - ITEM.h / 2}, tn?.kind === 'unit' ? tn.row : null);
          return;
        }
        create(kind, title, m, {x: at.x - UNIT.w / 2, y: at.y - UNIT.h / 2});
      };
      window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
    });
    d.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (kind === 'SOFTWARE' || kind === 'HARDWARE') {
        // From the keyboard: inside the selected System or LRU, if one is selected.
        const unit = selected && (config()?.systems || []).includes(selected) ? selected : null;
        createItem(kind === 'SOFTWARE' ? 'software_items' : 'hardware_items', title, m, null, unit);
      } else create(kind, title, m, null);
    });
  }
  // Add the row through the System/LRU tab's own path. Nothing about the new row is decided here except its Type:
  // the id, the row limit, the licensed cap and the required-field marks are intakeUI.addRow's.
  function create(kind, title, m, at) {
    const unitType = m.type === 'LRU' ? 'LRU' : kind;
    const before = capture(`add ${title === 'LRU' ? 'an' : 'a'} ${title}`);
    pinAll(m);
    const refused = window.intakeUI.addRow('systems', {unit_type: unitType});
    if (refused) { remember(before); status = refused; rerender(); return; }
    const row = config()?.systems?.at(-1);
    if (row && at) { positions.set(row, {x: Math.max(0, Math.round(at.x)), y: Math.max(0, Math.round(at.y))}); recordLayout(); }
    if (row) before.label = `add ${title === 'LRU' ? 'an' : 'a'} ${title}${row.id ? ` (${row.id})` : ''}`;
    remember(before);
    select(row || null);
    status = `New ${title} added${row?.id ? ` as ${row.id}` : ''}. Double-click it (or press Enter) to enter its name, PN and other fields.`;
    focusKey = row ? `systems[${config().systems.length - 1}]` : null;
    if (typeof renderConfigTabs === 'function') renderConfigTabs(); else rerender();
    window.configCheck?.schedule?.(300);
  }

  // Add an item through its tab's own path (chunk 8c): the id, the row limit and the required marks are addRow's. Inside
  // `unitRow` when given (its Parent System starts as that unit), otherwise with no Parent System, at `at` if given.
  function createItem(section, title, m, at, unitRow) {
    const unitId = unitRow ? str(unitRow.id) : '';
    const before = capture(`add a ${title.toLowerCase()}${unitId ? ` in ${shownName(unitRow)}` : ''}`);
    pinAll(m);
    showItems = true;
    const refused = window.intakeUI.addRow(section, unitId ? {parent_system: [unitId]} : {});
    if (refused) { remember(before); status = refused; rerender(); return; }
    const rows = config()?.[section] || [], row = rows.at(-1);
    if (row && at) { positions.set(row, {x: Math.max(0, Math.round(at.x)), y: Math.max(0, Math.round(at.y))}); recordLayout(); }
    if (row) before.label = `add ${title.toLowerCase()} ${row.id || ''}`.trim() + (unitId ? ` in ${shownName(unitRow)}` : '');
    remember(before);
    select(row || null);
    status = `New ${title.toLowerCase()} added${row?.id ? ` as ${row.id}` : ''}${unitId ? ` in ${shownName(unitRow)}` : ', with no Parent System'}. Double-click it (or press Enter) to enter its name, PN and other fields.`;
    focusKey = row ? `${section}[${rows.length - 1}]` : null;
    if (typeof renderConfigTabs === 'function') renderConfigTabs(); else rerender();
    window.configCheck?.schedule?.(300);
  }

  // ---- Delete (chunk 6) ------------------------------------------------------------------------------------------------
  // A unit is removed through the System/LRU tab's own Remove (intakeUI.removeRow, which also renumbers open decisions),
  // after an in-page confirmation. A System with units inside asks first (owner answer 4, 6 December 2026): keep them,
  // with their Parent Unit cleared so they stand directly in the program (an LRU then carries the amber warning), or
  // delete them too, with everything inside them. Software and hardware items that name a removed unit as Parent System
  // keep their rows and lose that parent; items are not blocks on the diagram yet (chunk 8), so they are never deleted
  // here.
  let confirmDialog = null;
  const canRemoveUnits = () => typeof window.intakeUI?.removeRow === 'function';
  // What deleting `row` touches: the units inside it (all levels), the ones directly inside, and the items naming them.
  function deletePlan(cfg, row, withInside) {
    const units = cfg?.systems || [], L = links();
    const inside = [], direct = [];
    const parentOf = r => (str(r?.parent_unit) ? L.containingSystem(r, units) : null);
    for (const r of units) if (r !== row && parentOf(r) === row) direct.push(r);
    const todo = [...direct];
    while (todo.length) { const r = todo.shift(); if (inside.includes(r) || r === row) continue; inside.push(r); for (const c of units) if (c !== row && !inside.includes(c) && parentOf(c) === r) todo.push(c); }
    const removed = [row, ...(withInside ? inside : [])];
    const names = new Set(removed.flatMap(r => [str(r.id), str(r.name)]).filter(Boolean));
    const items = [];
    for (const section of ['software_items', 'hardware_items']) (cfg?.[section] || []).forEach((it, i) => {
      const v = it?.parent_system, list = Array.isArray(v) ? v.map(str) : str(v).split(/[,;]/).map(str);
      if (list.filter(Boolean).some(p => names.has(p))) items.push({section, index: i, item: it, keep: list.filter(p => p && !names.has(p)), array: Array.isArray(v)});
    });
    return {inside, direct, removed, items};
  }
  function closeConfirm() {
    const d = confirmDialog;
    confirmDialog = null;
    if (d?.open) d.close(); else d?.remove();
  }
  function askDelete(row) {
    const cfg = config(), section = sectionOf(row, cfg);
    if (!cfg || !host || !row || section === 'program' || !section) return;
    if (!canRemoveUnits()) { status = 'Units and items cannot be removed in this view.'; rerender(true); return; }
    closeConfirm(); closeFields();
    if (SECTIONS.includes(section)) { askDeleteItem(row, section); return; }
    const keepPlan = deletePlan(cfg, row, false), allPlan = deletePlan(cfg, row, true);
    const name = shownName(row) || 'this unit', n = keepPlan.inside.length;
    const dlg = document.createElement('dialog');
    dlg.className = 'ab-dialog ab-confirm';
    dlg.setAttribute('aria-labelledby', 'abConfirmTitle');
    dlg.innerHTML = '<article class="ab-confirm-card"><h4 id="abConfirmTitle"></h4><p class="ab-confirm-text"></p><ul class="ab-confirm-list"></ul><p class="hint ab-confirm-items"></p><div class="ab-confirm-actions"></div></article>';
    dlg.querySelector('h4').textContent = `Delete ${name}?`;
    dlg.querySelector('.ab-confirm-text').textContent = n
      ? `${name} contains ${n} unit${n === 1 ? '' : 's'}. Keep ${n === 1 ? 'it' : 'them'}, parentless (Parent Unit cleared; ${n === 1 ? 'it stays' : 'they stay'} in the program), or delete ${n === 1 ? 'it' : 'them'} too?`
      : `Its row is removed from the System/LRU sheet of this configuration draft. Stored documents are retained.`;
    const ul = dlg.querySelector('.ab-confirm-list');
    for (const r of keepPlan.inside) { const li = document.createElement('li'); li.textContent = `${links().unitTypeOf(r) === 'SYSTEM' ? 'System' : 'LRU'} ${shownName(r)}`; ul.appendChild(li); }
    if (!n) ul.remove();
    const itemsNote = plan => (plan.items.length ? `${plan.items.length} software or hardware item${plan.items.length === 1 ? '' : 's'} (${plan.items.map(x => str(x.item.name) || str(x.item.id)).join(', ')}) ${plan.items.length === 1 ? 'names' : 'name'} ${n && plan === allPlan ? 'these units' : 'it'} as Parent System; ${plan.items.length === 1 ? 'it keeps its row' : 'they keep their rows'} and lose${plan.items.length === 1 ? 's' : ''} that parent (parentless if there is no other).` : '');
    const note = dlg.querySelector('.ab-confirm-items');
    note.textContent = itemsNote(keepPlan);
    if (!note.textContent) note.remove();
    const actions = dlg.querySelector('.ab-confirm-actions');
    const button = (text, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.addEventListener('click', fn); actions.appendChild(b); return b; };
    let first;
    if (n) {
      first = button(`Delete ${name}, keep the ${n === 1 ? 'unit' : `${n} units`} inside`, 'danger ab-confirm-keep', () => { dlg.close(); removeUnits(row, false); });
      const b = button(`Delete ${name} and the ${n === 1 ? 'unit' : `${n} units`} inside`, 'danger ab-confirm-all', () => { dlg.close(); removeUnits(row, true); });
      b.addEventListener('focus', () => { note.textContent = itemsNote(allPlan); });
      first.addEventListener('focus', () => { note.textContent = itemsNote(keepPlan); });
    } else first = button(`Delete ${name}`, 'danger ab-confirm-delete', () => { dlg.close(); removeUnits(row, false); });
    button('Cancel', 'secondary ab-confirm-cancel', () => dlg.close());
    dlg.addEventListener('close', () => {
      const dropped = confirmDialog !== dlg;
      if (!dropped) confirmDialog = null;
      dlg.remove();
      if (!dropped && host?.querySelector('.ab-root') && config()?.systems?.includes(row)) { status = status || `Kept ${name}.`; rerender(true); }
    });
    host.appendChild(dlg);
    confirmDialog = dlg;
    dlg.showModal();
    dlg.querySelector('.ab-confirm-cancel').focus();
    void first;
  }
  // An item (chunk 8c): removed through its tab's own Remove, after the same in-page confirmation. Nothing else is
  // touched, as on the grid: a supplier's Items Delivered that names it is left for the checks to point out.
  function askDeleteItem(row, section) {
    const name = shownName(row) || 'this item';
    const dlg = document.createElement('dialog');
    dlg.className = 'ab-dialog ab-confirm';
    dlg.setAttribute('aria-labelledby', 'abConfirmTitle');
    dlg.innerHTML = '<article class="ab-confirm-card"><h4 id="abConfirmTitle"></h4><p class="ab-confirm-text"></p><div class="ab-confirm-actions"></div></article>';
    dlg.querySelector('h4').textContent = `Delete ${name}?`;
    dlg.querySelector('.ab-confirm-text').textContent = `Its row is removed from the ${ITEM_TAB[section]} sheet of this configuration draft. Stored documents are retained. Review any references to its ID, such as a supplier's Items Delivered.`;
    const actions = dlg.querySelector('.ab-confirm-actions');
    const button = (text, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.addEventListener('click', fn); actions.appendChild(b); return b; };
    button(`Delete ${name}`, 'danger ab-confirm-delete', () => { dlg.close(); removeItem(row, section); });
    button('Cancel', 'secondary ab-confirm-cancel', () => dlg.close());
    dlg.addEventListener('close', () => {
      const dropped = confirmDialog !== dlg;
      if (!dropped) confirmDialog = null;
      dlg.remove();
      if (!dropped && host?.querySelector('.ab-root') && sectionOf(row) === section) { status = status || `Kept ${name}.`; rerender(true); }
    });
    host.appendChild(dlg);
    confirmDialog = dlg;
    dlg.showModal();
    dlg.querySelector('.ab-confirm-cancel').focus();
  }
  function removeItem(row, section) {
    const rows = config()?.[section] || [], i = rows.indexOf(row);
    if (i < 0) return;
    const name = shownName(row) || 'the item', before = capture(`delete ${name}`);
    window.intakeUI.removeRow(section, i, {confirmed: true});
    prune(o => o !== row);
    recordLayout();
    remember(before);
    status = `Deleted ${name}. Save the configuration workbook to keep the change.`;
    if (typeof renderConfigTabs === 'function') renderConfigTabs(); else rerender();
    window.configCheck?.schedule?.(300);
  }
  function removeUnits(row, withInside) {
    const cfg = config(), rows = cfg?.systems || [];
    if (!rows.includes(row)) return;
    const plan = deletePlan(cfg, row, withInside), name = shownName(row) || 'the unit';
    const before = capture(`delete ${name}${withInside && plan.removed.length > 1 ? ' and the units inside' : ''}`);
    // Kept units first: their Parent Unit cleared through the grid's own write, while their row numbers still hold.
    if (!withInside) for (const r of plan.direct) window.writeConfigValue(`systems[${rows.indexOf(r)}].parent_unit`, '');
    for (const x of plan.items) window.writeConfigValue(`${x.section}[${x.index}].parent_system`, x.array ? x.keep : x.keep.join(', '));
    // Then the rows, highest row number first, without the Remove button's own browser confirmation.
    const indexes = plan.removed.map(r => rows.indexOf(r)).filter(i => i >= 0).sort((a, b) => b - a);
    for (const i of indexes) window.intakeUI.removeRow('systems', i, {confirmed: true});
    prune(o => !plan.removed.includes(o));
    recordLayout();
    remember(before);
    const others = plan.removed.length - 1, kept = withInside ? 0 : plan.direct.length;
    status = `Deleted ${name}${others ? ` and the ${others === 1 ? 'unit' : `${others} units`} inside` : ''}.`
      + (kept ? ` ${kept === 1 ? 'The unit that was inside now stands' : `The ${kept} units that were inside now stand`} directly in the program.` : '')
      + (plan.items.length ? ` ${plan.items.length} item${plan.items.length === 1 ? '' : 's'} lost ${plan.items.length === 1 ? 'its' : 'their'} Parent System.` : '')
      + ' Save the configuration workbook to keep the change.';
    if (typeof renderConfigTabs === 'function') renderConfigTabs(); else rerender();
    window.configCheck?.schedule?.(300);
  }

  // Several blocks selected (owner, 8 December 2026): one confirmation, one step to undo. Units inside a deleted System
  // that are not selected themselves stay, parentless (Parent Unit cleared); items that are not selected keep their rows
  // and lose the deleted units from their Parent System. The Program block is never deleted.
  function askDeleteMany() {
    const cfg = config();
    if (!cfg || !host) return;
    if (!canRemoveUnits()) { status = 'Units and items cannot be removed in this view.'; rerender(true); return; }
    const objs = pickedObjs(cfg).filter(o => o !== cfg.program);
    if (objs.length < 2) { if (objs[0]) askDelete(objs[0]); return; }
    closeConfirm(); closeFields();
    const dlg = document.createElement('dialog');
    dlg.className = 'ab-dialog ab-confirm';
    dlg.setAttribute('aria-labelledby', 'abConfirmTitle');
    dlg.innerHTML = '<article class="ab-confirm-card"><h4 id="abConfirmTitle"></h4><p class="ab-confirm-text"></p><ul class="ab-confirm-list"></ul><div class="ab-confirm-actions"></div></article>';
    dlg.querySelector('h4').textContent = `Delete ${objs.length} blocks?`;
    dlg.querySelector('.ab-confirm-text').textContent = `Their rows are removed from this configuration draft; stored documents are retained. Units inside a deleted System that are not selected stay in the program with their Parent Unit cleared.${picked.has(cfg.program) ? ' The Program block is not deleted.' : ''}`;
    const ul = dlg.querySelector('.ab-confirm-list');
    for (const o of objs) {
      const section = sectionOf(o, cfg), li = document.createElement('li');
      li.textContent = `${SECTIONS.includes(section) ? ITEM_KIND[section] : links().unitTypeOf(o) === 'SYSTEM' ? 'System' : 'LRU'} ${shownName(o)}`;
      ul.appendChild(li);
    }
    const actions = dlg.querySelector('.ab-confirm-actions');
    const button = (text, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.addEventListener('click', fn); actions.appendChild(b); return b; };
    button(`Delete ${objs.length} blocks`, 'danger ab-confirm-delete', () => { dlg.close(); removeMany(objs); });
    button('Cancel', 'secondary ab-confirm-cancel', () => dlg.close());
    dlg.addEventListener('close', () => {
      const dropped = confirmDialog !== dlg;
      if (!dropped) confirmDialog = null;
      dlg.remove();
      if (!dropped && host?.querySelector('.ab-root') && objs.some(o => sectionOf(o))) { status = status || 'Nothing deleted.'; rerender(true); }
    });
    host.appendChild(dlg);
    confirmDialog = dlg;
    dlg.showModal();
    dlg.querySelector('.ab-confirm-cancel').focus();
  }
  function removeMany(objs) {
    const cfg = config(), L = links(), rows = cfg?.systems || [];
    if (!cfg) return;
    objs = objs.filter(o => sectionOf(o, cfg) && o !== cfg.program);
    const units = objs.filter(o => sectionOf(o, cfg) === 'systems'), items = objs.filter(o => SECTIONS.includes(sectionOf(o, cfg)));
    const before = capture(`delete ${objs.length} blocks`);
    const names = new Set(units.flatMap(r => [str(r.id), str(r.name)]).filter(Boolean));
    for (const r of rows) if (!units.includes(r) && str(r.parent_unit) && units.includes(L.containingSystem(r, rows))) window.writeConfigValue(`systems[${rows.indexOf(r)}].parent_unit`, '');
    let lost = 0;
    for (const section of SECTIONS) (cfg[section] || []).forEach((it, i) => {
      if (items.includes(it)) return;
      const v = it?.parent_system, list = Array.isArray(v) ? v.map(str) : str(v).split(/[,;]/).map(str);
      if (!list.filter(Boolean).some(p => names.has(p))) return;
      const keep = list.filter(p => p && !names.has(p));
      window.writeConfigValue(`${section}[${i}].parent_system`, Array.isArray(v) ? keep : keep.join(', '));
      lost++;
    });
    for (const section of SECTIONS) for (const i of items.filter(o => sectionOf(o, cfg) === section).map(o => cfg[section].indexOf(o)).sort((a, b) => b - a)) window.intakeUI.removeRow(section, i, {confirmed: true});
    for (const i of units.map(r => rows.indexOf(r)).filter(i => i >= 0).sort((a, b) => b - a)) window.intakeUI.removeRow('systems', i, {confirmed: true});
    select(null);
    recordLayout();
    remember(before);
    status = `Deleted ${objs.length} blocks.${lost ? ` ${lost} item${lost === 1 ? '' : 's'} lost a Parent System.` : ''} Save the configuration workbook to keep the change.`;
    if (typeof renderConfigTabs === 'function') renderConfigTabs(); else rerender();
    window.configCheck?.schedule?.(300);
  }

  // ---- Auto-arrange (chunk 6): drop every saved position and return to the automatic tree layout -----------------------
  function autoArrange() {
    const cfg = config();
    if (!cfg) return;
    const before = capture('auto-arrange');
    positions = new WeakMap();
    routes = new WeakMap(); selLink = null;
    recordLayout();
    remember(before);
    status = 'Arranged automatically as a tree under the Program. Save the configuration workbook to keep this layout.';
    rerender(true);
  }

  // ---- Undo and redo (chunk 8a) -----------------------------------------------------------------------------------------
  // A step is the state just before a diagram change: configData and configDraftMods as JSON text (its print, also used
  // to tell whether anything changed), the program object and the System/LRU row objects (so a restored row is the same
  // object, and its position, selection and dialog still apply), and the block positions. Undo puts a step back in
  // place and keeps the present as a redo step. The history covers the diagram's own changes only: if the configuration
  // differs from what the last diagram change left (edited on a tab, in Program Intake, or discarded), it is cleared
  // instead of undoing someone else's edits. A newly loaded or saved workbook starts a new history.
  const HISTORY = 50, MERGE_MS = 1500;
  let undoStack = [], redoStack = [], afterPrint = null;
  const drafts = () => (typeof configDraftMods !== 'undefined' ? configDraftMods : null);
  const print = () => JSON.stringify([config(), drafts()]);
  function capture(label) {
    const cfg = config(), lists = Object.fromEntries(LISTS.map(k => [k, [...(cfg?.[k] || [])]]));
    const objs = [cfg?.program, ...LISTS.flatMap(k => lists[k])].filter(Boolean);
    const pos = objs.filter(o => positions.has(o)).map(o => [o, {...positions.get(o)}]);
    const route = objs.filter(o => routes.has(o)).map(o => [o, [...routes.get(o)].map(([p, r]) => [p, {segs: r.segs, at: {...r.at}}])]);
    return {label, print: print(), program: cfg?.program || null, lists, pos, route, at: 0, merge: ''};
  }
  // Keep `before` as an undo step if the action changed anything. `merge` joins a run of the same small action (arrow
  // presses on one block) into one step.
  function remember(before, merge = '') {
    if (!config()) return;
    const now = print();
    if (now === before.print) return;
    const last = undoStack.at(-1);
    if (!(merge && last && last.merge === merge && afterPrint === before.print && Date.now() - last.at < MERGE_MS)) {
      before.merge = merge;
      undoStack.push(before);
      if (undoStack.length > HISTORY) undoStack.shift();
    }
    undoStack.at(-1).at = Date.now();
    redoStack = [];
    afterPrint = now;
  }
  const refill = (obj, src) => { for (const k of Object.keys(obj)) if (!(k in src)) delete obj[k]; return Object.assign(obj, src); };
  function restore(step) {
    const cfg = config(), mods = drafts();
    const [data, draft] = JSON.parse(step.print);
    for (const k of Object.keys(cfg)) if (!(k in data)) delete cfg[k];
    for (const [k, v] of Object.entries(data)) {
      if (k === 'program' && step.program && v && typeof v === 'object' && !Array.isArray(v)) cfg.program = refill(step.program, v);
      else if (LISTS.includes(k) && Array.isArray(v)) cfg[k] = v.map((src, i) => (step.lists[k]?.[i] && src && typeof src === 'object' ? refill(step.lists[k][i], src) : src));
      else cfg[k] = v;
    }
    if (mods) { for (const k of Object.keys(mods)) delete mods[k]; Object.assign(mods, draft || {}); }
    positions = new WeakMap(step.pos.map(([o, p]) => [o, {...p}]));
    routes = new WeakMap((step.route || []).map(([o, list]) => [o, new Map(list.map(([p, r]) => [p, {segs: r.segs, at: {...r.at}}]))]));
    selLink = null;
  }
  // The diagram changed underneath the other views: the tabs' counters, the search and the server checks catch up.
  function restored(message) {
    const cfg = config();
    linking = null; lastClick = null;
    prune(o => !!sectionOf(o, cfg));
    status = message;
    if (typeof searchConfig === 'function') searchConfig();
    window.configCheck?.schedule?.(300);
    if (typeof renderConfigTabs === 'function' && host?.isConnected) { if (selected) rerender(true); else renderConfigTabs(); } else rerender(true);
  }
  function stale() {
    if (!undoStack.length && !redoStack.length) return false;
    if (afterPrint === print()) return false;
    undoStack = []; redoStack = []; afterPrint = null;
    status = 'The configuration was changed outside the diagram since its last change, so there is nothing to undo or redo here; undo that change where it was made.';
    rerender(true);
    return true;
  }
  function undo() {
    if (!config() || stale()) return;
    if (!undoStack.length) { status = 'Nothing to undo.'; rerender(true); return; }
    closeFields(); closeConfirm();
    const step = undoStack.pop(), present = capture(step.label);
    restore(step);
    redoStack.push(present);
    afterPrint = print();
    restored(`Undone: ${step.label}. Save the configuration workbook to keep the result.`);
  }
  function redo() {
    if (!config() || stale()) return;
    if (!redoStack.length) { status = 'Nothing to redo.'; rerender(true); return; }
    closeFields(); closeConfirm();
    const step = redoStack.pop(), present = capture(step.label);
    restore(step);
    undoStack.push(present);
    afterPrint = print();
    restored(`Redone: ${step.label}. Save the configuration workbook to keep the result.`);
  }
  const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  const keyName = MAC ? {undo: '⌘Z', redo: '⇧⌘Z'} : {undo: 'Ctrl+Z', redo: 'Ctrl+Y'};
  // Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl+Y while the diagram is on screen, except in a text field (its own typing undo)
  // and while a dialog is open.
  if (typeof document !== 'undefined') document.addEventListener('keydown', e => {
    if (!(MAC ? e.metaKey : e.ctrlKey) || e.altKey) return;
    const k = String(e.key).toLowerCase();
    if (k !== 'z' && !(k === 'y' && !MAC)) return;
    const root = host?.isConnected && host.querySelector('.ab-root');
    if (!root || !root.offsetParent || fieldsDialog || confirmDialog) return;
    if (e.target?.closest?.('input, textarea, select, [contenteditable="true"], dialog')) return;
    e.preventDefault();
    if (k === 'y' || e.shiftKey) redo(); else undo();
  });

  // Ctrl/Cmd+A selects every block, and Space held turns a drag on the empty canvas into panning (owner, 8 December
  // 2026: as in Visio), while the diagram is on screen, outside a text field and with no dialog open.
  const diagramKeys = e => {
    const root = host?.isConnected && host.querySelector('.ab-root');
    return !!root && !!root.offsetParent && !fieldsDialog && !confirmDialog && !e.target?.closest?.('input, textarea, select, [contenteditable="true"], dialog');
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', e => {
      if (e.key === ' ' && !e.repeat && diagramKeys(e)) { spaceDown = true; host.querySelector('.ab-root')?.classList.add('ab-space'); }
      if (!(MAC ? e.metaKey : e.ctrlKey) || e.altKey || e.shiftKey || String(e.key).toLowerCase() !== 'a' || !diagramKeys(e)) return;
      e.preventDefault();
      linking = null;
      picked = new Set([...drawnBlocks.values()].map(d => objOf(d.n)).filter(Boolean));
      if (!picked.has(selected)) selected = [...picked].at(-1) || null;
      status = `All ${picked.size} blocks selected.`;
      rerender(true);
    });
    document.addEventListener('keyup', e => { if (e.key === ' ') { spaceDown = false; host?.querySelector('.ab-root')?.classList.remove('ab-space'); } });
    window.addEventListener('blur', () => { spaceDown = false; });
  }

  // ---- Findings of the configuration checks on the blocks (owner, 7 December 2026) ------------------------------
  // The same findings that badge the Config Data tabs (config-check.js: the server checks and the empty required
  // fields, each located to a row as "systems[3]" or a field as "systems[3].pn"): a block whose row has an error is
  // outlined red with a red "!", one with only warnings amber, and its tooltip lists them. Marked on the drawn blocks in
  // place, so the checks finishing never interrupts a drag. While the checks are still running the marks are kept.
  function rowFindings() {
    const cc = window.configCheck, out = new Map();
    if (!cc?.summary || cc.settling?.()) return null;
    const add = (key, sev, msg) => { const e = out.get(key) || {errors: [], warnings: []}; e[sev === 'Blocker' ? 'errors' : 'warnings'].push(msg); out.set(key, e); };
    for (const i of cc.summary().all || []) {
      const msg = typeof cc.friendly === 'function' ? cc.friendly(i.message) : i.message;
      const key = i.row && LISTS.includes(i.row.section) ? `${i.row.section}[${i.row.index}]`
        : (/^(systems|software_items|hardware_items)\[\d+\]/.exec(i.path || '') || [])[0] || (/^program\./.test(i.path || '') ? 'program' : '');
      if (key) add(key, i.severity, msg);
    }
    return out;
  }
  function markIssues(scope = host) {
    const found = rowFindings();
    if (!found || !scope?.querySelectorAll) return;
    for (const g of scope.querySelectorAll('.ab-block[data-key]')) {
      const f = found.get(g.dataset.key) || {errors: [], warnings: []}, body = g.querySelector('.ab-body');
      g.classList.toggle('ab-has-errors', f.errors.length > 0);
      g.classList.toggle('ab-has-warnings', !f.errors.length && f.warnings.length > 0);
      g.querySelector('.ab-issue')?.remove();
      const title = g.querySelector(':scope > title');
      if (title) { title.dataset.base ??= title.textContent; title.textContent = title.dataset.base; }
      if (!f.errors.length && !f.warnings.length) continue;
      const lines = [...f.errors.map(m => `Error: ${m}`), ...f.warnings.map(m => `Warning: ${m}`)];
      if (title) title.textContent = `${title.dataset.base}\n${lines.join('\n')}`;
      // The badge sits where the block's own "!" goes; a block that already has one keeps it and takes the outline.
      if (!g.querySelector('.ab-flag') && body) {
        const w = Number(body.getAttribute('width')), item = g.classList.contains('ab-item');
        const b = el('g', {class: `ab-issue ${f.errors.length ? 'ab-issue-error' : 'ab-issue-warning'}`}, g);
        el('circle', {cx: w - (item ? 11 : 13), cy: 10, r: item ? 6 : 7}, b);
        el('text', {x: w - (item ? 11 : 13), y: 14, 'text-anchor': 'middle'}, b).textContent = '!';
      }
      const n = f.errors.length || f.warnings.length;
      g.setAttribute('aria-description', `${n} ${f.errors.length ? 'error' : 'warning'}${n === 1 ? '' : 's'} from the configuration checks: ${lines.join(' ')}`);
    }
  }

  // ---- Pan and zoom (chunk 8b) ---------------------------------------------------------------------------------------
  const clampZoom = z => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));
  const focusedKey = () => (host?.contains(document.activeElement) ? document.activeElement?.closest?.('.ab-block')?.dataset.key || null : null);
  // Zoom to `z`, keeping the drawing's point under `anchor` (client coordinates; the middle of the view when none) where
  // it is on screen.
  function setZoom(z, anchor = null) {
    z = clampZoom(z);
    if (z === zoom) return;
    const scroll = host?.querySelector('.ab-scroll');
    if (scroll) {
      const r = scroll.getBoundingClientRect(), k = pageScale();
      const ax = anchor ? (anchor.x - r.left) / k : scroll.clientWidth / 2, ay = anchor ? (anchor.y - r.top) / k : scroll.clientHeight / 2;
      const cx = (scroll.scrollLeft + ax) / zoom, cy = (scroll.scrollTop + ay) / zoom;
      pendingScroll = {left: cx * z - ax, top: cy * z - ay};
    }
    zoom = z;
    const key = focusedKey();
    rerender(!!key, key);
  }
  // The whole drawing in view (never above 100%).
  function zoomToFit() {
    const cfg = config(), scroll = host?.querySelector('.ab-scroll');
    if (!cfg || !scroll) return;
    const size = layout(model(cfg));
    const height = Math.max(scroll.clientHeight, (typeof window.innerHeight === 'number' ? window.innerHeight : 800) * 0.74) - 12;
    pendingScroll = {left: 0, top: 0};
    zoom = clampZoom(Math.min(1, (scroll.clientWidth - 12) / size.width, height / size.height));
    const key = focusedKey();
    rerender(!!key, key);
  }
  function zoomBar() {
    const z = document.createElement('div');
    z.className = 'ab-zoom';
    z.setAttribute('role', 'group');
    z.setAttribute('aria-label', 'Zoom');
    const b = (text, cls, title, fn, off) => { const x = document.createElement('button'); x.type = 'button'; x.className = `secondary ${cls}`; x.textContent = text; x.title = title; x.setAttribute('aria-label', title); x.disabled = !!off; x.addEventListener('click', fn); z.appendChild(x); };
    b('−', 'ab-zoom-out', 'Zoom out (−)', () => setZoom(zoom / ZOOM_STEP), zoom <= ZOOM_MIN);
    b(`${Math.round(zoom * 100)}%`, 'ab-zoom-reset', 'Back to 100% (0)', () => setZoom(1), zoom === 1);
    b('+', 'ab-zoom-in', 'Zoom in (+)', () => setZoom(zoom * ZOOM_STEP), zoom >= ZOOM_MAX);
    b('Fit', 'ab-zoom-fit', 'Show the whole diagram', () => zoomToFit());
    return z;
  }
  // -, + (or =) and 0 while the focus is in the diagram, outside a text field and with no dialog open.
  if (typeof document !== 'undefined') document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !host?.isConnected || fieldsDialog || confirmDialog) return;
    const root = host.querySelector('.ab-root');
    if (!root || !root.contains(e.target) || e.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const by = {'+': ZOOM_STEP, '=': ZOOM_STEP, '-': 1 / ZOOM_STEP, '_': 1 / ZOOM_STEP}[e.key];
    if (by) { e.preventDefault(); setZoom(zoom * by); }
    else if (e.key === '0') { e.preventDefault(); setZoom(1); }
  });

  // ---- The view ----------------------------------------------------------------------------------------------------
  let host = null, focusKey = null, shown = null;
  function render(target) {
    host = target || host;
    if (!host) return;
    const cfg = config();
    // Another workbook: the last one's selection and messages do not apply to it.
    if (cfg !== shown) { shown = cfg; select(null); status = ''; linking = null; lastClick = null; closeFields(); closeConfirm(); seedLayout(cfg); undoStack = []; redoStack = []; afterPrint = null; }
    if (linking && !sectionOf(linking.row, cfg)) linking = null;
    const oldScroll = host.querySelector('.ab-scroll'), keep = oldScroll ? {left: oldScroll.scrollLeft, top: oldScroll.scrollTop} : null;
    // Everything but an open property dialog is redrawn; the dialog stays open over the new drawing.
    if (fieldsDialog && fieldsDialog.parentNode !== host) fieldsDialog = null;
    if (confirmDialog && confirmDialog.parentNode !== host) confirmDialog = null;
    for (const c of [...host.children]) if (c !== fieldsDialog && c !== confirmDialog) c.remove();
    const root = document.createElement('section');
    root.className = 'ab-root';
    root.setAttribute('aria-label', 'Architecture diagram');
    if (!links()) {
      root.innerHTML = '<p class="hint">The diagram could not load its link rules (unit-links.js). Reload the page.</p>';
      host.insertBefore(root, fieldsDialog || confirmDialog);
      return;
    }
    const m = model(cfg);
    const bar = document.createElement('div');
    bar.className = 'ab-bar';
    // No instruction paragraph above the canvas (owner, 7 December 2026): the help and the buttons' tooltips carry it.
    bar.innerHTML = '<span class="ab-actions"><button type="button" class="secondary ab-undo">Undo</button><button type="button" class="secondary ab-redo">Redo</button><button type="button" class="secondary ab-edit-fields">Edit fields…</button><button type="button" class="secondary ab-delete">Delete…</button><button type="button" class="secondary ab-arrange">Auto-arrange</button><label class="ab-show-items"><input type="checkbox"> Show items</label><button type="button" class="secondary ab-open-grid"></button></span><p class="ab-status" role="status" aria-live="polite"></p>';
    bar.querySelector('.ab-status').textContent = status;
    const undoBtn = bar.querySelector('.ab-undo'), redoBtn = bar.querySelector('.ab-redo');
    undoBtn.disabled = !undoStack.length; redoBtn.disabled = !redoStack.length;
    undoBtn.title = undoStack.length ? `Undo: ${undoStack.at(-1).label} (${keyName.undo})` : 'Nothing to undo on the diagram.';
    redoBtn.title = redoStack.length ? `Redo: ${redoStack.at(-1).label} (${keyName.redo})` : 'Nothing to redo on the diagram.';
    undoBtn.setAttribute('aria-label', undoBtn.title); redoBtn.setAttribute('aria-label', redoBtn.title);
    undoBtn.addEventListener('click', () => undo());
    redoBtn.addEventListener('click', () => redo());
    const edit = bar.querySelector('.ab-edit-fields'), current = selected && sectionOf(selected, cfg) ? selected : null, many = pickedObjs(cfg).length > 1;
    edit.disabled = !current && !many;
    edit.title = many ? `Open the fields shared by the ${pickedObjs(cfg).length} selected blocks.` : current ? 'Open the fields of the selected block (or double-click a block).' : 'Select a block first (or double-click a block). Shift or Ctrl/Cmd and a click, or a drag on the canvas, selects several.';
    edit.addEventListener('click', () => openFields(many ? null : current));
    const removable = pickedObjs(cfg).filter(o => o !== cfg?.program), del = bar.querySelector('.ab-delete'), unitSelected = current && current !== cfg?.program ? current : null;
    const selItem = unitSelected && SECTIONS.includes(sectionOf(unitSelected, cfg));
    del.disabled = (!unitSelected && !removable.length) || !canRemoveUnits();
    del.title = !removable.length ? 'Select a System, LRU or item block first.' : !canRemoveUnits() ? 'Units and items cannot be removed in this view.' : removable.length > 1 ? `Remove the ${removable.length} selected blocks.` : selItem ? 'Remove the selected item from its sheet.' : 'Remove the selected unit from the System/LRU sheet.';
    del.addEventListener('click', () => (removable.length > 1 ? askDeleteMany() : askDelete(unitSelected || removable[0])));
    const toggle = bar.querySelector('.ab-show-items input');
    toggle.checked = showItems;
    toggle.addEventListener('change', () => {
      showItems = toggle.checked;
      if (!showItems) prune(o => !SECTIONS.includes(sectionOf(o, cfg)));
      status = showItems ? 'Software and hardware items shown.' : 'Software and hardware items hidden; they are still in the configuration.';
      rerender();
      host.querySelector('.ab-show-items input')?.focus();
    });
    const arrange = bar.querySelector('.ab-arrange');
    arrange.title = 'Drop every saved position and lay the blocks out automatically, as a tree under the Program.';
    arrange.addEventListener('click', () => autoArrange());
    const open = bar.querySelector('.ab-open-grid');
    open.textContent = `Open ${typeof systemsTabName === 'function' ? systemsTabName() : 'System/LRU'} tab`;
    open.addEventListener('click', () => {
      if (typeof activeConfigTab === 'undefined' || typeof renderConfigTabs !== 'function') return;
      activeConfigTab = 'systems';
      renderConfigTabs();
    });
    const body = document.createElement('div');
    body.className = 'ab-body-row';
    const scroll = document.createElement('div');
    scroll.className = 'ab-scroll';
    scroll.appendChild(draw(m));
    // Ctrl/Cmd and the wheel, or a trackpad pinch (which the browser sends as a wheel with Ctrl), zoom around the pointer.
    scroll.addEventListener('wheel', e => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setZoom(zoom * Math.min(ZOOM_STEP, Math.max(1 / ZOOM_STEP, Math.pow(1.002, -e.deltaY))), {x: e.clientX, y: e.clientY});
    }, {passive: false});
    const wrap = document.createElement('div');
    wrap.className = 'ab-canvas-wrap';
    wrap.append(scroll, zoomBar());
    body.append(palette(m), wrap);
    root.append(bar, body);
    host.insertBefore(root, fieldsDialog || confirmDialog);
    clampTexts(scroll);
    markIssues(scroll);
    const zoomed = pendingScroll;
    pendingScroll = null;
    if (zoomed) { scroll.scrollLeft = Math.max(0, zoomed.left); scroll.scrollTop = Math.max(0, zoomed.top); }
    else if (keep) { scroll.scrollLeft = keep.left; scroll.scrollTop = keep.top; }
    if (focusKey) {
      const g = [...scroll.querySelectorAll('.ab-block')].find(b => b.dataset.key === focusKey);
      focusKey = null;
      g?.focus({preventScroll: true});
      if (!zoomed) g?.scrollIntoView?.({block: 'nearest', inline: 'nearest'});
    }
  }
  // Redraw the diagram in place, keeping its scroll position; `refocus` returns the keyboard focus to the selected
  // block (or to `key`) after the redraw.
  function rerender(refocus = false, key = null) {
    if (refocus) {
      const cfg = config(), section = sectionOf(selected, cfg);
      focusKey = key || (section === 'program' ? 'program' : section ? `${section}[${cfg[section].indexOf(selected)}]` : null);
    }
    render(host);
  }
  // Redraw if the diagram is on screen (after the configuration changes underneath it).
  function refresh() { if (host?.isConnected && host.querySelector('.ab-root')) render(host); }

  window.architectureBuilder = {render, refresh, edit: openFields, layoutSnapshot, deletePlan, _model: model, _layout: layout, _pin: (obj, x, y) => positions.set(obj, {x, y}),
    _route: (c, parent, route) => setRoute(c, parent, route), _seed: cfg => seedLayout(cfg), _select: objs => { picked = new Set(objs); selected = objs.at(-1) || null; }, _picked: () => [...picked],
    undo, redo, zoom: () => zoom, setZoom, markIssues: () => markIssues(), showItems: on => { if (on !== undefined) showItems = !!on; return showItems; }, _history: {capture, remember, depth: () => [undoStack.length, redoStack.length], clear: () => { undoStack = []; redoStack = []; afterPrint = null; }},
    _forget: () => { zoom = 1; pendingScroll = null; showItems = true; positions = new WeakMap(); routes = new WeakMap(); select(null); status = ''; linking = null; lastClick = null; undoStack = []; redoStack = []; afterPrint = null; }};
})();
