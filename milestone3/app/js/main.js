/* Athar main UI, v2 (map-app redesign). The route engine and live logic are unchanged and run in app/js/worker.js
 * (engine.js, live.js, geo.js are byte-identical to Update 6). This file only changes how things are shown and drawn. */
(function () {
  'use strict';
  const geo = window.Athar.geo;
  const icon = window.Athar.icon;
  const $ = (id) => document.getElementById(id);
  const isDesk = () => window.matchMedia('(min-width: 900px)').matches;

  // ------------------------------------------------------------------ constants
  const C = { amber: '#f59e0b', amberDark: '#b45309', red: '#e5484d', purple: '#7c3aed', grey: '#8e8e93', cyan: '#0891b2', route: '#1a73e8', routeDark: '#0b57d0', track: '#60a5fa', dune: '#a5642a', orig: '#5b5b60' };
  const EAD_CREDIT = 'Critical Habitat data: Environment Agency – Abu Dhabi (EAD), Abu Dhabi Baseline Habitat Mapping project, via Abu Dhabi Spatial Data Infrastructure (layer 147). Based on 2011–2013 imagery.';
  const FIXED = {
    dhafra: { cell: 25, habitatCost: 30, corridor: 1000, maxExtra: 2000, mergeGap: 500, margin: 150, warnDist: 500, offRouteDist: 75, offRouteTime: 10, accuracyLimit: 30, cooldown: 15, arrivalDist: 50 },
    walking: { cell: 2, habitatCost: 30, corridor: 60, maxExtra: 150, mergeGap: 30, margin: 10, warnDist: 15, offRouteDist: 20, offRouteTime: 5, accuracyLimit: 15, cooldown: 5, arrivalDist: 12, planMargin: 25, confirm: 3 },
  };
  const DEMO_BOX = [[23.33, 54.49], [23.43, 54.54]]; // S03-S10 of the Asab to Hameem route (Update 3)
  const SPARSE_M = 50; // [ASSUMPTION] see DECISIONS.md
  const STORE = 'athar.v1';
  // [ASSUMPTION] default test field: 1.2 km x 1.2 km of open ground next to Dubai International Academic City. Drag it to your real site.
  const FIELD_DEFAULT = { c: [55.4262, 25.1178], w: 1200, h: 1200, rot: 0 };
  const URLP = new URLSearchParams(location.search);

  // kinds of drawn things. habitat kinds are test areas (walking mode only); they are never real habitat.
  const KINDS = {
    shrub: { list: 'testAreas', name: 'Shrubs', long: 'Protected shrubs', desc: 'Test area (not real habitat): pretend shrub habitat', shape: 'circle', size: [40, 40], thumb: 'shrub' },
    area: { list: 'testAreas', name: 'Test area', long: 'Test area', desc: 'Test area (not real habitat)', shape: 'poly', size: [30, 30], thumb: 'shrub' },
    nogo: { list: 'nogo', name: 'No-go', long: 'No-go area', desc: 'Fence, farm or site. Detours never enter it.', shape: 'rect', size: [40, 26], sizeD: [400, 260], thumb: 'fence' },
    dune: { list: 'dunes', name: 'Dunes', long: 'Impassable dunes', desc: 'Steep dunes a vehicle cannot cross. Detours never enter them.', shape: 'circle', size: [56, 36], sizeD: [600, 380], thumb: 'dune' },
  };
  const LIST_KIND = (f, list) => (list === 'nogo' ? 'nogo' : list === 'dunes' ? 'dune' : (f.properties && KINDS[f.properties.kind] ? f.properties.kind : 'area'));

  // ------------------------------------------------------------------ state
  const S = {
    mode: 'dhafra',
    layers: { dhafra: { nogo: [], tracks: [], dunes: [] }, walking: { testAreas: [], nogo: [], tracks: [], markers: [], dunes: [] } },
    settings: { dhafra: { speed: 40, fuel: 20, price: '', trackWidth: 15, start: '', fuelAvail: '' }, walking: { speed: 4.5, fuel: 20, price: '', trackWidth: 2, start: '', fuelAvail: '' } },
    fields: [], af: -1,
    basemap: 'satellite',
    teamTracks: [], habitatData: null,
    route: null, analysis: null, decisions: {}, revised: null, athar: null, allAfter: null,
    option: 'athar', view: 'home', live: null,
    tool: null, toolShape: {}, toolSize: {}, sel: null, routeEdit: false, fieldEdit: false, focus: null,
    replaySpeed: { dhafra: 60, walking: 10 }, replayNoise: true, liveChoice: 'revised',
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && saved.settings) Object.keys(S.settings).forEach((m) => Object.assign(S.settings[m], saved.settings[m] || {}));
    if (saved && (saved.mode === 'walking' || saved.mode === 'dhafra')) S.mode = saved.mode;
    if (saved && saved.basemap) S.basemap = saved.basemap;
  } catch (e) { /* ignore broken storage */ }
  Object.keys(S.layers).forEach((m) => { if (!S.layers[m].dunes) S.layers[m].dunes = []; });
  // the active test field (S.fields[S.af]); null when none is chosen
  Object.defineProperty(S, 'field', { get() { return S.fields[S.af] || null; }, set(v) { if (S.fields[S.af]) S.fields[S.af] = Object.assign({}, v, { id: S.fields[S.af].id }); } });
  // every page load starts with a clean map in both modes: no test fields, shapes, tracks or route.
  // Drawings live only until the page is reloaded; Save writes them to a file and Load / Example bring them back.
  // (Nothing is shared between people: each browser has its own map.)
  if (URLP.get('map') === 'plain') S.basemap = 'plain';
  if (URLP.get('mode') === 'walking' || URLP.get('mode') === 'dhafra') S.mode = URLP.get('mode');
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify({ mode: S.mode, settings: S.settings, basemap: URLP.get('map') === 'plain' ? undefined : S.basemap })); } catch (e) { /* storage full or blocked */ } };
  persist(); // drop drawings an older version stored in this browser
  // Saved routes: every checked route is kept in this browser (newest first, up to 12) with its test fields,
  // shapes and detour choices, so a plan can be opened again after a reload. The map itself starts clean.
  const SAVED = 'athar.saved', SAVED_MAX = 12;
  const loadSaved = () => { try { const a = JSON.parse(localStorage.getItem(SAVED) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const storeSaved = (a) => { try { localStorage.setItem(SAVED, JSON.stringify(a.slice(0, SAVED_MAX))); return true; } catch (e) { return false; } };
  const test = () => S.mode === 'walking';
  const habName = () => (test() ? 'test areas' : 'Critical Habitat');
  const habNameOne = () => (test() ? 'a test area' : 'Critical Habitat');
  const thumb = (k) => (window.Athar.thumbs && window.Athar.thumbs[k]) || null;
  const art = (k, ic) => (thumb(k) ? `<img src="${thumb(k)}" alt="">` : icon(ic || 'leaf'));

  // ------------------------------------------------------------------ worker RPC
  const worker = new Worker('app/js/worker.js');
  let rpcId = 0;
  const pending = new Map();
  worker.onmessage = (e) => {
    const { id, ok, data, error } = e.data;
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    if (ok) p.resolve(data); else p.reject(new Error(error));
  };
  worker.onerror = (e) => toast('The route engine failed to start: ' + (e.message || 'unknown error') + '. Reload the page.', 8000);
  function rpc(type, payload) {
    return new Promise((resolve, reject) => {
      const id = ++rpcId;
      pending.set(id, { resolve, reject });
      worker.postMessage(Object.assign({ type, id }, payload || {}));
    });
  }

  // ------------------------------------------------------------------ formatting
  const km = (m) => (test() ? (m < 10 ? m.toFixed(1) : String(Math.round(m))) + ' m' : (m / 1000).toFixed(2) + ' km');
  const len = (m) => (test() ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km');
  const fmtM = (m) => (Math.abs(m) < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(2) + ' km');
  const signed = (m) => (m >= 0 ? '+' : '−') + fmtM(Math.abs(m));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function fmtTime(hours) {
    const s = Math.abs(hours) * 3600;
    const txt = s < 60 ? Math.round(s) + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1) + ' h';
    return (hours < 0 ? 'saves ' : '+') + txt;
  }
  function download(name, text, type) {
    const blob = new Blob([text], { type: type || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  let toastTimer = null;
  function toast(text, ms) {
    const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(window.__toastAct);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms || 3200);
  }

  // ------------------------------------------------------------------ static icons
  $('helpBtn').innerHTML = icon('circle-help'); $('layersBtn').innerHTML = icon('layers'); $('fitBtn').innerHTML = icon('scan');
  $('view3dBtn').innerHTML = icon('box'); $('locateBtn').innerHTML = icon('locate-fixed'); $('zoomIn').innerHTML = icon('plus'); $('zoomOut').innerHTML = icon('minus');
  $('backBtn').innerHTML = icon('chevron-down'); $('backBtn').querySelector('svg').style.transform = 'rotate(90deg)';
  $('modalClose').innerHTML = icon('x'); $('c3close').innerHTML = icon('x'); $('c3expand').innerHTML = icon('maximize-2');
  $('toolUndo').innerHTML = icon('undo-2') + 'Undo';

  // ------------------------------------------------------------------ map and base maps
  // Satellite imagery: Esri Basemap Styles service ("arcgis/imagery") with the referrer-locked key in app/config.js
  // (Update 4). It only works on the live site; elsewhere the app falls back to the street map, and the plain map
  // (no tiles at all) is always available, for offline use and recordings.
  const CFG = window.ATHAR_CONFIG || {};
  const ESRI_KEY = typeof CFG.esriApiKey === 'string' && CFG.esriApiKey.length > 20 && !/PASTE|YOUR[_ ]/i.test(CFG.esriApiKey) ? CFG.esriApiKey : null;
  const imagery = { ok: !!(ESRI_KEY && window.L && L.esri && L.esri.Vector), notified: false };
  const osmLayer = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 21, maxNativeZoom: 19, attribution: '© OpenStreetMap contributors' });
  function imageryLayer(onFail) {
    const layer = L.esri.Vector.vectorBasemapLayer('arcgis/imagery', { token: ESRI_KEY });
    let failed = false, timer = null;
    const fail = (why) => { if (failed) return; failed = true; clearTimeout(timer); onFail(why); };
    const hook = () => {
      const gl = layer._maplibreGL && layer._maplibreGL.getMaplibreMap && layer._maplibreGL.getMaplibreMap();
      if (!gl) return false;
      gl.on('error', (e) => { const err = (e && e.error) || {}; if (err.status === 404) return; fail(err.status ? 'HTTP ' + err.status : err.message || 'error'); });
      gl.on('load', () => clearTimeout(timer));
      return true;
    };
    layer.on('add', () => {
      timer = setTimeout(() => fail('no response'), 20000);
      if (!hook()) { let n = 0; const t = setInterval(() => { if (hook() || ++n > 50) clearInterval(t); }, 200); }
    });
    return layer;
  }
  const map = L.map('map', { zoomControl: false, zoomSnap: 0.25, worldCopyJump: false, doubleClickZoom: true }).setView([23.30, 54.42], 10);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  L.control.scale({ metric: true, imperial: false, position: 'bottomright' }).addTo(map);
  const base = { street: osmLayer(), satellite: null };
  function setBasemap(name, quiet) {
    if (name === 'satellite' && !imagery.ok) { if (!quiet) toast('Satellite imagery only loads on the live site. Showing the street map.'); name = 'street'; }
    S.basemap = name;
    [base.street, base.satellite].forEach((l) => { if (l && map.hasLayer(l)) map.removeLayer(l); });
    map.getContainer().classList.toggle('plain', name === 'plain');
    if (name === 'street') base.street.addTo(map);
    if (name === 'satellite') {
      try {
        if (!base.satellite) base.satellite = imageryLayer((why) => { imagery.ok = false; console.warn('Satellite imagery off:', why); if (S.basemap === 'satellite') setBasemap('street', true); if (!imagery.notified) { imagery.notified = true; toast('Satellite imagery unavailable; showing street map', 5000); } });
        base.satellite.addTo(map);
      } catch (e) { imagery.ok = false; setBasemap('street', true); }
    }
    persist(); renderLegend();
  }
  const EAD_CREDIT_SHORT = 'Habitat: EAD via ADSDI layer 147 (2011–13 imagery)';
  const EadCredit = L.Control.extend({ options: { position: 'bottomright' }, onAdd() { const d = L.DomUtil.create('div', 'ead-credit leaflet-control'); d.textContent = EAD_CREDIT_SHORT; d.title = EAD_CREDIT; return d; } });
  const eadCredit = new EadCredit();

  // renderers: canvas for the large habitat layer, SVG (with hatch patterns) for drawn layers
  const canvasR = L.canvas({ padding: 0.3, tolerance: 4 });
  const svgR = L.svg({ padding: 0.4 });
  map.addLayer(svgR);
  function addPatterns(renderer) {
    const svg = renderer._container;
    if (!svg || svg.querySelector('#nogoHatch')) return;
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    defs.innerHTML = '<pattern id="nogoHatch" patternUnits="userSpaceOnUse" width="9" height="9" patternTransform="rotate(45)">' +
      '<rect width="9" height="9" fill="rgba(124,58,237,0.16)"/><line x1="0" y1="0" x2="0" y2="9" stroke="#7c3aed" stroke-width="3.2"/></pattern>' +
      '<pattern id="duneHatch" patternUnits="userSpaceOnUse" width="16" height="10">' +
      '<rect width="16" height="10" fill="rgba(165,100,42,0.30)"/><path d="M0 7 Q4 2 8 7 T16 7" fill="none" stroke="#7a4513" stroke-width="1.8"/></pattern>';
    svg.insertBefore(defs, svg.firstChild);
  }
  addPatterns(svgR);

  const habitatLayer = L.geoJSON(null, { renderer: canvasR, interactive: true, style: { color: C.amberDark, weight: 1, fillColor: C.amber, fillOpacity: 0.35 } });
  habitatLayer.bindTooltip(() => tipCard(thumb('habitat'), 'EAD Critical Habitat', 'Sand sheets and dunes with shrub cover. Avoid driving here.'), { sticky: true, className: 'tip', direction: 'top', offset: [0, -8] });
  const fieldLayer = L.layerGroup().addTo(map);
  const drawnLayer = L.layerGroup().addTo(map);
  const iconLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  const detourLayer = L.layerGroup().addTo(map);
  const chipLayer = L.layerGroup().addTo(map);
  const editLayer = L.layerGroup().addTo(map);
  const liveLayer = L.layerGroup().addTo(map);
  const tempLayer = L.layerGroup().addTo(map);
  const STY = {
    testAreas: { renderer: svgR, color: C.amberDark, weight: 2.5, dashArray: '7 5', fillColor: C.amber, fillOpacity: 0.32 },
    nogo: { renderer: svgR, color: C.purple, weight: 2, fillColor: 'url(#nogoHatch)', fillOpacity: 1 },
    dunes: { renderer: svgR, color: '#7a4513', weight: 2, fillColor: 'url(#duneHatch)', fillOpacity: 1 },
    tracks: { renderer: svgR, color: '#d1d1d6', weight: 4, dashArray: '9 7', opacity: 0.95 },
  };
  const HOVER = window.matchMedia('(hover: hover)').matches;
  function tipCard(img, title, text) {
    return `<div class="tipc">${img ? `<img src="${img}" alt="">` : `<div class="tipart"></div>`}<div><b>${esc(title)}</b><span>${esc(text)}</span></div></div>`;
  }

  // padding so fitted things are not hidden under the sheet
  function fitPad() {
    if (isDesk()) return { paddingTopLeft: [parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sheet-w'), 10) + 40, 80], paddingBottomRight: [90, 40] };
    return { paddingTopLeft: [24, 80], paddingBottomRight: [24, sheetVisible() + 100] };
  }
  function fitTo(bounds, maxZoom) { if (bounds && bounds.isValid()) map.fitBounds(bounds, Object.assign({ maxZoom: maxZoom || 18, animate: true }, fitPad())); }

  // ------------------------------------------------------------------ busy
  let busyCount = 0;
  function busy(on, text) { busyCount += on ? 1 : -1; $('busy').querySelector('span').textContent = text || 'Working…'; $('busy').hidden = busyCount <= 0; }

  // ------------------------------------------------------------------ data loading
  async function loadData() {
    busy(true, 'Loading habitat data…');
    try {
      const res = await fetch('data/asab_habitat.geojson');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      S.habitatData = await res.json();
      habitatLayer.addData(S.habitatData);
      await rpc('loadHabitat', { url: new URL('data/asab_habitat.geojson', location.href).href });
    } catch (e) {
      toast('Could not load the habitat data (' + e.message + '). Check your connection and reload.', 8000);
    } finally { busy(false); }
    try {
      const res = await fetch('data/asab_tracks.geojson', { cache: 'no-cache' });
      if (res.ok) { const d = await res.json(); S.teamTracks = (d.features || []).filter((f) => f.geometry && /LineString/.test(f.geometry.type)); }
    } catch (e) { /* no team-traced tracks yet */ }
    await setMode(S.mode, true);
  }

  // ------------------------------------------------------------------ mode
  function paintSeg() {
    const seg = $('modeSeg'), on = seg.querySelector(`[data-mode="${S.mode}"]`), th = seg.querySelector('.seg-thumb');
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', b === on ? 'true' : 'false'));
    th.style.width = on.offsetWidth + 'px'; th.style.transform = `translateX(${on.offsetLeft - 4}px)`;
  }
  async function setMode(mode, initial) {
    if (S.live) { toast('Stop the trip before switching mode.'); return; }
    if (!initial && S.route && !confirm('Switching mode clears the current route. Continue?')) { paintSeg(); return; }
    S.mode = mode;
    persist();
    setTool(null); select(null); S.routeEdit = false; S.fieldEdit = false; renderInspector();
    document.body.classList.toggle('mode-dhafra', mode === 'dhafra');
    document.body.classList.toggle('mode-walking', mode === 'walking');
    paintSeg();
    if (mode === 'dhafra') { habitatLayer.addTo(map); eadCredit.addTo(map); } else { map.removeLayer(habitatLayer); eadCredit.remove(); }
    renderField(); renderLayers(); renderPalette(); renderLegend();
    if (!initial) clearRoute(); else clearAnalysis();
    await pushLayers();
    if (mode === 'walking') fitTo((allFieldsBounds() || defaultBounds()).pad(0.08));
    else if (!S.route) map.fitBounds(L.latLngBounds([[22.87, 54.25], [23.53, 54.60]]), Object.assign({ animate: !initial }, fitPad()));
    showView('home');
    scene3d();
  }
  function clearRoute() {
    checkSeq++;
    S.route = null; S.routeEdit = false;
    $('routeFile').value = '';
    liveLayer.clearLayers();
    clearAnalysis();
  }
  async function pushLayers() {
    const L_ = S.layers[S.mode];
    const tracks = (S.mode === 'dhafra' ? S.teamTracks : []).concat(L_.tracks);
    // impassable dunes are blocked for detours exactly like no-go areas (the engine has one blocked layer)
    await rpc('setLayers', { mode: S.mode, testAreas: L_.testAreas || [], nogo: L_.nogo.concat(L_.dunes || []), tracks, overrides: { trackHalfWidth: Number(S.settings[S.mode].trackWidth) || 0 } });
  }
  let recheckT = null;
  function layersChanged(now) {
    persist(); renderLayers(); scene3d();
    clearTimeout(recheckT);
    recheckT = setTimeout(async () => { await pushLayers(); if (S.route) runCheck(); else if (S.view === 'home') renderHome(); }, now ? 0 : 180);
  }

  // ------------------------------------------------------------------ shapes (stamps you can move, resize, rotate)
  function shapeRing(sh) {
    const c = geo.toUTM(sh.c), r = (sh.rot || 0) * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
    const hw = sh.w / 2, hh = sh.h / 2;
    let pts;
    if (sh.shape === 'tri') pts = [[-hw, -hh], [hw, -hh], [0, hh]];
    else if (sh.shape === 'circle') { pts = []; for (let i = 0; i < 36; i++) { const a = i / 36 * 2 * Math.PI; pts.push([hw * Math.cos(a), hh * Math.sin(a)]); } }
    else pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
    const ring = pts.map(([x, y]) => geo.toLonLat([c[0] + x * cs - y * sn, c[1] + x * sn + y * cs])).map((p) => [+p[0].toFixed(7), +p[1].toFixed(7)]);
    return ring.concat([ring[0]]);
  }
  function localOf(sh, lonlat) { // point in the shape's own frame (metres, unrotated)
    const c = geo.toUTM(sh.c), p = geo.toUTM(lonlat), r = -(sh.rot || 0) * Math.PI / 180;
    const dx = p[0] - c[0], dy = p[1] - c[1];
    return [dx * Math.cos(r) - dy * Math.sin(r), dx * Math.sin(r) + dy * Math.cos(r)];
  }
  function atLocal(sh, x, y) {
    const c = geo.toUTM(sh.c), r = (sh.rot || 0) * Math.PI / 180;
    const p = geo.toLonLat([c[0] + x * Math.cos(r) - y * Math.sin(r), c[1] + x * Math.sin(r) + y * Math.cos(r)]);
    return [p[1], p[0]];
  }
  function nextName(kind) {
    const L_ = S.layers[S.mode];
    if (KINDS[kind].list === 'testAreas') {
      const used = new Set(L_.testAreas.map((f) => f.properties && f.properties.name));
      for (let i = 0; i < 702; i++) { const n = 'Test area ' + (i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + i % 26)); if (!used.has(n)) return n; }
    }
    return `${KINDS[kind].long} ${L_[KINDS[kind].list].length + 1}`;
  }
  function featureFromShape(kind, sh, name) {
    const k = KINDS[kind];
    const layer = k.list === 'testAreas' ? 'test_area' : k.list === 'nogo' ? 'nogo' : 'dune';
    return { type: 'Feature', properties: { layer, kind, name: name || nextName(kind), athar_shape: sh }, geometry: { type: 'Polygon', coordinates: [shapeRing(sh)] } };
  }
  function clampToField(lonlat) {
    if (!test() || !S.fields.length || inField(lonlat)) return lonlat;
    const p = geo.toUTM(lonlat);
    const F = S.fields.slice().sort((a, b) => { const u = geo.toUTM(a.c), v = geo.toUTM(b.c); return Math.hypot(u[0] - p[0], u[1] - p[1]) - Math.hypot(v[0] - p[0], v[1] - p[1]); })[0];
    const [x, y] = toFieldLocal(F, lonlat), w = F.w / 2, h = F.h / 2;
    return fromFieldLocal(F, Math.max(-w + 1, Math.min(w - 1, x)), Math.max(-h + 1, Math.min(h - 1, y)));
  }
  function placeStamp(kind, lonlat) {
    if (kind === 'field') { addField(lonlat); return; }
    if (test() && S.fields.length && !inField(lonlat)) { toast('Place it inside the test field (the white rectangle).'); lonlat = clampToField(lonlat); }
    const k = KINDS[kind];
    const size = S.toolSize[kind] || ((!test() && k.sizeD) ? k.sizeD : k.size);
    const shape = S.toolShape[kind] || k.shape;
    const sh = { shape: shape === 'poly' ? 'rect' : shape, c: [+lonlat[0].toFixed(7), +lonlat[1].toFixed(7)], w: size[0], h: size[1], rot: 0 };
    const f = featureFromShape(kind, sh);
    S.layers[S.mode][k.list].push(f);
    select({ list: k.list, idx: S.layers[S.mode][k.list].length - 1 });
    layersChanged();
    if (window.turf && test() && Math.sqrt(turf.area(f)) < 20) toast('Small area: draw test areas at least 20–30 m across (phone GPS error is 5–10 m).');
  }

  function renderLayers() {
    drawnLayer.clearLayers(); iconLayer.clearLayers();
    const L_ = S.layers[S.mode];
    const lists = test() ? ['testAreas', 'dunes', 'nogo'] : ['dunes', 'nogo'];
    for (const list of lists) {
      (L_[list] || []).forEach((f, i) => {
        const kind = LIST_KIND(f, list), k = KINDS[kind];
        const isSel = S.sel && S.sel.list === list && S.sel.idx === i;
        const style = Object.assign({}, STY[list], isSel ? { weight: 3.5, color: '#111' } : {});
        const l = L.geoJSON(f, { style }).addTo(drawnLayer);
        if (HOVER) l.bindTooltip(() => tipCard(thumb(k.thumb), (f.properties && f.properties.name) || k.long, k.desc), { sticky: true, className: 'tip', direction: 'top', offset: [0, -10] });
        l.on('click', (e) => { if (S.tool || S.drawing) return; L.DomEvent.stop(e); select({ list, idx: i }); });
        const ctr = f.properties && f.properties.athar_shape ? f.properties.athar_shape.c : (window.turf ? turf.centroid(f).geometry.coordinates : null);
        if (ctr && thumb(k.thumb)) {
          const bb = L.geoJSON(f).getBounds(), px = map.latLngToContainerPoint(bb.getNorthEast()).distanceTo(map.latLngToContainerPoint(bb.getSouthWest()));
          const sz = Math.round(Math.max(20, Math.min(40, px * 0.45)));
          L.marker([ctr[1], ctr[0]], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'stamp-wrap', html: `<div class="stamp-ic" style="width:${sz}px;height:${sz}px"><img src="${thumb(k.thumb)}" alt=""></div>` }) }).addTo(iconLayer);
        }
      });
    }
    (S.mode === 'dhafra' ? S.teamTracks : []).forEach((f) => L.geoJSON(f, { style: STY.tracks }).bindTooltip('Existing track (traced by the team)').addTo(drawnLayer));
    L_.tracks.forEach((f, i) => {
      const l = L.geoJSON(f, { style: STY.tracks }).addTo(drawnLayer);
      if (HOVER) l.bindTooltip(() => tipCard(thumb('track'), 'Existing track', 'Habitat on a track counts as low impact. No detour is suggested there.'), { sticky: true, className: 'tip' });
      l.on('click', (e) => { if (S.tool || S.drawing) return; L.DomEvent.stop(e); select({ list: 'tracks', idx: i }); });
    });
    renderEdit();
    if (S.view === 'home') renderHome();
  }
  map.on('zoomend', () => renderLayers());

  // selection + handles
  function select(sel) {
    S.sel = sel;
    if (sel) { S.routeEdit = false; if (S.fieldEdit) { S.fieldEdit = false; renderField(); } }
    renderInspector();
    if (sel !== undefined) { renderLayers(); }
  }
  function selFeature() { if (!S.sel) return null; return (S.layers[S.mode][S.sel.list] || [])[S.sel.idx] || null; }
  function handle(latlng, iconName, cls) {
    return L.marker(latlng, { draggable: true, keyboard: false, autoPan: false, icon: L.divIcon({ className: 'hdl-wrap', html: `<div class="hdl ${cls || ''}">${iconName ? icon(iconName) : ''}</div>` }) }).addTo(editLayer);
  }
  function renderEdit() {
    editLayer.clearLayers();
    if (S.live) return;
    const f = selFeature();
    if (f && f.properties && f.properties.athar_shape) {
      const sh = f.properties.athar_shape, list = S.sel.list;
      const poly = drawnLayer.getLayers().map((g) => g.getLayers()[0]).find((p) => p && p.feature === f);
      const live = () => { f.geometry.coordinates = [shapeRing(sh)]; if (poly) poly.setLatLngs(f.geometry.coordinates[0].map((q) => [q[1], q[0]])); };
      const mv = handle([sh.c[1], sh.c[0]], 'move');
      const rs = handle(atLocal(sh, sh.w / 2, -sh.h / 2), 'maximize-2', 'small');
      const rt = handle(atLocal(sh, 0, sh.h / 2 + Math.max(6, sh.h * 0.35)), 'rotate-cw', 'small');
      const place = () => { rs.setLatLng(atLocal(sh, sh.w / 2, -sh.h / 2)); rt.setLatLng(atLocal(sh, 0, sh.h / 2 + Math.max(6, sh.h * 0.35))); };
      mv.on('drag', (e) => { let ll = [e.latlng.lng, e.latlng.lat]; if (test() && list !== 'tracks') ll = clampToField(ll); sh.c = [+ll[0].toFixed(7), +ll[1].toFixed(7)]; live(); place(); });
      mv.on('dragend', () => { mv.setLatLng([sh.c[1], sh.c[0]]); layersChanged(); });
      rs.on('drag', (e) => { const p = localOf(sh, [e.latlng.lng, e.latlng.lat]); const mn = test() ? 4 : 30; sh.w = Math.max(mn, Math.round(Math.abs(p[0]) * 2)); sh.h = Math.max(mn, Math.round(Math.abs(p[1]) * 2)); live(); rt.setLatLng(atLocal(sh, 0, sh.h / 2 + Math.max(6, sh.h * 0.35))); renderInspector(); });
      rs.on('dragend', () => { place(); layersChanged(); });
      rt.on('drag', (e) => { const c = geo.toUTM(sh.c), p = geo.toUTM([e.latlng.lng, e.latlng.lat]); sh.rot = Math.round((Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI - 90) / 5) * 5; live(); rs.setLatLng(atLocal(sh, sh.w / 2, -sh.h / 2)); });
      rt.on('dragend', () => { place(); layersChanged(); });
    }
    if (S.fieldEdit && test()) { fieldHandles(); renderInspector(); }
    if (S.routeEdit && S.route) {
      S.route.parts.forEach((pts, pi) => {
        if (pts.length > 300) return;
        pts.forEach((p, vi) => {
          const h = handle([p[1], p[0]], null, 'small route');
          h.on('drag', (e) => { pts[vi] = [+e.latlng.lng.toFixed(7), +e.latlng.lat.toFixed(7)]; drawRouteBase(); });
          h.on('dragend', () => routeEdited());
          h.on('contextmenu', () => { if (pts.length > 2) { pts.splice(vi, 1); routeEdited(); } });
        });
        for (let vi = 0; vi < pts.length - 1; vi++) { // midpoint ghosts: drag to add a bend
          const m = [(pts[vi][1] + pts[vi + 1][1]) / 2, (pts[vi][0] + pts[vi + 1][0]) / 2];
          const g = handle(m, null, 'ghost');
          let added = false;
          g.on('dragstart', () => { pts.splice(vi + 1, 0, [m[1], m[0]]); added = true; });
          g.on('drag', (e) => { if (added) { pts[vi + 1] = [+e.latlng.lng.toFixed(7), +e.latlng.lat.toFixed(7)]; drawRouteBase(); } });
          g.on('dragend', () => routeEdited());
        }
      });
    }
  }
  function routeEdited() {
    S.route.times = S.route.parts.map((p) => p.map(() => null));
    S.route.format = 'drawn';
    clearAnalysis(); renderEdit();
    clearTimeout(checkT); checkT = setTimeout(roadsThenCheck, 250);
  }
  function renderInspector() {
    const el = $('inspector'), f = selFeature();
    if (S.fieldEdit && test() && !f) { renderFieldBar(el); return; }
    if (!f) { el.hidden = true; return; }
    const list = S.sel.list, kind = list === 'tracks' ? null : LIST_KIND(f, list), k = kind ? KINDS[kind] : null;
    const sh = f.properties && f.properties.athar_shape;
    const title = (f.properties && f.properties.name) || (k ? k.long : 'Existing track');
    let h = `<div class="what">${k && thumb(k.thumb) ? `<img src="${thumb(k.thumb)}" alt="">` : icon(list === 'tracks' ? 'milestone' : 'square')}<div>${esc(title)}<small class="num">${sh ? `${sh.w} × ${sh.h} m${sh.rot ? ' · ' + sh.rot + '°' : ''}` : (k ? k.name : 'Track')}</small></div></div>`;
    if (sh) h += '<div class="shapes">' + [['rect', 'square'], ['tri', 'triangle'], ['circle', 'circle']].map(([s, ic]) => `<button type="button" data-shape="${s}" class="${sh.shape === s ? 'on' : ''}" aria-label="${s === 'rect' ? 'Rectangle' : s === 'tri' ? 'Triangle' : 'Circle'}">${icon(ic)}</button>`).join('') + '</div><div class="div"></div>';
    const rng = test() ? [10, 150, 2] : [50, 3000, 50];
    if (sh) h += `<label class="size"><span>Size</span><input type="range" min="${rng[0]}" max="${rng[1]}" step="${rng[2]}" value="${Math.max(sh.w, sh.h)}" aria-label="Size in metres"><b class="num" data-sz>${Math.max(sh.w, sh.h)} m</b></label><div class="div"></div>`;
    if (sh) h += `<button type="button" class="icon-btn" data-act="dup" aria-label="Duplicate">${icon('copy')}</button>`;
    h += `<button type="button" class="icon-btn" data-act="del" aria-label="Delete" style="color:#c8323a">${icon('trash-2')}</button>`;
    h += `<button type="button" class="icon-btn" data-act="done" aria-label="Done">${icon('check')}</button>`;
    el.innerHTML = h; el.hidden = false;
    el.querySelectorAll('[data-shape]').forEach((b) => b.addEventListener('click', () => { sh.shape = b.dataset.shape; f.geometry.coordinates = [shapeRing(sh)]; S.toolShape[kind] = sh.shape; layersChanged(); renderInspector(); }));
    const slider = el.querySelector('.size input');
    if (slider) {
      const poly = () => drawnLayer.getLayers().map((g) => g.getLayers()[0]).find((q) => q && q.feature === f);
      slider.addEventListener('input', () => {
        const v = Number(slider.value), big = Math.max(sh.w, sh.h) || 1, k2 = v / big;
        sh.w = Math.max(rng[0] / 2, Math.round(sh.w * k2)); sh.h = Math.max(rng[0] / 2, Math.round(sh.h * k2));
        f.geometry.coordinates = [shapeRing(sh)];
        const q = poly(); if (q) q.setLatLngs(f.geometry.coordinates[0].map((c) => [c[1], c[0]]));
        el.querySelector('[data-sz]').textContent = Math.max(sh.w, sh.h) + ' m';
        S.toolSize[kind] = [sh.w, sh.h];
      });
      slider.addEventListener('change', () => { renderEdit(); layersChanged(); });
    }
    const act = (a) => el.querySelector(`[data-act=${a}]`);
    if (act('dup')) act('dup').addEventListener('click', () => {
      const nsh = Object.assign({}, sh), c = geo.toUTM(sh.c), p = geo.toLonLat([c[0] + sh.w * 0.8, c[1] - sh.h * 0.8]);
      nsh.c = clampToField([+p[0].toFixed(7), +p[1].toFixed(7)]);
      S.layers[S.mode][list].push(featureFromShape(kind, nsh)); select({ list, idx: S.layers[S.mode][list].length - 1 }); layersChanged();
    });
    act('del').addEventListener('click', () => { S.layers[S.mode][list].splice(S.sel.idx, 1); select(null); layersChanged(); toast('Deleted.'); });
    act('done').addEventListener('click', () => select(null));
  }

  // ------------------------------------------------------------------ test field
  // carry every Test-field shape, track and the route from field `from` to field `to` (same place and angle relative to the field)
  function norm(a) { let r = ((a % 360) + 360) % 360; if (r > 180) r -= 360; return Math.round(r); }
  function transformLayers(layers, route, from, to) {
    const inside = (p) => p && inFieldF(from, p);
    const mv = (p) => { const [x, y] = toFieldLocal(from, p); return fromFieldLocal(to, x, y); };
    const dRot = (to.rot || 0) - (from.rot || 0);
    const mvGeom = (g) => { if (g.type === 'Point') g.coordinates = mv(g.coordinates); else if (g.type === 'LineString') g.coordinates = g.coordinates.map(mv); else if (g.type === 'Polygon') g.coordinates = g.coordinates.map((r) => r.map(mv)); else if (g.type === 'MultiPolygon') g.coordinates = g.coordinates.map((pp) => pp.map((r) => r.map(mv))); else if (g.type === 'MultiLineString') g.coordinates = g.coordinates.map((l) => l.map(mv)); };
    [].concat(layers.testAreas || [], layers.nogo || [], layers.dunes || [], layers.tracks || [], layers.markers || []).forEach((f) => {
      if (!inside(anchorOf(f))) return; // only what sits in this field moves with it
      const sh = f.properties && f.properties.athar_shape;
      if (sh) { sh.c = mv(sh.c); sh.rot = norm((sh.rot || 0) + dRot); f.geometry.coordinates = [shapeRing(sh)]; }
      else if (f.geometry) mvGeom(f.geometry);
    });
    if (route && inside(route.parts[0][0])) route.parts = route.parts.map((pts) => pts.map(mv));
  }
  // the field is a rectangle (w x h metres) centred at c and turned by rot degrees (anticlockwise, 0 = A-B along east)
  function fromFieldLocal(F, x, y) { const c = geo.toUTM(F.c), r = (F.rot || 0) * Math.PI / 180, q = geo.toLonLat([c[0] + x * Math.cos(r) - y * Math.sin(r), c[1] + x * Math.sin(r) + y * Math.cos(r)]); return [+q[0].toFixed(7), +q[1].toFixed(7)]; }
  function toFieldLocal(F, lonlat) { const c = geo.toUTM(F.c), p = geo.toUTM(lonlat), r = -(F.rot || 0) * Math.PI / 180, dx = p[0] - c[0], dy = p[1] - c[1]; return [dx * Math.cos(r) - dy * Math.sin(r), dx * Math.sin(r) + dy * Math.cos(r)]; }
  function ringOfField(F) { const w = F.w / 2, h = F.h / 2; return [[-w, -h], [w, -h], [w, h], [-w, h], [-w, -h]].map(([x, y]) => fromFieldLocal(F, x, y)); }
  function fieldRing() { return S.field ? ringOfField(S.field) : null; }
  function fieldBounds() { return S.field ? L.latLngBounds(fieldRing().map((p) => [p[1], p[0]])) : null; } // box around the active (turned) field
  function allFieldsBounds() { if (!S.fields.length) return null; const b = L.latLngBounds([]); S.fields.forEach((F) => ringOfField(F).forEach((p) => b.extend([p[1], p[0]]))); return b; }
  function defaultBounds() { const c = geo.toUTM(FIELD_DEFAULT.c), a = geo.toLonLat([c[0] - 600, c[1] - 600]), z = geo.toLonLat([c[0] + 600, c[1] + 600]); return L.latLngBounds([a[1], a[0]], [z[1], z[0]]); }
  function fieldCorners() { const r = fieldRing(), ll = (p) => L.latLng(p[1], p[0]); return { A: ll(r[0]), B: ll(r[1]), C: ll(r[2]), D: ll(r[3]) }; }
  function inFieldF(F, lonlat) { const [x, y] = toFieldLocal(F, lonlat); return Math.abs(x) <= F.w / 2 && Math.abs(y) <= F.h / 2; }
  function inField(lonlat) { return S.fields.some((F) => inFieldF(F, lonlat)); }
  function anchorOf(f) { const sh = f.properties && f.properties.athar_shape; if (sh) return sh.c; const g = f.geometry; if (!g) return null; return g.type === 'Point' ? g.coordinates : g.type === 'LineString' ? g.coordinates[0] : g.type === 'Polygon' ? g.coordinates[0][0] : g.type === 'MultiPolygon' ? g.coordinates[0][0][0] : g.type === 'MultiLineString' ? g.coordinates[0][0] : null; }
  function renderField(fast) {
    fieldLayer.clearLayers();
    if (!test()) return;
    S.fields.forEach((F, i) => {
      const editing = S.fieldEdit && i === S.af;
      const poly = L.polygon(ringOfField(F).map((p) => [p[1], p[0]]), { renderer: svgR, color: editing ? '#1a73e8' : '#ffffff', weight: editing ? 3.5 : 2.5, dashArray: editing ? null : '10 8', fillColor: editing ? '#1a73e8' : '#ffffff', fillOpacity: editing ? 0.1 : 0.07, interactive: !(fast && editing), className: editing ? 'field-edit field-' + (S.fieldMode || 'move') : '' })
        .on('click', (e) => { if (S.tool || S.drawing) return; L.DomEvent.stop(e); if (!(S.fieldEdit && S.af === i)) { S.af = i; openFieldTools('move'); } })
        .addTo(fieldLayer);
      if (!editing && HOVER) poly.bindTooltip(() => tipCard(thumb('field'), `Test field ${i + 1}`, `${(F.w / 1000).toFixed(2)} × ${(F.h / 1000).toFixed(2)} km · tap to move, rotate, resize or delete`), { sticky: true, className: 'tip' });
      else if (editing && !fast) bindFieldDrag(poly);
      // corner letters on the active field (or the only one); others get their number
      if (i === S.af || S.fields.length === 1) {
        const r = ringOfField(F);
        ['A', 'B', 'C', 'D'].forEach((k, j) => L.marker([r[j][1], r[j][0]], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'hdl-wrap', html: `<div class="corner">${k}</div>` }) }).addTo(fieldLayer));
      }
      if (S.fields.length > 1) L.marker([F.c[1], F.c[0]], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'hdl-wrap', html: `<div class="corner fnum">${i + 1}</div>` }) }).addTo(fieldLayer);
    });
  }
  // a new field where you tap: square, about a third of the width of the map on screen (100 m to 2 km)
  function addField(lonlat) {
    const b = map.getBounds(), wM = map.distance(b.getSouthWest(), b.getSouthEast());
    const size = Math.min(2000, Math.max(100, Math.round(wM * 0.32 / 10) * 10));
    S.fields.push({ id: Date.now(), c: [+lonlat[0].toFixed(6), +lonlat[1].toFixed(6)], w: size, h: size, rot: 0 });
    S.af = S.fields.length - 1;
    setTool(null);
    openFieldTools('move');
    if (S.view === 'home') renderHome();
    scene3d();
  }
  // delete a field and the shapes inside it; Undo brings both back
  function deleteField(i) {
    const F = S.fields[i]; if (!F) return;
    const snap = { fields: JSON.stringify(S.fields), layers: JSON.stringify(S.layers.walking) };
    const L_ = S.layers.walking, keep = (f) => !inFieldF(F, anchorOf(f) || [0, 0]);
    const n0 = L_.testAreas.length + L_.nogo.length + L_.dunes.length + L_.tracks.length;
    ['testAreas', 'nogo', 'dunes', 'tracks', 'markers'].forEach((k) => { L_[k] = (L_[k] || []).filter(keep); });
    const gone = n0 - (L_.testAreas.length + L_.nogo.length + L_.dunes.length + L_.tracks.length);
    S.fields.splice(i, 1); S.af = -1; S.fieldEdit = false;
    select(null); renderField(); renderEdit(); renderInspector(); renderPalette(); layersChanged(true); scene3d();
    toastAction(`Test field deleted${gone ? ` with ${gone} shape${gone === 1 ? '' : 's'}` : ''}.`, 'Undo', () => {
      S.fields = JSON.parse(snap.fields); S.layers.walking = JSON.parse(snap.layers); S.af = -1;
      renderField(); layersChanged(true); scene3d();
    });
  }

  // ------------------------------------------------------------------ tools (palette)
  const TOOLS = {
    route: { name: 'Route', ic: 'spline', thumb: null, draw: 'route' },
    shrub: { name: 'Shrubs', thumb: 'shrub', ic: 'leaf', stamp: true, walk: true },
    nogo: { name: 'No-go', thumb: 'fence', ic: 'fence', stamp: true },
    dune: { name: 'Dunes', thumb: 'dune', ic: 'mountain', stamp: true },
    track: { name: 'Track', thumb: 'track', ic: 'milestone', draw: 'track' },
    field: { name: 'Field', ic: 'square-dashed', thumb: 'field', walk: true, stamp: true },
  };
  const SW = { shrub: C.amber, nogo: C.purple, dune: C.dune };
  function renderPalette() {
    const el = $('palette');
    if (S.live || S.view === 'trip') { el.innerHTML = ''; return; }
    const keys = Object.keys(TOOLS).filter((k) => !TOOLS[k].walk || test());
    el.innerHTML = keys.map((k, i) => {
      const t = TOOLS[k];
      const sep = (k === 'shrub' || (k === 'nogo' && !test()) || k === 'track') && i > 0 ? '<span class="pal-sep"></span>' : '';
      const isOn = S.tool === k || (k === 'field' && S.fieldEdit);
      return sep + `<button type="button" class="tool ${isOn ? 'on' : ''}" data-tool="${k}" aria-pressed="${isOn}"><span class="art">${t.thumb && thumb(t.thumb) ? `<img src="${thumb(t.thumb)}" alt="" draggable="false">` : icon(t.ic)}</span>${SW[k] ? `<span class="sw" style="background:${SW[k]}"></span>` : ''}${t.name}</button>`;
    }).join('');
    el.querySelectorAll('.tool').forEach(bindTool);
  }
  // tap a tool to arm it (tap the map to place, as many as you like); or press and drag it onto the map
  function bindTool(btn) {
    const k = btn.dataset.tool, t = TOOLS[k];
    let start = null, ghost = null;
    btn.addEventListener('dragstart', (e) => e.preventDefault());
    btn.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; start = { x: e.clientX, y: e.clientY, id: e.pointerId }; btn.setPointerCapture(e.pointerId); });
    btn.addEventListener('pointermove', (e) => {
      if (!start || !t.stamp) return;
      if (!ghost && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
        ghost = document.createElement('div'); ghost.className = 'drag-ghost';
        ghost.innerHTML = thumb(t.thumb) ? `<img src="${thumb(t.thumb)}" alt="">` : icon(t.ic);
        document.body.appendChild(ghost);
      }
      if (ghost) { ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; }
    });
    const end = (e, cancel) => {
      if (!start) return;
      const wasDrag = !!ghost;
      if (ghost) { ghost.remove(); ghost = null; }
      start = null;
      if (cancel) return;
      if (wasDrag) {
        const under = document.elementFromPoint(e.clientX, e.clientY);
        if (under && $('map').contains(under)) {
          const r = $('map').getBoundingClientRect();
          const ll = map.containerPointToLatLng([e.clientX - r.left, e.clientY - r.top]);
          placeStamp(k, [ll.lng, ll.lat]);
        }
        return;
      }
      setTool(S.tool === k ? null : k);
    };
    btn.addEventListener('pointerup', (e) => end(e));
    btn.addEventListener('pointercancel', (e) => end(e, true));
    btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTool(S.tool === k ? null : k); } });
  }

  // ------------------------------------------------------------------ test field tools: Move, Rotate, Resize
  const FIELD_HINT = {
    move: 'Drag the field to move it. Shapes and the route move with it.',
    rotate: 'Drag anywhere on the field to turn it, or tap −15° / +15°.',
    resize: 'Drag a white handle: the corner changes both sides, the edges change one.',
  };
  function openFieldTools(mode, fit) {
    if (!S.field) { if (!S.fields.length) return; S.af = S.fields.length - 1; }
    select(null); setTool(null); S.routeEdit = false;
    S.fieldEdit = true; S.fieldMode = mode || 'move';
    renderField(); renderEdit(); renderPalette();
    if (fit) fitTo(fieldBounds().pad(0.12));
    toast(FIELD_HINT[S.fieldMode], 4500);
  }
  function closeFieldTools() {
    S.fieldEdit = false; renderField(); renderEdit(); renderPalette(); renderInspector();
    if (S.view === 'home') renderHome();
  }
  function setFieldMode(m) { S.fieldMode = m; renderField(); renderEdit(); toast(FIELD_HINT[m], 4500); }
  function renderFieldBar(el) {
    const F = S.field, m = S.fieldMode || 'move';
    const modes = [['move', 'move', 'Move'], ['rotate', 'rotate-cw', 'Rotate'], ['resize', 'maximize-2', 'Resize']];
    let h = `<div class="what">${thumb('field') ? `<img src="${thumb('field')}" alt="">` : icon('square-dashed')}<div>Test field ${S.af + 1}<small class="num">${(F.w / 1000).toFixed(2)} × ${(F.h / 1000).toFixed(2)} km · ${Math.round(F.rot || 0)}°</small></div></div>`;
    h += '<div class="modes">' + modes.map(([k, ic, n]) => `<button type="button" data-fm="${k}" class="${m === k ? 'on' : ''}" aria-pressed="${m === k}">${icon(ic)}<span>${n}</span></button>`).join('') + '</div>';
    if (m === 'rotate') h += `<button type="button" class="pill" data-fa="l">−15°</button><button type="button" class="pill" data-fa="r">+15°</button>`;
    h += '<div class="div"></div>';
    h += `<button type="button" class="pill" data-fa="here" title="Move the field to the middle of the map">${icon('crosshair')}<span>Here</span></button>`;
    h += `<button type="button" class="pill danger" data-fa="del" title="Delete this field and the shapes in it">${icon('trash-2')}<span>Delete</span></button>`;
    h += `<button type="button" class="pill strong" data-fa="done">${icon('check')}<span>Done</span></button>`;
    el.innerHTML = h; el.hidden = false;
    el.querySelectorAll('[data-fm]').forEach((b) => b.addEventListener('click', () => setFieldMode(b.dataset.fm)));
    const on = (a, fn) => { const b = el.querySelector(`[data-fa=${a}]`); if (b) b.addEventListener('click', fn); };
    on('l', () => setField({ rot: norm((F.rot || 0) - 15) }, true));
    on('r', () => setField({ rot: norm((F.rot || 0) + 15) }, true));
    on('here', () => { const c = map.getCenter(); setField({ c: [+c.lng.toFixed(6), +c.lat.toFixed(6)] }, true); });
    on('del', () => deleteField(S.af));
    on('done', closeFieldTools);
  }
  // apply a new field position / angle / size; shapes, tracks and the route move and turn with it
  function setField(next, commit, base) {
    if (commit && !base && S.analysis && Object.keys(next).length) clearAnalysis();
    const from = base ? base.field : Object.assign({ rot: 0 }, S.field);
    const to = Object.assign({}, from, next);
    if (base) { S.layers.walking = JSON.parse(base.layers); S.route = base.route ? JSON.parse(base.route) : null; }
    transformLayers(S.layers.walking, S.route, from, to);
    S.field = to;
    renderField(!commit); renderLayers(); drawRouteBase(); renderInspector();
    if (commit) {
      if (S.route) { S.route.times = S.route.parts.map((p) => p.map(() => null)); S.route.format = 'drawn'; }
      persist(); renderEdit(); scene3d(); layersChanged(true);
      if (S.view === 'home') renderHome();
    }
  }
  // drag on the field itself: Move = slide it, Rotate = turn it about its centre
  function bindFieldDrag(poly) {
    const path = poly.getElement && poly.getElement(); if (!path) return;
    path.addEventListener('pointerdown', (e) => {
      if (!S.fieldEdit || S.fieldMode === 'resize' || e.button > 0) return;
      e.stopPropagation(); e.preventDefault();
      map.dragging.disable();
      const start = map.mouseEventToLatLng(e), base = { field: Object.assign({ rot: 0 }, S.field), layers: JSON.stringify(S.layers.walking), route: S.route ? JSON.stringify(S.route) : null };
      if (S.analysis) clearAnalysis();
      const c0 = geo.toUTM(base.field.c), p0 = geo.toUTM([start.lng, start.lat]), a0 = Math.atan2(p0[1] - c0[1], p0[0] - c0[0]);
      let moved = false, raf = 0, last = null;
      const step = () => {
        raf = 0; if (!last) return;
        const ll = map.mouseEventToLatLng(last);
        if (S.fieldMode === 'rotate') {
          const p = geo.toUTM([ll.lng, ll.lat]), a = Math.atan2(p[1] - c0[1], p[0] - c0[0]);
          setField({ rot: norm((base.field.rot || 0) + (a - a0) * 180 / Math.PI) }, false, base);
        } else {
          const p = geo.toUTM([ll.lng, ll.lat]), q = geo.toLonLat([c0[0] + p[0] - p0[0], c0[1] + p[1] - p0[1]]);
          setField({ c: [+q[0].toFixed(6), +q[1].toFixed(6)] }, false, base);
        }
      };
      const mv = (ev) => { if (ev.pointerId !== e.pointerId) return; moved = true; last = ev; if (!raf) raf = requestAnimationFrame(step); };
      const up = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        if (raf) { cancelAnimationFrame(raf); step(); }
        map.dragging.enable(); S.fieldDragEnd = Date.now();
        if (moved) setField({}, true); else renderField();
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
  }
  // handles: Move = centre, Rotate = a knob above the top edge, Resize = corner + two edges
  function fieldHandles() {
    const F = S.field, m = S.fieldMode || 'move';
    const at = (x, y) => { const q = fromFieldLocal(F, x, y); return [q[1], q[0]]; };
    let base = null;
    const grab = () => { base = { field: Object.assign({ rot: 0 }, S.field), layers: JSON.stringify(S.layers.walking), route: S.route ? JSON.stringify(S.route) : null }; if (S.analysis) clearAnalysis(); };
    if (m === 'move') {
      const h = handle(at(0, 0), 'move', 'big');
      h.on('dragstart', grab);
      h.on('drag', (e) => setField({ c: [+e.latlng.lng.toFixed(6), +e.latlng.lat.toFixed(6)] }, false, base));
      h.on('dragend', () => { S.fieldDragEnd = Date.now(); setField({}, true); });
    }
    if (m === 'rotate') {
      const off = F.h / 2 + Math.max(40, F.h * 0.12);
      L.polyline([at(0, F.h / 2), at(0, off)], { color: '#1a73e8', weight: 2, dashArray: '4 4', interactive: false }).addTo(editLayer);
      const h = handle(at(0, off), 'rotate-cw', 'big');
      h.on('dragstart', grab);
      h.on('drag', (e) => { const c = geo.toUTM(base.field.c), p = geo.toUTM([e.latlng.lng, e.latlng.lat]); setField({ rot: norm(Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI - 90) }, false, base); });
      h.on('dragend', () => { S.fieldDragEnd = Date.now(); setField({}, true); });
    }
    if (m === 'resize') {
      const sizeTo = (e, which) => {
        const [x, y] = toFieldLocal(base.field, [e.latlng.lng, e.latlng.lat]), cl = (v) => Math.min(2000, Math.max(100, Math.round(Math.abs(v) * 2)));
        const next = {}; if (which !== 'h') next.w = cl(x); if (which !== 'w') next.h = cl(y);
        S.field = Object.assign({}, base.field, next); renderField(true); renderInspector();
      };
      [['both', F.w / 2, F.h / 2, 'maximize-2'], ['w', F.w / 2, 0, 'move-horizontal'], ['h', 0, F.h / 2, 'move-vertical']].forEach(([which, x, y, ic]) => {
        const h = handle(at(x, y), ic, which === 'both' ? 'big' : '');
        h.on('dragstart', grab); h.on('drag', (e) => sizeTo(e, which)); h.on('dragend', () => { S.fieldDragEnd = Date.now(); persist(); renderField(); renderEdit(); scene3d(); layersChanged(true); if (S.view === 'home') renderHome(); });
      });
    }
  }
  const HINT = {
    route: 'Tap points from start to end, in any direction. Double-tap to finish.',
    track: 'Tap along the existing track. Double-tap to finish.',
    free: 'Tap the corners of the outline. Double-tap to close it.',
  };
  function setTool(k) {
    if (S.drawing) cancelDraw();
    S.tool = k;
    document.body.classList.toggle('placing', !!k);
    if (k) { select(null); if (S.fieldEdit) { S.fieldEdit = false; renderField(); renderInspector(); } S.routeEdit = false; renderEdit(); }
    const t = k && TOOLS[k];
    if (t && t.draw) startDraw(t.draw);
    else if (t && t.stamp) {
      if (k === 'field') hintOnce(k, 'Tap the map where the test field should go, or drag Field onto the map.');
      else hintOnce(k, `Tap the map to place ${KINDS[k].name.toLowerCase()}. Tap again for more.`);
      $('toolhintText').textContent = k === 'field' ? 'Field' : KINDS[k].name; $('toolUndo').hidden = true; $('toolhint').hidden = false;
    } else $('toolhint').hidden = !S.drawing;
    renderPalette();
  }
  $('toolDone').addEventListener('click', () => { if (S.drawing) finishDraw(); else setTool(null); });

  // drawing (route, track, free outline)
  const draw = { kind: null, pts: [] };
  // each instruction shows once (per browser), as a message that fades; the bar keeps only Undo and Done
  function hintOnce(key, text) {
    let seen = {}; try { seen = JSON.parse(localStorage.getItem('athar.hints') || '{}'); } catch (e) { /* ignore */ }
    if (seen[key]) return;
    seen[key] = 1; try { localStorage.setItem('athar.hints', JSON.stringify(seen)); } catch (e) { /* ignore */ }
    toast(text, 4500);
  }
  function startDraw(kind) {
    if (S.live) return;
    draw.kind = kind; draw.pts = []; S.drawing = true;
    document.body.classList.add('drawing');
    map.doubleClickZoom.disable();
    hintOnce(kind, HINT[kind]);
    $('toolhintText').textContent = kind === 'route' ? 'Route' : kind === 'track' ? 'Track' : 'Outline'; $('toolUndo').hidden = false; $('toolhint').hidden = false;
    if (!isDesk()) setDetent(0);
  }
  function cancelDraw() {
    S.drawing = false; draw.kind = null; draw.pts = []; tempLayer.clearLayers();
    document.body.classList.remove('drawing');
    map.doubleClickZoom.enable();
    $('toolhint').hidden = true;
  }
  function redrawTemp() {
    tempLayer.clearLayers();
    const ll = draw.pts.map((p) => [p[1], p[0]]);
    const poly = draw.kind === 'free';
    const color = draw.kind === 'route' ? C.route : draw.kind === 'track' ? '#d1d1d6' : C.purple;
    if (ll.length >= 2) {
      if (!poly) L.polyline(ll, { color: '#0b2a55', weight: 8, opacity: 0.5, interactive: false }).addTo(tempLayer);
      (poly ? L.polygon(ll, { color, weight: 3, dashArray: '6 4', fillOpacity: 0.15, interactive: false }) : L.polyline(ll, { color, weight: 5, interactive: false })).addTo(tempLayer);
    }
    ll.forEach((p, i) => L.circleMarker(p, { radius: i === 0 ? 7 : 5, color: '#fff', weight: 2.5, fillColor: i === 0 ? '#1f9254' : color, fillOpacity: 1, interactive: false }).addTo(tempLayer));
  }
  map.on('click', (e) => {
    if (!isDesk() && detent > 0 && !S.live) setDetent(0);
    if (S.live) return;
    if (S.drawing) { draw.pts.push([+e.latlng.lng.toFixed(7), +e.latlng.lat.toFixed(7)]); redrawTemp(); return; }
    if (S.tool && TOOLS[S.tool].stamp) { placeStamp(S.tool, [e.latlng.lng, e.latlng.lat]); return; }
    if (S.fieldEdit) { if (Date.now() - (S.fieldDragEnd || 0) > 450) closeFieldTools(); return; }
    if (S.sel || S.routeEdit) { S.routeEdit = false; select(null); renderEdit(); if (S.view === 'home') renderHome(); }
  });
  map.on('dblclick', () => {
    if (!S.drawing) return;
    // a double-tap adds two clicks first: drop the duplicate point it made
    const n = draw.pts.length;
    if (n >= 2) { const a = map.latLngToContainerPoint([draw.pts[n - 1][1], draw.pts[n - 1][0]]), b = map.latLngToContainerPoint([draw.pts[n - 2][1], draw.pts[n - 2][0]]); if (a.distanceTo(b) < 12) draw.pts.pop(); }
    finishDraw();
  });
  $('toolUndo').addEventListener('click', () => { draw.pts.pop(); redrawTemp(); });
  async function finishDraw() {
    const kind = draw.kind, pts = draw.pts.slice();
    const poly = kind === 'free';
    if (pts.length < (poly ? 3 : 2)) { toast(poly ? 'Tap at least 3 corners.' : 'Tap at least 2 points.'); return; }
    cancelDraw(); S.tool = null; document.body.classList.remove('placing'); renderPalette();
    if (kind === 'route') { setRoute({ name: 'Drawn route', format: 'drawn', parts: [pts], times: [pts.map(() => null)] }, true); S.routeEdit = true; renderEdit(); return; }
    if (kind === 'track') {
      const L_ = S.layers[S.mode];
      L_.tracks.push({ type: 'Feature', properties: { layer: 'track', name: `Existing track ${L_.tracks.length + 1}` }, geometry: { type: 'LineString', coordinates: pts } });
    }
    layersChanged(true);
  }

  // ------------------------------------------------------------------ route
  $('routeFile').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const parsed = geo.parseRouteText(await file.text(), file.name);
      setRoute({ name: parsed.name || file.name, file: file.name, format: parsed.format,
        parts: parsed.parts.map((pts) => pts.map((p) => [p.lon, p.lat])), times: parsed.parts.map((pts) => pts.map((p) => p.time || null)) });
    } catch (err) {
      showError(err instanceof geo.RouteFileError ? err.message : 'Could not read this file: ' + err.message);
    }
  });
  function showError(msg) {
    $('modalBody').innerHTML = `<h2>Could not use this file</h2><div class="status bad">${icon('triangle-alert')}<div>${esc(msg)}</div></div><button type="button" class="btn primary block" id="errOk">OK</button>`;
    openModal(); $('errOk').addEventListener('click', closeModal);
  }
  function setRoute(route, keepView) {
    if (!route.saveId) route.saveId = 'r' + Date.now();
    S.route = route;
    clearAnalysis();
    drawRouteBase();
    if (!keepView) {
      const b = L.latLngBounds(route.parts.flat().map((p) => [p[1], p[0]]));
      const demo = L.latLngBounds(DEMO_BOX);
      const passes = S.mode === 'dhafra' && route.parts.some((pts) => pts.some((p) => demo.contains([p[1], p[0]])));
      fitTo(passes ? demo : b.pad(0.1));
    }
    roadsThenCheck();
  }
  // ------------------------------------------------------------------ road crossings (roads.js)
  // A car can't drive straight across a major road. Where the route crosses one, it is redrawn the way a driver
  // would cross: along the road to the nearest roundabout or junction, round it, back on the far side and off the
  // road where the route carries on. This only acts where the route really crosses a road (OpenStreetMap data);
  // on a plain test field with no road nothing changes, and detours still only weigh habitat / test areas,
  // no-go areas and impassable dunes.
  const roadCache = new Map();
  let roadSeq = 0;
  const kmRoad = (m) => (m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m');
  async function legalizeRoads() {
    const r = S.route; if (!r) return;
    const seq = ++roadSeq;
    S.roadCheck = { status: 'loading' };
    const keepOld = (r.roadFixes || []).filter((f) => r.parts.some((pts) => pts.some((p) => p[0] === +f.at[0].toFixed(7) && p[1] === +f.at[1].toFixed(7))));
    if (/[?&]roads=0\b/.test(location.search) || !window.Athar.roads) { S.roadCheck = { status: 'off' }; return; }
    let s0 = 90, w0 = 180, n0 = -90, e0 = -180;
    r.parts.forEach((pts) => pts.forEach(([x, y]) => { s0 = Math.min(s0, y); n0 = Math.max(n0, y); w0 = Math.min(w0, x); e0 = Math.max(e0, x); }));
    if (n0 - s0 > 1.2 || e0 - w0 > 1.2) { S.roadCheck = { status: 'big' }; return; }
    const pad = 0.03, bb = [s0 - pad, w0 - pad, n0 + pad, e0 + pad], key = bb.map((v) => v.toFixed(2)).join(',');
    busy(true, 'Checking road crossings…');
    try {
      let osm = roadCache.get(key);
      if (!osm) { osm = await window.Athar.roads.fetchRoads(bb); roadCache.set(key, osm); }
      if (seq !== roadSeq || S.route !== r) return;
      const res = window.Athar.roads.fixCrossings(r.parts, r.times, osm, geo);
      if (res.fixes.length) { r.parts = res.parts; r.times = res.times; }
      r.roadFixes = keepOld.concat(res.fixes);
      S.roadCheck = { status: 'ok', unresolved: res.unresolved };
      if (res.fixes.length) {
        const add = res.fixes.reduce((t, f) => t + f.addedM, 0), round = res.fixes.some((f) => f.via === 'roundabout');
        toast(`${res.fixes.length === 1 ? 'The route crosses a road' : res.fixes.length + ' road crossings'}: a car can't go straight over, so it now goes ${round ? 'round the roundabout' : 'round at the junction'} and back (+${kmRoad(add)}).`, 6000);
      }
    } catch (err) {
      if (seq === roadSeq) { r.roadFixes = keepOld; S.roadCheck = { status: 'error', msg: err.message }; }
    } finally { busy(false); }
  }
  async function roadsThenCheck() {
    const r = S.route;
    await legalizeRoads();
    if (S.route !== r) return;
    drawRouteBase();
    runCheck();
  }
  function routeFromField(zig) {
    if (!S.field) { if (!S.fields.length) { setTool('field'); toast('Add a test field first: tap the map where it should go.', 4500); return; } S.af = S.fields.length - 1; }
    const cs = fieldCorners(), a = geo.toUTM([cs.A.lng, cs.A.lat]), c = geo.toUTM([cs.C.lng, cs.C.lat]);
    const inset = 0.06, n = 6, pts = [];
    const len_ = Math.hypot(c[0] - a[0], c[1] - a[1]), nx = -(c[1] - a[1]) / len_, ny = (c[0] - a[0]) / len_;
    for (let i = 0; i <= n; i++) {
      const t = inset + (1 - 2 * inset) * i / n;
      const off = zig && i > 0 && i < n ? (i % 2 ? 1 : -1) * Math.min(S.field.w, S.field.h) * 0.07 : 0;
      const p = geo.toLonLat([a[0] + (c[0] - a[0]) * t + nx * off, a[1] + (c[1] - a[1]) * t + ny * off]);
      pts.push([+p[0].toFixed(7), +p[1].toFixed(7)]);
    }
    select(null);
    setRoute({ name: zig ? 'Zigzag A → C' : 'Diagonal A → C', format: 'drawn', parts: [pts], times: [pts.map(() => null)] }, true);
    S.routeEdit = true; renderEdit();
    fitTo(fieldBounds().pad(0.08));
  }
  function line(ll, opt) { return L.polyline(ll, Object.assign({ interactive: false, lineCap: 'round', lineJoin: 'round' }, opt)); }
  const LL = (pts) => pts.map((q) => [q[1], q[0]]);
  function drawRouteBase() {
    routeLayer.clearLayers(); detourLayer.clearLayers(); chipLayer.clearLayers();
    if (!S.route) return;
    const a = S.analysis;
    const athar = a && S.athar && a.stretches.some((s) => s.status === 'suggested');
    const origSel = !athar || S.option === 'orig';
    // original route
    for (const pts of S.route.parts) {
      const ll = LL(pts);
      const l1 = line(ll, { color: '#3a3a3c', weight: origSel ? 9 : 7, opacity: origSel ? 0.75 : 0.35, interactive: !!athar });
      const l2 = line(ll, { color: origSel ? '#ffffff' : '#d1d1d6', weight: origSel ? 4.5 : 3, opacity: origSel ? 1 : 0.85, interactive: !!athar });
      [l1, l2].forEach((l) => { if (athar) l.on('click', (e) => { L.DomEvent.stop(e); chooseOption('orig'); }); l.addTo(routeLayer); });
    }
    if (a) {
      for (const p of a.parts) {
        p.redOff.forEach((l) => line(LL(l), { color: C.red, weight: origSel ? 7 : 5, opacity: origSel ? 1 : 0.7, interactive: true })
          .bindTooltip(() => tipCard(thumb(test() ? 'shrub' : 'habitat'), `Inside ${test() ? 'a test area' : 'Critical Habitat'}`, 'The original route crosses here.'), { sticky: true, className: 'tip' }).addTo(routeLayer));
        p.redOn.forEach((l) => line(LL(l), { color: C.red, weight: 6, dashArray: '8 7', interactive: true }).bindTooltip('On existing track: low added impact', { sticky: true }).addTo(routeLayer));
        p.nogo.forEach((l) => line(LL(l), { color: C.purple, weight: 7 }).addTo(routeLayer));
      }
    }
    if (athar) {
      // Athar route: original + every detour not rejected. Pending detours carry a white dashed centre until accepted.
      S.athar.parts.forEach((pts) => {
        const ll = LL(pts);
        const sel = S.option === 'athar';
        const l1 = line(ll, { color: C.routeDark, weight: sel ? 10 : 7, opacity: sel ? 0.9 : 0.35, interactive: true });
        const l2 = line(ll, { color: C.route, weight: sel ? 6.5 : 4.5, opacity: sel ? 1 : 0.55, interactive: true });
        [l1, l2].forEach((l) => l.on('click', (e) => { L.DomEvent.stop(e); chooseOption('athar'); }).addTo(detourLayer));
      });
      for (const st of a.stretches) {
        if (st.status !== 'suggested') continue;
        const dec = S.decisions[st.id];
        const ll = LL(st.detourLL);
        if (dec === 'rejected') line(ll, { color: '#636366', weight: 3, dashArray: '2 7', opacity: 0.9 }).addTo(detourLayer);
        else if (!dec) line(ll, { color: '#ffffff', weight: 2, dashArray: '6 8', opacity: 0.95 }).addTo(detourLayer);
      }
      if (S.option === 'orig') { routeLayer.eachLayer((l) => l.bringToFront && l.bringToFront()); }
      drawBubbles(); drawChips();
    }
    if (S.route && S.route.roadFixes) for (const f of S.route.roadFixes) {
      line(LL(f.cut), { color: C.red, weight: 3, dashArray: '3 6', opacity: 0.9 }).addTo(routeLayer);
      const mid = f.cut[Math.floor(f.cut.length / 2)];
      L.marker([mid[1], mid[0]], { zIndexOffset: 1100, icon: L.divIcon({ className: 'dchip-wrap', html: `<div class="dchip road" title="Road crossing">${icon('car')}</div>` }) })
        .bindTooltip(`<b>${esc(f.road)}</b><br>A car can't cross here in a straight line. The route goes ${f.via === 'roundabout' ? 'round the roundabout' : f.via === 'junction' ? 'round at the junction' : 'along the road'} and back on the other side (+${kmRoad(f.addedM)}).`, { className: 'tip', direction: 'top' }).addTo(chipLayer);
    }
    if (S.route) {
      const first = S.route.parts[0][0], lastP = S.route.parts[S.route.parts.length - 1], last = lastP[lastP.length - 1];
      L.circleMarker([first[1], first[0]], { radius: 8, color: '#fff', weight: 3, fillColor: '#1f9254', fillOpacity: 1, interactive: true }).bindTooltip('Start').addTo(routeLayer);
      L.circleMarker([last[1], last[0]], { radius: 8, color: '#fff', weight: 3, fillColor: '#c8323a', fillOpacity: 1, interactive: true }).bindTooltip('End').addTo(routeLayer);
    }
  }
  function chooseOption(o) { S.option = o; S.liveChoice = o === 'orig' ? 'original' : 'revised'; drawRouteBase(); if (S.view === 'route') renderRouteView(); scene3d(); }
  function midOf(pts, frac) {
    const u = pts.map((p) => geo.toUTM(p)), cum = geo.cumulative(u), d = cum[cum.length - 1] * (frac === undefined ? 0.5 : frac);
    const p = geo.toLonLat(geo.pointAt(u, cum, d)); return [p[1], p[0]];
  }
  function drawBubbles() {
    const a = S.analysis, sug = a.stretches.filter((s) => s.status === 'suggested' && S.decisions[s.id] !== 'rejected');
    if (!sug.length) return;
    const big = sug.slice().sort((p, q) => (q.insideBefore - q.insideAfter) - (p.insideBefore - p.insideAfter))[0];
    const t = a.totals, at = S.athar.after;
    const mk = (ll, cls, htm, o) => L.marker(ll, { zIndexOffset: 900, icon: L.divIcon({ className: 'bubble-wrap', html: `<div class="bubble ${cls}">${htm}</div>` }) }).on('click', () => chooseOption(o)).addTo(chipLayer);
    const far = (() => { const sec = big.sectionLL.map((q) => geo.toUTM(q)); let best = big.detourLL[Math.floor(big.detourLL.length / 2)], bd = -1; for (const q of big.detourLL) { const u = geo.toUTM(q); const d = Math.min(...sec.map((v) => Math.hypot(v[0] - u[0], v[1] - u[1]))); if (d > bd) { bd = d; best = q; } } return [best[1], best[0]]; })();
    mk(far, 'athar' + (S.option === 'athar' ? ' sel' : ''), `${icon('leaf')}${km(at.total)} <small>· ${len(at.length)}</small>`, 'athar');
    const farO = (() => { const det = big.detourLL.map((q) => geo.toUTM(q)); let best = big.sectionLL[Math.floor(big.sectionLL.length / 2)], bd = -1; for (const q of big.sectionLL) { const u = geo.toUTM(q); const d = Math.min(...det.map((v) => Math.hypot(v[0] - u[0], v[1] - u[1]))); if (d > bd) { bd = d; best = q; } } return [best[1], best[0]]; })();
    mk(farO, 'orig below' + (S.option === 'orig' ? ' sel' : ''), `<i></i>${km(t.total)} <small>· ${len(t.length)}</small>`, 'orig');
  }
  function drawChips() {
    for (const st of S.analysis.stretches) {
      const dec = S.decisions[st.id];
      const cls = st.status !== 'suggested' ? 'none' : dec || '';
      const ll = st.status === 'suggested' ? midOf(st.detourLL, 0.3) : midOf(st.sectionLL, 0.5);
      const inner = dec === 'accepted' ? icon('check') : dec === 'rejected' ? icon('x') : st.status !== 'suggested' ? icon('minus') : String(st.id);
      L.marker(ll, { zIndexOffset: 1200, icon: L.divIcon({ className: 'dchip-wrap', html: `<div class="dchip ${cls}" title="Detour ${st.id}">${inner}</div>` }) })
        .on('click', () => openDetourPop(st.id, ll)).addTo(chipLayer);
    }
  }
  function clearAnalysis() {
    S.analysis = null; S.decisions = {}; S.revised = null; S.athar = null; S.allAfter = null; S.focus = null;
    map.closePopup();
    drawRouteBase();
    if (S.view !== 'home' && S.view !== 'trip') showView('home');
    else if (S.view === 'home') renderHome();
  }

  let checkSeq = 0, checkT = null;
  function runCheckSoon() { clearTimeout(checkT); checkT = setTimeout(runCheck, 250); }
  async function runCheck() {
    if (!S.route) return;
    const seq = ++checkSeq;
    busy(true, 'Checking route…');
    try {
      const a = await rpc('analyse', { parts: S.route.parts });
      if (seq !== checkSeq) return;
      const keep = S.decisions;
      S.analysis = a; S.decisions = {};
      // keep decisions for detours that are identical after a re-check (same stretch, same detour)
      if (S._lastStretches) for (const st of a.stretches) { const o = S._lastStretches.find((x) => x.id === st.id && JSON.stringify(x.detourLL) === JSON.stringify(st.detourLL)); if (o && keep[st.id]) S.decisions[st.id] = keep[st.id]; }
      S._lastStretches = a.stretches;
      if (S._restoreDecisions) { const want = S._restoreDecisions; S._restoreDecisions = null; for (const st of a.stretches) if (st.status === 'suggested' && want[st.id]) S.decisions[st.id] = want[st.id]; }
      const allIds = a.stretches.filter((s) => s.status === 'suggested').map((s) => s.id);
      S.allAfter = allIds.length ? (await rpc('revise', { accepted: allIds })).after : null;
      if (seq !== checkSeq) return;
      S.option = allIds.length ? 'athar' : 'orig';
      S.liveChoice = allIds.length ? 'revised' : 'original';
      await updateRevised();
      if (seq !== checkSeq) return;
      showView('route');
      scene3d();
      saveCurrent();
    } catch (err) {
      showError('The check failed: ' + err.message);
    } finally { busy(false); }
  }
  function saveCurrent() {
    const r = S.route; if (!r || !S.analysis) return;
    const t = S.analysis.totals;
    const entry = { id: r.saveId, name: r.name || 'Route', mode: S.mode, date: Date.now(), length: t.length, inside: t.total,
      route: { name: r.name, file: r.file, format: r.format, parts: r.parts, times: r.times, roadFixes: r.roadFixes || [] },
      fields: test() ? S.fields : [], layers: S.layers[S.mode], decisions: S.decisions };
    const list = loadSaved().filter((e) => e.id !== entry.id);
    list.unshift(entry);
    if (!storeSaved(list) && list.length > 1) storeSaved(list.slice(0, Math.ceil(list.length / 2))); // storage full: keep the newer half
    if (S.view === 'home') renderHome();
  }
  async function openSaved(id) {
    const e = loadSaved().find((x) => x.id === id); if (!e) return;
    if (S.live) { toast('Stop the trip before opening a saved route.'); return; }
    clearRoute();
    if (e.mode !== S.mode) await setMode(e.mode);
    S.layers[e.mode] = JSON.parse(JSON.stringify(e.layers));
    if (!S.layers[e.mode].dunes) S.layers[e.mode].dunes = [];
    if (e.mode === 'walking') { S.fields = JSON.parse(JSON.stringify(e.fields || [])); S.af = -1; S.fieldEdit = false; }
    renderField(); renderLayers(); scene3d();
    await pushLayers(); // the engine must have this route's shapes before it checks the route
    S._restoreDecisions = e.decisions || {};
    setRoute(Object.assign(JSON.parse(JSON.stringify(e.route)), { saveId: e.id }));
  }
  function deleteSaved(id) { storeSaved(loadSaved().filter((x) => x.id !== id)); renderHome(); }
  async function updateRevised() {
    if (!S.analysis) return;
    const accepted = Object.keys(S.decisions).filter((k) => S.decisions[k] === 'accepted').map(Number);
    const notRejected = S.analysis.stretches.filter((s) => s.status === 'suggested' && S.decisions[s.id] !== 'rejected').map((s) => s.id);
    S.revised = await rpc('revise', { accepted });
    S.revised.accepted = accepted;
    S.athar = notRejected.length ? await rpc('revise', { accepted: notRejected }) : { parts: S.route.parts, after: S.analysis.totals };
    drawRouteBase();
  }
  async function decide(id, d) {
    S.decisions[id] = S.decisions[id] === d ? undefined : d;
    if (!S.decisions[id]) delete S.decisions[id];
    await updateRevised();
    if (S.view === 'route') renderRouteView(id);
    if (S.view === 'export') renderExport();
    if (popId === id) openDetourPop(id);
    if ($('modal').open && review.id === id) renderReviewInfo();
    scene3d();
    saveCurrent();
  }
  async function decideAll(d) {
    S.analysis.stretches.filter((s) => s.status === 'suggested').forEach((s) => { if (d) S.decisions[s.id] = d; else delete S.decisions[s.id]; });
    await updateRevised();
    renderRouteView(); scene3d();
  }

  // ------------------------------------------------------------------ sunset and fuel range (section 6, optional extras)
  function sunsetAt(date, lat, lon) {
    const rad = Math.PI / 180, J2000 = 2451545;
    const d = date.valueOf() / 86400000 + 2440587.5 - J2000;
    const lw = -lon * rad, phi = lat * rad;
    const n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
    const ds = 0.0009 + lw / (2 * Math.PI) + n;
    const M = rad * (357.5291 + 0.98560028 * ds);
    const Cc = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    const Lsun = M + Cc + rad * 102.9372 + Math.PI;
    const dec = Math.asin(Math.sin(rad * 23.4397) * Math.sin(Lsun));
    const cosW = (Math.sin(rad * -0.833) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
    if (cosW < -1 || cosW > 1) return null;
    const a = 0.0009 + (Math.acos(cosW) + lw) / (2 * Math.PI) + n;
    const Jset = J2000 + a + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * Lsun);
    return new Date((Jset - 2440587.5) * 86400000);
  }
  function tripChecks() {
    if (!S.route || !S.analysis) return { notes: [], text: '' };
    const st = S.settings.dhafra;
    const useRev = S.revised && S.revised.accepted.length;
    const parts = useRev ? S.revised.parts : S.route.parts;
    const lengthM = useRev ? S.revised.after.length : S.analysis.totals.length;
    const which = useRev ? 'revised route' : 'route';
    const hours = lengthM / 1000 / st.speed;
    const notes = [];
    let text = `Driving time for the ${which}: about ${hours < 1 ? Math.round(hours * 60) + ' min' : hours.toFixed(1) + ' h'} at ${st.speed} km/h (estimate).`;
    if (st.start) {
      const start = new Date();
      const [hh, mm] = st.start.split(':').map(Number);
      start.setHours(hh, mm, 0, 0);
      const finish = new Date(start.valueOf() + hours * 3600000);
      const lastPart = parts[parts.length - 1], end = lastPart[lastPart.length - 1];
      const sunset = sunsetAt(start, end[1], end[0]);
      const hm = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      text += ` Start ${hm(start)}, finish about ${hm(finish)}${sunset ? `; sunset at the end point about ${hm(sunset)}` : ''}.`;
      if (sunset && start >= sunset) notes.push(['sun', `<b>Starts after sunset</b> (${hm(sunset)}): the whole trip would be in the dark.`]);
      else if (sunset && finish > sunset) notes.push(['sun', `<b>Likely to finish after dark.</b> At ${st.speed} km/h the ${which} probably ends about ${Math.round((finish - sunset) / 60000)} min after sunset (${hm(sunset)}). Start earlier or shorten the trip.`]);
    } else text += ' Add a planned start time in Trip settings to check it against sunset.';
    if (st.fuelAvail !== '' && Number(st.fuelAvail) > 0) {
      const need = lengthM / 1000 * st.fuel / 100, usable = Number(st.fuelAvail) * 0.75;
      if (need > usable) notes.push(['fuel', `<b>Fuel range:</b> the ${which} needs about ${need.toFixed(1)} L at ${st.fuel} L/100 km (estimate), more than the ${usable.toFixed(1)} L available after a 25% reserve.`]);
      else text += ` Fuel: about ${need.toFixed(1)} L needed (estimate); ${usable.toFixed(1)} L usable after a 25% reserve.`;
    }
    return { notes, text };
  }

  // ------------------------------------------------------------------ Test area guards (Update 6, unchanged)
  const ringsUTM = (f) => {
    const gm = f && f.geometry; if (!gm) return [];
    const polys = gm.type === 'Polygon' ? [gm.coordinates] : gm.type === 'MultiPolygon' ? gm.coordinates : [];
    return polys.map((p) => p[0].map((c) => geo.toUTM(c)));
  };
  const areaName = (f, i) => (f.properties && f.properties.name) || `Test area ${i + 1}`;
  const fmtAcross = (m) => (m < 10 ? m.toFixed(1) : String(Math.round(m)));
  const fmtFar = (m) => (m >= 10000 ? Math.round(m / 1000) : (m / 1000).toFixed(1)) + ' km';
  function walkingGuards(t) {
    const out = [], W = S.layers.walking, margin = FIXED.walking.planMargin;
    const parts = S.route.parts, lastPart = parts[parts.length - 1];
    const ends = [['Start', parts[0][0]], ['End', lastPart[lastPart.length - 1]]];
    const sets = [['test area', W.testAreas || []], ['no-go area', (W.nogo || []).concat(W.dunes || [])]].filter(([, fs]) => fs.length).map(([k, fs]) => [k, geo.polySetFromFeatures(fs)]);
    const near = ends.map(([label, p]) => {
      const xy = geo.toUTM(p);
      for (const [kind, set] of sets) { const r = geo.distanceToPolys(xy[0], xy[1], set, margin); if (r.inside !== null || r.dist <= margin) return { label, kind }; }
      return null;
    }).filter(Boolean);
    if (near.length === 2 && near[0].kind === near[1].kind) out.push(`Start and end are within ${margin} m of a ${near[0].kind}: detours can't keep ${margin} m clear there. Move the points further away.`);
    else near.forEach((n) => out.push(`${n.label} is within ${margin} m of a ${n.kind}: detours can't keep ${margin} m clear there. Move the point further away.`));
    (W.testAreas || []).forEach((f, i) => {
      const rings = ringsUTM(f); if (!rings.length) return;
      const w = Math.min(...rings.map((r) => geo.minWidth(r)));
      if (w < 15) out.push(`${areaName(f, i)} is only ${fmtAcross(w)} m across: phone GPS error is 5–10 m, so alerts will be unreliable. Draw areas at least 20–30 m across.`);
    });
    if (t.length < 100) out.push(`Route is very short for a walking test (${Math.round(t.length)} m). Aim for 400–500 m.`);
    return out;
  }
  function accidentalAreas(feats) {
    const info = feats.map((f, i) => {
      const hull = geo.convexHull(ringsUTM(f).flat());
      const xs = hull.map((p) => p[0]), ys = hull.map((p) => p[1]);
      return { i, name: areaName(f, i), hull, ring: hull.concat(hull.slice(0, 1)), bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], across: geo.diameter(hull) };
    }).filter((a) => a.hull.length);
    const gap = (a, b) => Math.hypot(Math.max(0, b.bb[0] - a.bb[2], a.bb[0] - b.bb[2]), Math.max(0, b.bb[1] - a.bb[3], a.bb[1] - b.bb[3]));
    const dist = (a, b) => (a.hull.length < 3 || b.hull.length < 3 ? Math.min(...a.hull.map((p) => Math.min(...b.hull.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))))) : geo.ringDistance(a.ring, b.ring));
    const within = (a, b, d) => gap(a, b) <= d && (Math.hypot(a.hull[0][0] - b.hull[0][0], a.hull[0][1] - b.hull[0][1]) <= d || dist(a, b) <= d);
    const nearest = (a, others) => { let best = Infinity; for (const o of others.map((o) => [gap(a, o), o]).sort((p, q) => p[0] - q[0])) { if (o[0] >= best) break; best = Math.min(best, dist(a, o[1])); } return best; };
    const big = info.filter((a) => a.across > 1000), rest = info.filter((a) => a.across <= 1000); void big;
    const up = rest.map((_, j) => j), find = (j) => (up[j] === j ? j : (up[j] = find(up[j])));
    for (let u = 0; u < rest.length; u++) for (let v = u + 1; v < rest.length; v++) if (find(u) !== find(v) && within(rest[u], rest[v], 5000)) up[find(u)] = find(v);
    const size = new Map(); rest.forEach((_, j) => size.set(find(j), (size.get(find(j)) || 0) + 1));
    const top = Math.max(0, ...size.values()), tops = [...size].filter(([, n]) => n === top).map(([r]) => r);
    const main = tops.length === 1 ? rest.filter((_, j) => find(j) === tops[0]) : null;
    const flags = [];
    for (const a of info) {
      const isBig = a.across > 1000, outside = main && !main.includes(a);
      if (!isBig && !outside) continue;
      const far = nearest(a, (main || rest).filter((m) => m !== a));
      const why = [];
      if (isBig) why.push(`${(a.across / 1000).toFixed(1)} km across`);
      if (far > 5000 && far < Infinity) why.push(`${fmtFar(far)} from the others`);
      if (why.length) flags.push({ i: a.i, name: a.name, text: why.join(' and ') });
    }
    return flags.sort((p, q) => p.i - q.i);
  }
  function dropAccidental() {
    const L_ = S.layers.walking, flags = accidentalAreas(L_.testAreas || []);
    let del;
    if (flags.length > 3) {
      const list = flags.slice(0, 5).map((fl) => `${fl.name} (${fl.text})`).join('; ') + (flags.length > 5 ? `; and ${flags.length - 5} more` : '');
      del = confirm(`${flags.length} test areas look accidental (more than 1 km across or more than 5 km from the others): ${list}. Delete all ${flags.length}?`) ? flags.map((fl) => fl.i) : [];
    } else del = flags.filter((fl) => confirm(`${fl.name} looks accidental: it is ${fl.text}. Delete it?`)).map((fl) => fl.i);
    if (del.length) L_.testAreas = L_.testAreas.filter((f, i) => !del.includes(i));
    return del.length;
  }

  // ------------------------------------------------------------------ save / load layers
  async function saveLayers() {
    if (test() && dropAccidental()) layersChanged(true);
    const L_ = S.layers[S.mode];
    const features = [].concat(L_.testAreas || [], L_.nogo, L_.dunes || [], L_.tracks, L_.markers || []);
    const fc = { type: 'FeatureCollection', name: `Athar layers (${test() ? 'test area mode' : 'Al Dhafra'})`,
      athar: { kind: 'athar-layers', mode: S.mode, saved: new Date().toISOString(), fields: test() ? S.fields : undefined, note: test() ? 'Test areas are not real habitat.' : 'User-drawn layers.' }, features };
    download(`athar-layers-${test() ? 'test-areas' : 'al-dhafra'}.geojson`, JSON.stringify(fc, null, 1), 'application/geo+json');
  }
  async function importLayers(data, sourceName) {
    let features = [];
    if (data && data.type === 'FeatureCollection') features = data.features || [];
    else if (data && data.type === 'Feature') features = [data];
    else if (data && data.type && data.coordinates) features = [{ type: 'Feature', properties: {}, geometry: data }];
    else throw new Error('This file is not GeoJSON.');
    const hasTest = features.some((f) => f.properties && f.properties.layer === 'test_area') || (data.athar && data.athar.mode === 'walking');
    if (hasTest && S.mode !== 'walking') {
      if (!confirm('This file contains test areas. Switch to Test field mode to load it?')) return;
      await setMode('walking');
      if (S.mode !== 'walking') return;
    }
    const L_ = S.layers[S.mode];
    const existing = (L_.testAreas || []).length + L_.nogo.length + L_.tracks.length + (L_.dunes || []).length;
    if (existing && !confirm(`Replace the ${existing} shape(s) you have now with the ones in ${sourceName}?`)) return;
    const next = { testAreas: [], nogo: [], tracks: [], markers: [], dunes: [] };
    let skipped = 0;
    for (const f of features) {
      const g = f && f.geometry;
      if (!g) { skipped++; continue; }
      const props = Object.assign({}, f.properties || {});
      const layer = props.layer;
      if (/Polygon/.test(g.type)) {
        if (layer === 'dune') next.dunes.push({ type: 'Feature', properties: props, geometry: g });
        else if (layer === 'nogo' || (S.mode === 'dhafra' && layer !== 'test_area')) { props.layer = 'nogo'; next.nogo.push({ type: 'Feature', properties: props, geometry: g }); }
        else if (S.mode === 'walking') { props.layer = 'test_area'; next.testAreas.push({ type: 'Feature', properties: props, geometry: g }); }
        else skipped++;
      } else if (/LineString/.test(g.type)) { props.layer = 'track'; next.tracks.push({ type: 'Feature', properties: props, geometry: g }); }
      else if (g.type === 'Point' && S.mode === 'walking') next.markers.push({ type: 'Feature', properties: props, geometry: g });
      else skipped++;
    }
    if (S.mode === 'walking') { L_.testAreas = next.testAreas; L_.markers = next.markers; }
    L_.nogo = next.nogo; L_.tracks = next.tracks; L_.dunes = next.dunes;
    if (S.mode === 'walking') dropAccidental();
    // a file saved from a test field brings its field back; otherwise the field moves to fit the shapes
    const all = [].concat(L_.testAreas || [], L_.nogo, L_.dunes, L_.tracks);
    if (test()) {
      if (data.athar && Array.isArray(data.athar.fields) && data.athar.fields.length) S.fields = data.athar.fields.map((F, i) => Object.assign({ rot: 0, id: Date.now() + i }, F));
      else if (data.athar && data.athar.field && Array.isArray(data.athar.field.c)) S.fields = [Object.assign({ rot: 0, id: Date.now() }, data.athar.field)];
      else if (all.length && window.turf) {
        const bb = turf.bbox({ type: 'FeatureCollection', features: all }), c = [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2];
        const a = geo.toUTM([bb[0], bb[1]]), b = geo.toUTM([bb[2], bb[3]]);
        S.fields = [{ id: Date.now(), rot: 0, c: [+c[0].toFixed(6), +c[1].toFixed(6)], w: Math.min(2000, Math.max(300, Math.round((b[0] - a[0]) * 1.4 + 120))), h: Math.min(2000, Math.max(300, Math.round((b[1] - a[1]) * 1.4 + 120))) }]; S.af = 0;
      }
      renderField();
    }
    select(null); layersChanged(true);
    const bnd = L.featureGroup(drawnLayer.getLayers()).getBounds();
    if (bnd.isValid()) fitTo(bnd.pad(0.3));
    if (skipped) toast(`${skipped} feature(s) in the file were not used (unsupported type for this mode).`, 5000);
  }
  $('layersFile').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try { await importLayers(JSON.parse(await file.text()), file.name); }
    catch (err) { showError('Could not load that file: ' + err.message); }
  });
  async function loadExample() {
    try { const r = await fetch('data/test_areas/example_test_areas.geojson'); await importLayers(await r.json(), 'the example file'); }
    catch (err) { showError('Could not load the example: ' + err.message); }
  }
  async function clearLayers() {
    if (!confirm('Delete all shapes you drew in this mode?')) return;
    const L_ = S.layers[S.mode];
    L_.nogo = []; L_.tracks = []; L_.dunes = []; if (test()) { L_.testAreas = []; L_.markers = []; }
    select(null); layersChanged(true);
  }

  // ------------------------------------------------------------------ sheet views
  function showView(v) {
    S.view = v;
    $('backBtn').hidden = !(v === 'start' || v === 'export' || (v === 'route' && false));
    if (v === 'home') renderHome();
    if (v === 'route') renderRouteView();
    if (v === 'start') renderStart();
    if (v === 'export') renderExport();
    if (v === 'trip') renderTrip();
    renderPalette();
    if (!isDesk()) setDetent(v === 'start' || v === 'export' ? 1 : 0);
    $('sheetBody').scrollTop = 0;
  }
  $('backBtn').addEventListener('click', () => showView(S.analysis ? 'route' : 'home'));

  function layerRows() {
    const L_ = S.layers[S.mode];
    const rows = [];
    if (test()) {
            rows.push(['shrub', 'Shrubs (test areas)', L_.testAreas.length]);
    } else rows.push(['habitat', 'EAD Critical Habitat', S.habitatData ? S.habitatData.features.length + ' patches' : '…']);
    rows.push(['fence', 'No-go areas', L_.nogo.length], ['dune', 'Impassable dunes', (L_.dunes || []).length]);
    const team = S.mode === 'dhafra' ? S.teamTracks.length : 0;
    rows.push(['track', 'Existing tracks', L_.tracks.length + team]);
    return '<div class="layers">' + rows.map(([t, n, c]) => `<div class="lyr ${c === 0 ? 'empty' : ''}"><span class="art">${art(t, 'square')}</span><span class="grow">${n}</span><span class="n">${c}</span></div>`).join('') + '</div>';
  }
  function settingsHtml() {
    const st = S.settings[S.mode];
    return `<details class="more" id="setBox"><summary>${icon('settings-2')} Trip settings ${icon('chevron-down')}</summary><div>
      <label class="field">Average speed (km/h)<input type="number" id="setSpeed" min="1" max="150" step="0.5" value="${st.speed}"></label>
      <label class="field">Fuel use (L/100 km), estimate<input type="number" id="setFuel" min="1" max="100" step="0.5" value="${st.fuel}"></label>
      <label class="field">Fuel price (AED/L, optional)<input type="number" id="setPrice" min="0" max="20" step="0.01" placeholder="leave empty" value="${st.price}"></label>
      <label class="field">Existing-track corridor (m each side)<input type="number" id="setTrackWidth" min="0" max="100" step="1" value="${st.trackWidth}"></label>
      ${test() ? '' : `<label class="field">Planned start time (today)<input type="time" id="setStart" value="${st.start || ''}"></label>
      <label class="field">Fuel available (L, optional)<input type="number" id="setFuelAvail" min="0" max="2000" step="1" placeholder="leave empty" value="${st.fuelAvail}"></label>`}
      <p class="small">${fixedText()}</p></div></details>`;
  }
  function fixedText() {
    const f = FIXED[S.mode];
    return `Fixed engine settings (${test() ? 'walking test' : 'Al Dhafra'}): cell ${f.cell} m, habitat cost ${f.habitatCost}×, corridor ${f.corridor} m, max extra ${f.maxExtra} m, merge gap ${f.mergeGap} m, margin ${f.margin} m. ` +
      (f.planMargin ? `Detours keep ${f.planMargin} m clear of test areas and no-go areas. ` : '') +
      `Live: warning ${f.warnDist} m${f.planMargin ? ' (distance only)' : ' (when heading toward)'}, off-route ${f.offRouteDist} m for ${f.offRouteTime} s, GPS accuracy limit ${f.accuracyLimit} m, cooldown ${f.cooldown} s, arrival ${f.arrivalDist} m` +
      (f.confirm ? `; warnings and inside alerts need ${f.confirm} readings in a row.` : '.');
  }
  function bindSettings() {
    const ids = ['setSpeed', 'setFuel', 'setPrice', 'setStart', 'setFuelAvail'];
    ids.forEach((id) => { const el = $(id); if (el) el.addEventListener('change', () => {
      const st = S.settings[S.mode];
      st.speed = Math.max(0.5, Number($('setSpeed').value) || st.speed);
      st.fuel = Math.max(0.1, Number($('setFuel').value) || st.fuel);
      st.price = $('setPrice').value === '' ? '' : Math.max(0, Number($('setPrice').value));
      if ($('setStart')) st.start = $('setStart').value || '';
      if ($('setFuelAvail')) st.fuelAvail = $('setFuelAvail').value === '' ? '' : Math.max(0, Number($('setFuelAvail').value));
      persist();
    }); });
    $('setTrackWidth').addEventListener('change', async () => { S.settings[S.mode].trackWidth = Math.max(0, Number($('setTrackWidth').value) || 0); persist(); await pushLayers(); if (S.route) runCheck(); });
  }

  function renderHome() {
    $('sheetTitle').textContent = test() ? 'Test field' : 'Plan a trip';
    const t = test();
    let h = `<p class="lede">${t ? 'Practise the whole flow near you. Start by adding a test field (Field in the palette). Shapes you place are <b>test areas, not real habitat</b>. Walking settings are used.' : 'Check an off-road route against <b>EAD Critical Habitat</b> (amber) around Asab, then get short detours that rejoin your route.'}</p>`;
    h += '<div class="actions">';
    if (S.route) h += `<button type="button" class="act primary" data-a="results"><span class="ico">${icon('route')}</span><span><b>See route results</b><small>${esc(S.route.name)}</small></span></button>`;
    else h += `<button type="button" class="act primary" data-a="upload"><span class="ico">${icon('file-up')}</span><span><b>Upload route</b><small>GPX or KML file</small></span></button>`;
    h += `<button type="button" class="act" data-a="draw"><span class="ico">${icon('spline')}</span><span><b>Draw route</b><small>Tap points, any direction</small></span></button>`;
    if (t) h += `<button type="button" class="act" data-a="diag"><span class="ico">${icon('flag-triangle-right')}</span><span><b>Route A → C</b><small>Corner to corner; drag to bend</small></span></button>` +
      `<button type="button" class="act" data-a="zig"><span class="ico">${icon('route')}</span><span><b>Zigzag A → C</b><small>A route that weaves</small></span></button>`;
    if (S.route) h += `<button type="button" class="act" data-a="upload"><span class="ico">${icon('file-up')}</span><span><b>Upload another</b><small>GPX or KML file</small></span></button>`;
    if (S.route && S.route.parts.every((p) => p.length <= 300)) h += `<button type="button" class="act" data-a="edit"><span class="ico">${icon('pencil-line')}</span><span><b>${S.routeEdit ? 'Stop editing' : 'Edit route'}</b><small>Drag points to reshape</small></span></button>`;
    h += '</div>';
    const saved = loadSaved().filter((e) => e.mode === S.mode);
    if (saved.length) {
      const when = (d) => new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      const dist = (m) => (m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m');
      h += `<div class="sec">Saved routes</div><div class="layers">` + saved.map((e) => `<div class="lyr"><span class="art">${icon('route')}</span><button type="button" class="grow saved-open" data-so="${esc(e.id)}" style="all:unset;flex:1;cursor:pointer;min-width:0">${esc(e.name)}<small class="small" style="display:block">${when(e.date)} · ${dist(e.length)} · ${dist(e.inside)} inside${e.fields && e.fields.length ? ` · ${e.fields.length} field${e.fields.length > 1 ? 's' : ''}` : ''}</small></button><button type="button" class="icon-btn" data-so2="${esc(e.id)}" aria-label="Open ${esc(e.name)}">${icon('chevron-right')}</button><button type="button" class="icon-btn" data-sd="${esc(e.id)}" aria-label="Delete saved route ${esc(e.name)}" style="color:#c8323a">${icon('trash-2')}</button></div>`).join('') + '</div>' +
        '<p class="small" style="margin:6px 2px 0">Every checked route is saved here in this browser, with its fields, shapes and detour choices. Tap one to open it.</p>';
    }
    h += `<div class="sec">On the map<span class="grow"></span><button type="button" data-a="save">${icon('save', 'ic')}</button><button type="button" data-a="load">Load</button>${t ? '<button type="button" data-a="example">Example</button>' : ''}<button type="button" data-a="clear" style="color:#c8323a">Clear</button></div>`;
    h += layerRows();
    h += `<p class="small" style="margin:8px 2px 0">${t ? 'Drag Shrubs, No-go or Dunes from the palette onto the field, or tap a tool and then tap the map. Tap a shape to move, resize, rotate, change or delete it.' : 'Tap No-go, Dunes or Track in the palette, then tap the map. Tap a shape to edit it.'}</p>`;
    if (t) {
      h += `<div class="sec">Test fields<span class="grow"></span><button type="button" data-a="addfield">${icon('plus', 'ic')}</button></div>`;
      if (!S.fields.length) h += '<p class="small" style="margin:0 2px">No test field yet. Tap <b>Field</b> in the palette, then tap the map (or tap + to add one in the middle of the map). You can add several.</p>';
      else h += '<div class="layers">' + S.fields.map((F, i) => `<div class="lyr"><span class="art">${art('field', 'square-dashed')}</span><span class="grow">Field ${i + 1}<small class="small" style="display:block">${(F.w / 1000).toFixed(2)} × ${(F.h / 1000).toFixed(2)} km · ${Math.round(F.rot || 0)}°</small></span><button type="button" class="icon-btn" data-fe="${i}" aria-label="Move, rotate or resize field ${i + 1}">${icon('pencil-line')}</button><button type="button" class="icon-btn" data-fd="${i}" aria-label="Delete field ${i + 1}" style="color:#c8323a">${icon('trash-2')}</button></div>`).join('') + '</div>';
      h += '<p class="small" style="margin:6px 2px">Reloading the page removes the test fields, so each person starts with an empty map. Checked routes stay under Saved routes.</p>';
    }
    h += settingsHtml();
    h += `<p class="small" style="margin-top:14px">${t ? 'Site rules: areas at least 20–30 m across and 60 m apart; start and end at least 30 m from every area.' : esc(EAD_CREDIT)}</p>`;
    $('sheetBody').innerHTML = h;
    bindSettings();
    const on = (a, fn) => { const b = $('sheetBody').querySelector(`[data-a=${a}]`); if (b) b.addEventListener('click', fn); };
    on('upload', () => $('routeFile').click());
    on('draw', () => setTool('route'));
    $('sheetBody').querySelectorAll('[data-so],[data-so2]').forEach((b) => b.addEventListener('click', () => openSaved(b.dataset.so || b.dataset.so2)));
    $('sheetBody').querySelectorAll('[data-sd]').forEach((b) => b.addEventListener('click', () => deleteSaved(b.dataset.sd)));
    on('diag', () => routeFromField(false));
    on('zig', () => routeFromField(true));
    on('results', () => { if (S.analysis) showView('route'); else runCheck(); });
    on('edit', () => { S.routeEdit = !S.routeEdit; select(null); renderEdit(); renderHome(); if (S.routeEdit) toast('Drag a point to move it. Drag a small dot to add a bend. Right-click a point to remove it.', 5000); });
    on('save', saveLayers); on('load', () => $('layersFile').click()); on('example', loadExample); on('clear', clearLayers);
    on('addfield', () => { const c = map.getCenter(); addField([c.lng, c.lat]); });
    $('sheetBody').querySelectorAll('[data-fe]').forEach((b) => b.addEventListener('click', () => { S.af = Number(b.dataset.fe); openFieldTools('move', true); }));
    $('sheetBody').querySelectorAll('[data-fd]').forEach((b) => b.addEventListener('click', () => deleteField(Number(b.dataset.fd))));
  }

  // route strip: the whole route as one bar, red where it is inside habitat, numbered detours above
  function stripSvg() {
    const a = S.analysis, partLen = a.parts.map((p) => p.length), total = partLen.reduce((x, y) => x + y, 0) || 1;
    const off = partLen.map((_, i) => partLen.slice(0, i).reduce((x, y) => x + y, 0));
    const W = 1000, X = (m) => (m / total) * W;
    let s = `<svg viewBox="0 0 ${W} 44" preserveAspectRatio="none" role="img" aria-label="Route strip: red where the route is inside ${habName()}"><rect x="0" y="26" width="${W}" height="10" rx="5" fill="#d1d1d6"/>`;
    for (const st of a.stretches) {
      const x0 = X(off[st.part] + st.start), x1 = X(off[st.part] + st.end);
      s += `<rect x="${x0}" y="26" width="${Math.max(3, x1 - x0)}" height="10" fill="#e5484d"/>`;
    }
    s += '</svg>';
    // markers as HTML so they stay round
    // markers: greedy rows so close detours do not overlap
    const xs = a.stretches.map((st) => ({ st, x: (off[st.part] + (st.start + st.end) / 2) / total * 100 })).sort((p, q) => p.x - q.x);
    const crowded = xs.some((o, i) => i && o.x - xs[i - 1].x < 7.5), rows = 1;
    xs.forEach((o) => { o.row = 0; });
    let m = '<div style="position:relative;height:0">';
    for (const { st, x, row } of xs) {
      const dec = S.decisions[st.id];
      const bg = st.status !== 'suggested' ? '#48484a' : dec === 'accepted' ? C.route : dec === 'rejected' ? '#8e8e93' : C.cyan;
      m += `<button type="button" data-focus="${st.id}" aria-label="Detour ${st.id}" style="position:absolute;left:calc(${x}% - ${crowded ? 7 : 11}px);top:${crowded ? 8 - row * 24 : -row * 24}px;width:${crowded ? 14 : 22}px;height:${crowded ? 14 : 22}px;border-radius:50%;border:2px solid #fff;background:${bg};color:#fff;font-size:11px;font-weight:700;display:grid;place-items:center;box-shadow:0 1px 3px rgba(0,0,0,.3);padding:0">${crowded ? '' : st.id}</button>`;
    }
    m += '</div>';
    return `<div class="strip" style="padding-top:${(rows - 1) * 24}px">${m}${s}<div class="cap"><span>Start</span><span class="num">${len(total)}</span><span>End</span></div></div>`;
  }

  // a small picture of one detour: habitat (amber), the original stretch (red), the detour (blue / cyan)
  const habCache = new Map();
  function nearHabitat(bounds) {
    const key = bounds.toBBoxString();
    if (habCache.has(key)) return habCache.get(key);
    let rings = [];
    if (test()) {
      const L_ = S.layers.walking;
      rings = [].concat(L_.testAreas.map((f) => ['h', f]), L_.nogo.map((f) => ['n', f]), (L_.dunes || []).map((f) => ['d', f]));
    } else if (S.habitatData) {
      rings = S.habitatData.features.filter((f) => { const bb = f.bbox || (f.bbox = turf.bbox(f)); return bb[0] <= bounds.getEast() && bb[2] >= bounds.getWest() && bb[1] <= bounds.getNorth() && bb[3] >= bounds.getSouth(); }).map((f) => ['h', f]);
      const L_ = S.layers.dhafra;
      rings = rings.concat(L_.nogo.map((f) => ['n', f]), (L_.dunes || []).map((f) => ['d', f]));
    }
    habCache.set(key, rings);
    if (habCache.size > 80) habCache.delete(habCache.keys().next().value);
    return rings;
  }
  function miniSvg(st, w, h) {
    const pts = st.sectionLL.concat(st.detourLL || []);
    const b = L.latLngBounds(pts.map((q) => [q[1], q[0]])).pad(0.18);
    const sw = geo.toUTM([b.getWest(), b.getSouth()]), ne = geo.toUTM([b.getEast(), b.getNorth()]);
    const spanX = ne[0] - sw[0], spanY = ne[1] - sw[1], sc = Math.min(w / spanX, h / spanY);
    const ox = (w - spanX * sc) / 2, oy = (h - spanY * sc) / 2;
    const P = (ll) => { const u = geo.toUTM(ll); return [(ox + (u[0] - sw[0]) * sc).toFixed(1), (h - oy - (u[1] - sw[1]) * sc).toFixed(1)]; };
    const path = (arr) => 'M' + arr.map((q) => P(q).join(' ')).join('L');
    let s = `<svg class="mini" viewBox="0 0 ${w} ${h}" role="img" aria-label="Detour ${st.id}: original stretch in red, detour in blue">`;
    for (const [t, f] of nearHabitat(b)) {
      const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      const fill = t === 'h' ? 'rgba(245,158,11,.55)' : t === 'n' ? 'rgba(124,58,237,.35)' : 'rgba(165,100,42,.45)';
      const stroke = t === 'h' ? '#b45309' : t === 'n' ? '#7c3aed' : '#7a4513';
      for (const p of polys) s += `<path d="${path(p[0])}Z" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`;
    }
    const dec = S.decisions[st.id];
    s += `<path d="${path(st.sectionLL)}" fill="none" stroke="#3a3a3c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/>`;
    s += `<path d="${path(st.sectionLL)}" fill="none" stroke="#e5484d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (st.detourLL) {
      const col = dec === 'rejected' ? '#8e8e93' : dec === 'accepted' ? C.route : C.cyan;
      s += `<path d="${path(st.detourLL)}" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
      s += `<path d="${path(st.detourLL)}" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" ${dec ? '' : 'stroke-dasharray="7 5"'}/>`;
    }
    const a0 = P(st.sectionLL[0]), a1 = P(st.sectionLL[st.sectionLL.length - 1]);
    s += `<circle cx="${a0[0]}" cy="${a0[1]}" r="4" fill="#fff" stroke="#1d1d1f" stroke-width="2"/><circle cx="${a1[0]}" cy="${a1[1]}" r="4" fill="#fff" stroke="#1d1d1f" stroke-width="2"/></svg>`;
    return s;
  }
  function costLine(extraM) {
    const st = S.settings[S.mode];
    const hours = extraM / 1000 / st.speed, litres = extraM / 1000 * st.fuel / 100;
    if (test()) return `Extra time ${fmtTime(hours)} at ${st.speed} km/h`;
    let s = `Extra time ${fmtTime(hours)} at ${st.speed} km/h · extra fuel ${litres >= 0 ? '+' : '−'}${Math.abs(litres).toFixed(2)} L (estimate)`;
    if (st.price !== '' && st.price !== undefined && !isNaN(Number(st.price)) && Number(st.price) > 0) s += ` (${litres >= 0 ? '+' : '−'}${Math.abs(litres * Number(st.price)).toFixed(2)} AED)`;
    return s;
  }
  function detourCard(st) {
    const dec = S.decisions[st.id];
    if (st.status !== 'suggested') {
      return `<div class="dcard none" data-st="${st.id}">${miniSvg(st, 76, 76)}<div><div class="t"><span class="n">${st.id}</span>No safe detour</div>
        <div class="facts"><span>${fmtM(st.insideBefore + (st.nogoBefore || 0))} ${st.nogoBefore > 0 ? 'no-go and habitat' : 'inside'}</span></div><div class="small">${esc(st.reason || 'no path')}. Route unchanged here.</div></div></div>`;
    }
    const avoided = st.insideBefore - st.insideAfter;
    const ratio = st.sectionLength > 0 && st.detourLength ? st.detourLength / st.sectionLength : 0;
    return `<div class="dcard ${dec || ''}" data-st="${st.id}">${miniSvg(st, 76, 76)}<div>
      <div class="t"><span class="n">${st.id}</span>Detour ${st.id}<span class="tag" title="Untested ground: check terrain">${icon('triangle-alert')}Check terrain</span></div>
      <div class="facts">${avoided > 0.5 ? `<span class="good">${icon('leaf')}−${fmtM(avoided)}</span>` : avoided < -0.5 ? `<span>${icon('leaf')}+${fmtM(-avoided)}</span>` : ''}${st.nogoBefore > 0 ? `<span class="good">${icon('ban')}Leaves no-go</span>` : ''}<span class="cost">${icon('route')}${signed(st.extra)}</span>${st.clearanceAfter !== undefined ? `<span>${icon('move')}${Math.round(st.clearanceAfter)} m clear</span>` : ''}</div>
      ${ratio > 2 ? `<div class="small" style="color:#8a4a05;margin:-2px 0 6px">${ratio.toFixed(1)}× longer than the stretch it replaces: check it carefully.</div>` : ''}
      <div class="yn"><button type="button" class="no ${dec === 'rejected' ? 'on' : ''}" data-d="rejected">${icon('x')}Reject</button><button type="button" class="yes ${dec === 'accepted' ? 'on' : ''}" data-d="accepted">${icon('check')}Accept</button></div>
    </div></div>`;
  }
  function renderRouteView(focusId) {
    const a = S.analysis; if (!a) return;
    $('sheetTitle').textContent = 'Route';
    const t = a.totals, sp = a.spacing, tt = test();
    const sparse = sp.median > SPARSE_M && S.route.format !== 'drawn';
    const approx = sparse ? '≈ ' : '';
    const pct = t.length ? (100 * t.total / t.length).toFixed(1) : '0.0';
    const sug = a.stretches.filter((s) => s.status === 'suggested');
    const acc = sug.filter((s) => S.decisions[s.id] === 'accepted').length, rej = sug.filter((s) => S.decisions[s.id] === 'rejected').length;
    let h = '';
    // options (alternate routes)
    if (sug.length) {
      const at = S.athar.after, best = at.total < t.total;
      const bar = (v) => `<div class="hbar"><i style="width:${Math.min(100, t.total ? v / t.total * 100 : 0)}%"></i></div>`;
      h += '<div class="opts">' +
        `<button type="button" class="opt athar ${S.option === 'athar' ? 'sel' : ''}" data-o="athar"><i></i><div><b>Athar route ${best ? '<em>Least habitat</em>' : ''}</b><div class="sub">${sug.length - rej} detour${sug.length - rej === 1 ? '' : 's'} · ${acc} accepted${sug.length - acc - rej ? ` · ${sug.length - acc - rej} to review` : ''}</div>${bar(at.total)}</div><div class="big"><strong>${km(at.total)}</strong><span>in ${tt ? 'test areas' : 'habitat'} · ${len(at.length)}</span></div></button>` +
        `<button type="button" class="opt orig ${S.option === 'orig' ? 'sel' : ''}" data-o="orig"><i></i><div><b>Original route</b><div class="sub">As uploaded or drawn${(S.route.roadFixes || []).length ? ', road crossings drivable' : ''}</div>${bar(t.total)}</div><div class="big"><strong>${approx}${km(t.total)}</strong><span>in ${tt ? 'test areas' : 'habitat'} · ${len(t.length)}</span></div></button></div>`;
    }
    // headline status
    const noAreas = tt && !(S.layers.walking.testAreas || []).length;
    if (noAreas && t.total === 0 && !t.nogoEntered) h += `<div class="status info">${icon('info')}<div><b>No test areas yet.</b> Drag Shrubs from the palette onto the field.</div></div>`;
    else if (t.total === 0 && !t.nogoEntered && t.outsideCoverage > 1) h += `<div class="status warn">${icon('triangle-alert')}<div><b>No habitat crossed inside the data area</b>, but ${len(t.outsideCoverage)} of the route is outside it and was not checked.</div></div>`;
    else if (t.total === 0 && !t.nogoEntered) h += `<div class="status ok">${icon('circle-check')}<div><b>Checked: no ${tt ? 'test area' : 'habitat'} crossed</b></div></div>`;
    else if (t.total === 0) h += `<div class="status bad">${icon('ban')}<div><b>Route enters a no-go area.</b> No ${tt ? 'test area' : 'habitat'} crossed.</div></div>`;
    else if (!t.tracksLoaded) h += `<div class="status bad">${icon('triangle-alert')}<div><b>${km(t.total)} inside ${habName()}</b> (${pct}% of the route)</div></div>`;
    else h += `<div class="status bad">${icon('triangle-alert')}<div><b>${approx}${km(t.off)} of ${habName()} crossed off existing tracks.</b> ${km(t.total)} inside in total; ${approx}${km(t.on)} on tracks (low added impact).</div></div>`;
    if (a.stretches.length) h += stripSvg();
    // notes
    const notes = [];
    if (tt) walkingGuards(t).forEach((w) => notes.push(['triangle-alert', esc(w)]));
    if (sparse) notes.push(['triangle-alert', `Sparse GPS track: one point every ~${Math.round(sp.median)} m. Crossing figures are approximate, and the on-track/off-track split is unreliable.`]);
    if (t.outsideCoverage > 1) notes.push(['triangle-alert', `${len(t.outsideCoverage)} of this route is outside the area Athar has habitat data for (the Asab demo area). Habitat there is <b>not checked</b>.`]);
    if (t.startsOrEndsInside) notes.push(['triangle-alert', `The route starts or ends inside ${habNameOne()}. No detour can avoid crossing it there; the shortest crossing is suggested.`]);
    if (t.nogoEntered) notes.push(['ban', 'The route enters a no-go area or impassable dunes (purple on the route). A detour around it is suggested where possible.']);
    const rf = S.route.roadFixes || [], rc = S.roadCheck || {};
    if (rf.length) notes.push(['car', `<b>${rf.length === 1 ? 'Road crossing made drivable' : rf.length + ' road crossings made drivable'}</b> (${rf.map((f) => esc(f.road)).join(', ')}). A car can't go straight over, so the route goes ${rf.some((f) => f.via === 'roundabout') ? 'round the roundabout' : 'round at the junction'} and comes back on the other side (+${kmRoad(rf.reduce((x, f) => x + f.addedM, 0))}, dashed red = where it was drawn).`]);
    if (rc.status === 'ok') (rc.unresolved || []).forEach((u) => notes.push(['triangle-alert', `<b>Road crossing not fixed: ${esc(u.road)}.</b> ${esc(u.reason)}. Check how to cross it before driving.`]));
    if (rc.status === 'error') notes.push(['triangle-alert', '<b>Roads not checked.</b> The road map (OpenStreetMap) did not load, so a straight crossing of a major road may still be in the route.']);
    if (rc.status === 'big') notes.push(['triangle-alert', '<b>Roads not checked.</b> The route covers too large an area to load the road map.']);
    if (t.on > 0) notes.push(['info', `<b>On existing track: low added impact.</b> ${approx}${km(t.on)} of the crossings run along existing tracks (dashed red). No detours are suggested there.`]);
    const tc = tt ? { notes: [] } : tripChecks();
    tc.notes.forEach(([ic, txt]) => notes.push([ic === 'sun' ? 'sun' : 'fuel', txt]));
    if (notes.length) h += '<div class="notes">' + notes.map(([ic, txt]) => `<div class="note ${ic === 'info' ? 'info' : ''}">${icon(ic)}<div>${txt}</div></div>`).join('') + '</div>';
    // primary actions
    h += `<div class="row" style="margin:14px 0 4px"><button type="button" class="btn blue" id="goStart">${icon('navigation')}Start</button><button type="button" class="btn" id="goExport">${icon('download')}Export</button></div>`;
    // detours
    if (a.stretches.length) {
      h += `<div class="sec">Detours<span class="grow"></span>${sug.length ? `<button type="button" id="accAll">Accept all</button><button type="button" id="rejAll" style="color:var(--ink3)">Reset</button>` : ''}</div>`;
      if (S.revised && acc) { const r = S.revised.after; h += `<p class="small" style="margin:0 2px 8px">With the ${acc} accepted: ${len(r.length)} (${signed(r.length - t.length)}), ${km(r.total)} inside ${habName()}. ${costLine(r.length - t.length)}.</p>`; }
      h += '<div class="dlist">' + a.stretches.map(detourCard).join('') + '</div>';
      h += `<p class="small" style="margin:10px 2px 0">Why some crossings remain: with ${tt ? 'test areas' : 'habitat'} costing 30× open ground, a detour more than about 30 times longer than the stretch it avoids is not worth it, and every detour is capped at ${FIXED[S.mode].maxExtra} m extra. This is deliberate.</p>`;
    }
    // all figures
    h += `<details class="more"><summary>${icon('list')} All figures ${icon('chevron-down')}</summary><div><div class="figs">` +
      `<div>Route length</div><div>${len(t.length)}</div><div>Inside ${habName()}</div><div>${km(t.total)} (${pct}%)</div>` +
      `<div>${tt ? 'Test areas' : 'Habitat patches'} crossed</div><div>${t.patches}</div>` +
      (tt ? '' : `<div>Within ${t.nearDist} m of habitat</div><div>${len(t.withinNear)}</div>`) +
      (S.route.parts.length > 1 ? `<div>Route parts (gaps not counted)</div><div>${S.route.parts.length}</div>` : '') +
      `<div>GPS point spacing (median / 90%)</div><div>${Math.round(sp.median)} m / ${Math.round(sp.p90)} m</div>` +
      (S.revised && acc ? `<div>Revised route length</div><div>${len(S.revised.after.length)}</div><div>Inside after (accepted)</div><div>${km(S.revised.after.total)}</div>` : '') +
      (S.allAfter ? `<div>If every detour is accepted</div><div>${len(S.allAfter.length)} · ${km(S.allAfter.total)}</div>` : '') +
      `</div>${tt ? '' : `<p class="small">${esc(tc.text)}</p><p class="small">EAD habitat map based on 2011–2013 imagery. Habitat edges are not accurate to the metre: use the data at the scale it was mapped.</p>`}
      <p class="small">A GPS track cannot show whether a vehicle followed an existing track. Figures here are for planning; the official figure comes from <code>analysis/route_habitat_check.py</code>.</p></div></details>`;
    h += `<div class="row" style="margin-top:12px"><button type="button" class="btn small" id="toPlan">${icon('pencil-line')}Change route or layers</button></div>`;
    $('sheetBody').innerHTML = h;
    const body = $('sheetBody');
    body.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => chooseOption(b.dataset.o)));
    body.querySelectorAll('.dcard').forEach((c) => {
      const id = Number(c.dataset.st);
      c.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => decide(id, b.dataset.d)));
      const svg = c.querySelector('svg.mini');
      svg.addEventListener('click', () => focusDetour(id, true));
      c.addEventListener('mouseenter', () => focusDetour(id, false));
    });
    body.querySelectorAll('[data-focus]').forEach((b) => b.addEventListener('click', () => focusDetour(Number(b.dataset.focus), true)));
    $('goStart').addEventListener('click', () => showView('start'));
    $('goExport').addEventListener('click', () => showView('export'));
    $('toPlan').addEventListener('click', () => showView('home'));
    const aa = $('accAll'); if (aa) aa.addEventListener('click', () => decideAll('accepted'));
    const ra = $('rejAll'); if (ra) ra.addEventListener('click', () => decideAll(null));
    if (focusId) { const c = body.querySelector(`[data-st="${focusId}"]`); if (c) c.classList.add('hl'); }
  }
  let hlLayer = null;
  function focusDetour(id, zoom) {
    const st = S.analysis.stretches.find((s) => s.id === id); if (!st) return;
    if (hlLayer) map.removeLayer(hlLayer);
    hlLayer = line(LL(st.detourLL || st.sectionLL), { color: '#ffd60a', weight: 14, opacity: 0.45 }).addTo(map);
    hlLayer.bringToBack();
    S.focus = id;
    if (zoom) { fitTo(L.latLngBounds(LL(st.sectionLL.concat(st.detourLL || []))).pad(0.6)); openDetourPop(id); scene3d(); }
  }

  // detour popover on the map
  let popId = null;
  function openDetourPop(id, ll) {
    const st = S.analysis.stretches.find((s) => s.id === id); if (!st) return;
    popId = id;
    const dec = S.decisions[id], avoided = st.insideBefore - st.insideAfter;
    let h = `<div class="pop"><div class="t"><span class="dchip ${st.status !== 'suggested' ? 'none' : dec || ''}" style="transform:none;width:26px;height:26px;font-size:12px">${id}</span>${st.status === 'suggested' ? 'Detour ' + id : 'No safe detour'}${st.status === 'suggested' ? `<span class="tag">${icon('triangle-alert')}Check terrain</span>` : ''}</div>${miniSvg(st, 236, 150)}`;
    if (st.status === 'suggested') {
      h += `<div class="facts"><div><b style="color:var(--ok)">${st.nogoBefore > 0 && Math.abs(avoided) <= 0.5 ? fmtM(st.nogoBefore) : (avoided >= 0 ? '−' : '+') + fmtM(Math.abs(avoided))}</b><small>${st.nogoBefore > 0 && Math.abs(avoided) <= 0.5 ? 'out of no-go' : test() ? 'test area' : 'habitat'}</small></div><div><b>${signed(st.extra)}</b><small>distance</small></div><div><b>${fmtTime(st.extra / 1000 / S.settings[S.mode].speed).replace('+', '+')}</b><small>time</small></div></div>`;
      h += `<div class="yn"><button type="button" class="no ${dec === 'rejected' ? 'on' : ''}" data-d="rejected">${icon('x')}Reject</button><button type="button" class="yes ${dec === 'accepted' ? 'on' : ''}" data-d="accepted">${icon('check')}Accept</button></div>`;
      h += `<button type="button" class="btn small block" data-side style="margin-top:8px">${icon('eye')}Compare side by side</button>`;
    } else h += `<p class="small" style="margin:8px 0 0">${esc(st.reason || 'no path')}. The route is unchanged here.</p>`;
    h += '</div>';
    const at = ll || (st.detourLL ? midOf(st.detourLL, 0.3) : midOf(st.sectionLL, 0.5));
    const pop = L.popup({ closeButton: true, autoPanPaddingTopLeft: [isDesk() ? 440 : 20, 80], autoPanPaddingBottomRight: [80, isDesk() ? 40 : sheetVisible() + 20], maxWidth: 300 }).setLatLng(at).setContent(h).openOn(map);
    const el = pop.getElement();
    el.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => decide(id, b.dataset.d)));
    const side = el.querySelector('[data-side]'); if (side) side.addEventListener('click', () => openReview(id));
    pop.on('remove', () => { if (popId === id) popId = null; });
  }

  // side-by-side review (section 6, item 4), kept from the original
  const review = { id: null, maps: [] };
  function miniMap(el, bounds) {
    const m = L.map(el, { zoomControl: false, attributionControl: true });
    m.fitBounds(bounds);
    if (S.basemap === 'satellite' && imagery.ok) {
      const lay = imageryLayer(() => { if (m.hasLayer(lay)) { m.removeLayer(lay); osmLayer().addTo(m); } });
      try { lay.addTo(m); } catch (e) { osmLayer().addTo(m); }
    } else if (S.basemap !== 'plain') osmLayer().addTo(m);
    m.attributionControl.setPrefix(false);
    if (S.mode === 'dhafra') new EadCredit().addTo(m);
    L.control.scale({ metric: true, imperial: false, position: 'bottomright' }).addTo(m);
    const r = L.svg(); m.addLayer(r);
    return { m, r };
  }
  function openReview(id) {
    const st = S.analysis.stretches.find((s) => s.id === id);
    if (!st || st.status !== 'suggested') return;
    review.id = id;
    review.maps.forEach((x) => x.m.remove()); review.maps = [];
    $('modalBody').innerHTML = `<h2>Detour ${id}: compare</h2>` +
      '<div class="review-maps"><div><div class="cap">Original route</div><div class="rmap" id="rmapA"></div></div>' +
      '<div><div class="cap">Suggested detour</div><div class="rmap" id="rmapB"></div></div></div>' +
      '<div id="reviewInfo" style="margin-top:12px"></div>' +
      `<div class="row" style="margin-top:10px"><button type="button" class="btn small" id="revPrev">${icon('chevron-down')}Previous</button><button type="button" class="btn small" id="revReject">${icon('x')}Reject</button>` +
      `<button type="button" class="btn small blue" id="revAccept">${icon('check')}Accept</button><button type="button" class="btn small" id="revNext">Next${icon('chevron-right')}</button></div>`;
    $('revPrev').querySelector('svg').style.transform = 'rotate(90deg)';
    openModal();
    const bounds = L.latLngBounds(st.sectionLL.concat(st.detourLL).map((q) => [q[1], q[0]])).pad(0.25);
    const A = miniMap($('rmapA'), bounds), B = miniMap($('rmapB'), bounds);
    review.maps = [A, B];
    const feats = S.mode === 'dhafra' && S.habitatData ? S.habitatData.features.filter((f) => L.geoJSON(f).getBounds().intersects(bounds.pad(1))) : [];
    for (const x of review.maps) {
      addPatterns(x.r);
      if (feats.length) L.geoJSON({ type: 'FeatureCollection', features: feats }, { interactive: false, style: { renderer: x.r, color: C.amberDark, weight: 1, fillColor: C.amber, fillOpacity: 0.35 } }).addTo(x.m);
      const L_ = S.layers[S.mode];
      (L_.testAreas || []).forEach((f) => L.geoJSON(f, { style: Object.assign({}, STY.testAreas, { renderer: x.r }) }).addTo(x.m));
      L_.nogo.forEach((f) => L.geoJSON(f, { style: Object.assign({}, STY.nogo, { renderer: x.r }) }).addTo(x.m));
      (L_.dunes || []).forEach((f) => L.geoJSON(f, { style: Object.assign({}, STY.dunes, { renderer: x.r }) }).addTo(x.m));
      (S.mode === 'dhafra' ? S.teamTracks : []).concat(L_.tracks).forEach((f) => L.geoJSON(f, { style: Object.assign({}, STY.tracks, { renderer: x.r }) }).addTo(x.m));
    }
    const sec = LL(st.sectionLL), det = LL(st.detourLL);
    const ra = { renderer: A.r }, rb = { renderer: B.r };
    L.polyline(sec, Object.assign({ color: '#111827', weight: 7, opacity: 0.7 }, ra)).addTo(A.m);
    L.polyline(sec, Object.assign({ color: '#fff', weight: 3.5 }, ra)).addTo(A.m);
    for (const p of S.analysis.parts) {
      p.redOff.forEach((l) => L.polyline(LL(l), Object.assign({ color: C.red, weight: 6 }, ra)).addTo(A.m));
      p.redOn.forEach((l) => L.polyline(LL(l), Object.assign({ color: C.red, weight: 6, dashArray: '8 7' }, ra)).addTo(A.m));
    }
    L.polyline(sec, Object.assign({ color: '#fff', weight: 2, opacity: 0.7, dashArray: '4 6' }, rb)).addTo(B.m);
    L.polyline(det, Object.assign({ color: '#111827', weight: 8, opacity: 0.6 }, rb)).addTo(B.m);
    L.polyline(det, Object.assign({ color: C.route, weight: 5 }, rb)).addTo(B.m);
    let syncing = false;
    const sync = (from, to) => from.on('move', () => { if (syncing) return; syncing = true; to.setView(from.getCenter(), from.getZoom(), { animate: false }); syncing = false; });
    sync(A.m, B.m); sync(B.m, A.m);
    setTimeout(() => { A.m.invalidateSize(); B.m.invalidateSize(); A.m.fitBounds(bounds); }, 60);
    $('revAccept').addEventListener('click', () => decide(id, 'accepted'));
    $('revReject').addEventListener('click', () => decide(id, 'rejected'));
    const sugIds = S.analysis.stretches.filter((s) => s.status === 'suggested').map((s) => s.id);
    const k = sugIds.indexOf(id);
    $('revPrev').disabled = k <= 0; $('revNext').disabled = k >= sugIds.length - 1;
    $('revPrev').addEventListener('click', () => openReview(sugIds[k - 1]));
    $('revNext').addEventListener('click', () => openReview(sugIds[k + 1]));
    renderReviewInfo();
  }
  function renderReviewInfo() {
    const st = S.analysis.stretches.find((s) => s.id === review.id);
    const dec = S.decisions[st.id];
    const avoided = st.insideBefore - st.insideAfter;
    const ratio = st.sectionLength > 0 && st.detourLength ? st.detourLength / st.sectionLength : 0;
    $('reviewInfo').innerHTML = `<div class="figs"><div>${test() ? 'Test area' : 'Habitat'} ${avoided >= 0 ? 'avoided' : 'added'}</div><div>${fmtM(Math.abs(avoided))}</div>` +
      `<div>Extra distance</div><div>${signed(st.extra)}</div><div>Decision</div><div>${dec || 'not reviewed'}</div></div>` +
      `<p class="small">${costLine(st.extra)}</p>` + (ratio > 2 ? `<div class="note">${icon('triangle-alert')}<div>This detour is ${ratio.toFixed(1)} times longer than the stretch it replaces. Check it carefully before accepting.</div></div>` : '') +
      `<span class="tag" style="margin-top:4px">${icon('triangle-alert')}Untested ground: check terrain</span>`;
  }
  function openModal() { const d = $('modal'); if (!d.open) d.showModal(); }
  function closeModal() {
    const d = $('modal'); if (d.open) d.close();
    review.maps.forEach((x) => x.m.remove()); review.maps = []; review.id = null;
  }
  $('modalClose').addEventListener('click', closeModal);
  $('modal').addEventListener('click', (e) => { if (e.target === $('modal')) closeModal(); });
  $('modal').addEventListener('close', () => { review.maps.forEach((x) => x.m.remove()); review.maps = []; review.id = null; });

  // ------------------------------------------------------------------ export
  function renderExport() {
    $('sheetTitle').textContent = 'Export';
    const r = S.revised && S.revised.after, acc = S.revised ? S.revised.accepted.length : 0;
    const sug = S.analysis ? S.analysis.stretches.filter((s) => s.status === 'suggested').length : 0;
    let h = `<p class="lede">Only <b>accepted</b> detours go into the revised route. Rejected and unreviewed detours leave the original route unchanged there.</p>`;
    if (r) h += `<div class="opts"><div class="opt athar sel" style="cursor:default"><i></i><div><b>Revised route</b><div class="sub">${acc} of ${sug} detour${sug === 1 ? '' : 's'} accepted</div></div><div class="big"><strong>${len(r.length)}</strong><span>${km(r.total)} inside ${habName()}</span></div></div></div>`;
    if (sug && acc < sug) h += `<div class="note">${icon('info')}<div>${sug - acc} detour${sug - acc === 1 ? ' is' : 's are'} not accepted. <a href="#" id="toReview">Review them</a> first if you want them in the file.</div></div>`;
    h += `<label class="check"><input type="checkbox" id="responsibility"><span>I have checked terrain, access and conditions. Athar's detours are suggestions.</span></label>`;
    h += `<button type="button" class="btn primary block" id="exportBtn" disabled>${icon('download')}Download revised route (GPX)</button>`;
    $('sheetBody').innerHTML = h;
    const rv = $('toReview'); if (rv) rv.addEventListener('click', (e) => { e.preventDefault(); showView('route'); });
    $('responsibility').addEventListener('change', () => { $('exportBtn').disabled = !($('responsibility').checked && S.revised); });
    $('exportBtn').addEventListener('click', () => {
      if (!$('responsibility').checked || !S.revised) return;
      const parts = S.revised.parts.map((pts) => pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]).map((p) => ({ lon: p[0], lat: p[1] })));
      const desc = `Suggested route from Athar (${test() ? 'test area mode' : 'Al Dhafra mode'}): ${S.revised.accepted.length} accepted detour(s). ` +
        'Detours have not been checked for terrain, slope, fences or access: the convoy leader confirmed they reviewed every detour.';
      const b = (S.route.file || S.route.name || 'route').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-').slice(0, 60);
      download(`athar-revised-${b}.gpx`, geo.toGPX(parts, 'Revised route (Athar suggestion)', desc), 'application/gpx+xml');
      toast('Revised route downloaded.');
    });
  }

  // ------------------------------------------------------------------ start (preview from route start, or GPS)
  function followedParts() {
    const choice = S.liveChoice;
    if (choice === 'free') return null;
    if (!S.route) return undefined;
    if (choice === 'revised' && S.revised) return S.revised.parts;
    return S.route.parts;
  }
  function renderStart() {
    $('sheetTitle').textContent = 'Start a trip';
    const sug = S.analysis ? S.analysis.stretches.filter((s) => s.status === 'suggested') : [];
    const acc = sug.filter((s) => S.decisions[s.id] === 'accepted').length, todo = sug.filter((s) => !S.decisions[s.id]).length;
    const sp = S.replaySpeed[S.mode];
    let h = '';
    if (S.mode === 'dhafra') h += `<div class="note">${icon('car')}<div><b>Passenger operates the phone.</b> The driver never reads the screen while moving.</div></div>`;
    h += '<div class="choice">' +
      `<label><input type="radio" name="lc" value="revised" ${S.liveChoice === 'revised' ? 'checked' : ''}><span><b>Athar route</b><small>Original route with the ${acc} accepted detour${acc === 1 ? '' : 's'}</small></span></label>` +
      `<label><input type="radio" name="lc" value="original" ${S.liveChoice === 'original' ? 'checked' : ''}><span><b>Original route</b><small>As uploaded or drawn</small></span></label>` +
      `<label><input type="radio" name="lc" value="free" ${S.liveChoice === 'free' ? 'checked' : ''}><span><b>Free roaming</b><small>No route: warnings only</small></span></label></div>`;
    if (todo && S.liveChoice === 'revised') h += `<div class="note">${icon('info')}<div>${todo} detour${todo === 1 ? ' is' : 's are'} not reviewed: the trip keeps the original route there. <a href="#" id="accAll2">Accept all</a> · <a href="#" id="rev2">Review</a></div></div>`;
    h += `<div class="sec">Preview from the route start</div><p class="small" style="margin:0 2px 8px">Plays the trip from its first point, wherever you are now. Alerts fire exactly as on a real trip.</p>`;
    h += `<div class="speeds">${[1, 5, 10, 30, 60, 120].map((v) => `<button type="button" data-sp="${v}" class="${v === sp ? 'on' : ''}">${v}×</button>`).join('')}</div>`;
    h += `<label class="toggle">Add GPS error (5–10 m)<input type="checkbox" id="noise" ${S.replayNoise ? 'checked' : ''}></label>`;
    h += `<button type="button" class="btn blue block" id="previewBtn">${icon('play')}Preview from route start</button>`;
    h += `<div class="sec">Real trip</div><button type="button" class="btn block" id="gpsBtn">${icon('locate-fixed')}Navigate with my GPS</button>`;
    h += `<p class="small" style="margin:8px 2px">Needs the https link and location permission. On iPhone, sound starts after you tap.</p>`;
    h += `<button type="button" class="btn small" id="replayGpx">${icon('file-up')}Replay a recorded GPX</button>`;
    $('sheetBody').innerHTML = h;
    $('sheetBody').querySelectorAll('input[name=lc]').forEach((r) => r.addEventListener('change', () => { S.liveChoice = r.value; S.option = r.value === 'original' ? 'orig' : 'athar'; drawRouteBase(); renderStart(); }));
    $('sheetBody').querySelectorAll('[data-sp]').forEach((b) => b.addEventListener('click', () => { S.replaySpeed[S.mode] = Number(b.dataset.sp); renderStart(); }));
    $('noise').addEventListener('change', () => { S.replayNoise = $('noise').checked; });
    const a2 = $('accAll2'); if (a2) a2.addEventListener('click', async (e) => { e.preventDefault(); await decideAll('accepted'); showView('start'); });
    const r2 = $('rev2'); if (r2) r2.addEventListener('click', (e) => { e.preventDefault(); showView('route'); });
    $('previewBtn').addEventListener('click', () => {
      const parts = followedParts();
      if (!parts) { toast('Free roaming has no route to preview. Choose a route.'); return; }
      startTrip({ parts, times: null, preview: true });
    });
    $('gpsBtn').addEventListener('click', () => startTrip(null));
    $('replayGpx').addEventListener('click', () => $('replayFile').click());
  }

  // ------------------------------------------------------------------ alerts (sound, flash, banner, vibration)
  let audio = null;
  function unlockAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audio) audio = new AC();
      audio.resume();
      beep([[660, 0.08, 0]], 0.05);
    } catch (e) { audio = null; }
  }
  function beep(pattern, vol) {
    if (!audio) return;
    let t = audio.currentTime + 0.02;
    for (const [f, d, gap] of pattern) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'square'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.35, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + d + 0.03);
      t += d + gap;
    }
  }
  let bannerTimer = null;
  function banner(html, kind, ms) {
    const b = $('banner');
    b.className = 'banner' + (kind ? ' ' + kind : '');
    b.innerHTML = html; b.hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { b.hidden = true; }, ms || 7000);
  }
  $('banner').addEventListener('click', () => { $('banner').hidden = true; });
  function alertUser(kind, html) {
    const urgent = kind === 'urgent';
    banner(html, urgent ? 'urgent' : '', urgent ? 10000 : 7000);
    const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
    beep(urgent ? [[1250, 0.12, 0.06], [1250, 0.12, 0.06], [1250, 0.12, 0.06], [1250, 0.12, 0]] : kind === 'offroute' ? [[620, 0.45, 0]] : [[880, 0.18, 0.1], [880, 0.18, 0]]);
    if (navigator.vibrate) navigator.vibrate(urgent ? [300, 120, 300, 120, 300] : [200, 100, 200]);
  }
  function hud(state, ic, main, sub) {
    const h = $('hud'); h.className = 'hud ' + (state || '');
    $('hudIcon').innerHTML = icon(ic); $('hudMain').textContent = main; if (sub !== undefined) $('hudSub').textContent = sub;
  }

  // ------------------------------------------------------------------ live mode (section 7)
  let wakeLock = null;
  async function keepAwake() {
    if ('wakeLock' in navigator) { try { wakeLock = await navigator.wakeLock.request('screen'); return true; } catch (e) { /* fall through */ } }
    toast('This browser cannot keep the screen on: set auto-lock to Never during the trip.', 5000);
    return false;
  }
  document.addEventListener('visibilitychange', () => { if (S.live && !S.live.replay && document.visibilityState === 'visible') keepAwake(); });

  async function startTrip(replay) {
    if (S.live) return;
    const parts = replay ? replay.parts : followedParts();
    if (parts === undefined) { toast('Load or draw a route first, or choose Free roaming.'); return; }
    if (!replay && !window.isSecureContext) { showError('GPS needs HTTPS. Open the app from its GitHub Pages (https://) link.'); return; }
    if (!replay && !navigator.geolocation) { showError('This browser has no GPS access.'); return; }
    unlockAudio();
    setTool(null); select(null); S.routeEdit = false; if (S.fieldEdit) { S.fieldEdit = false; renderField(); renderInspector(); } renderEdit(); map.closePopup();
    if (!replay) await keepAwake();
    stopLocate();
    await rpc('liveStart', { parts });
    liveLayer.clearLayers();
    S.live = { parts, points: [], replay: replay || null, watch: null, timer: null, warnings: 0, reroutes: 0, done: 0, total: 0, idx: 0, lastLL: null, heading: 0, far: false,
      trackLine: L.polyline([], { color: C.track, weight: 4, opacity: 0.9 }).addTo(liveLayer),
      me: L.marker([0, 0], { zIndexOffset: 2000, interactive: false, icon: L.divIcon({ className: 'me-wrap', html: '<div class="me"><svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="12" fill="#fff"/><path d="M13 4 20 20 13 16.5 6 20Z" fill="#1a73e8"/></svg></div>' }) }),
      acc: L.circle([0, 0], { radius: 1, color: C.route, weight: 1, fillOpacity: 0.1, interactive: false }), guide: L.layerGroup().addTo(liveLayer) };
    if (parts) {
      routeLayer.clearLayers(); detourLayer.clearLayers(); chipLayer.clearLayers();
      parts.forEach((pts) => { line(LL(pts), { color: C.routeDark, weight: 10, opacity: 0.85 }).addTo(liveLayer); line(LL(pts), { color: C.route, weight: 6.5 }).addTo(liveLayer); });
      if (S.analysis) for (const p of S.analysis.parts) p.redOff.forEach((l) => line(LL(l), { color: C.red, weight: 3, opacity: 0.6, dashArray: '3 6' }).addTo(liveLayer));
    }
    document.body.classList.add('trip');
    $('hud').hidden = false;
    hud('', replay ? 'play' : 'locate-fixed', replay && replay.preview ? 'Preview from route start' : replay ? 'Replay' : 'Waiting for GPS…', parts ? 'Follow the blue line' : 'Free roaming: warnings only');
    $('card3d').classList.remove('big');
    if (parts) { const f = parts[0][0]; map.setView([f[1], f[0]], test() ? 18 : 15, { animate: false }); }
    if (replay) { runReplay(replay); showView('trip'); }
    else {
      showView('trip');
      S.live.watch = navigator.geolocation.watchPosition(
        (pos) => onFix(pos.coords.longitude, pos.coords.latitude, pos.coords.accuracy, pos.timestamp || Date.now()),
        (err) => hud('warn', 'triangle-alert', err.code === 1 ? 'Location permission denied' : 'GPS error', err.code === 1 ? 'Allow location for this site in the browser settings.' : err.message),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    }
  }
  async function onFix(lon, lat, accuracy, t) {
    const live = S.live;
    if (!live) return;
    live.points.push({ lon, lat, time: t, accuracy });
    live.trackLine.addLatLng([lat, lon]);
    if (!map.hasLayer(live.me)) { live.me.addTo(liveLayer); live.acc.addTo(liveLayer); }
    if (live.lastLL) {
      const a = geo.toUTM(live.lastLL), b = geo.toUTM([lon, lat]);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1.5) live.heading = Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI;
      const svg = live.me.getElement() && live.me.getElement().querySelector('svg'); if (svg) svg.style.transform = `rotate(${live.heading}deg)`;
    }
    live.lastLL = [lon, lat];
    live.me.setLatLng([lat, lon]); live.acc.setLatLng([lat, lon]); live.acc.setRadius(accuracy || 1);
    if (live.points.length === 1) {
      map.setView([lat, lon], Math.max(map.getZoom(), test() ? 18 : 15), { animate: false });
      // the real position is far from where the route starts: say so, and offer the preview instead
      if (!live.replay && live.parts) {
        const s0 = live.parts[0][0], a = geo.toUTM(s0), b = geo.toUTM([lon, lat]), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (d > 1000) { live.far = true; banner(`You are ${(d / 1000).toFixed(1)} km from the route start<small>To see this trip from its start, stop and use Preview from route start.</small>`, 'info', 9000); }
      }
    } else if (live.replay || !map.getBounds().pad(-0.25).contains([lat, lon])) map.panTo([lat, lon], { animate: false });
    if (window.Athar.view3d && live.points.length % 4 === 1) window.Athar.view3d.setMarker([lon, lat], live.heading);
    let res;
    live.inflight = (live.inflight || 0) + 1;
    try { res = await rpc('fix', { lon, lat, accuracy, t }); } catch (e) { return; } finally { live.inflight--; }
    if (S.live !== live || live.stopping) return; // stopped meanwhile: ignore late answers (no warnings after Stop)
    for (const ev of res.events) handleEvent(ev);
  }
  function drawGuide(lines) {
    S.live.guide.clearLayers();
    lines.filter(Boolean).forEach((l) => {
      line(LL(l), { color: '#111827', weight: 9, opacity: 0.55 }).addTo(S.live.guide);
      line(LL(l), { color: '#22d3ee', weight: 5.5 }).addTo(S.live.guide);
    });
  }
  const tripSub = () => { const l = S.live; return l.total ? `${(l.done / 1000).toFixed(test() ? 2 : 1)} of ${(l.total / 1000).toFixed(test() ? 2 : 1)} km` : 'Free roaming: warnings only'; };
  function handleEvent(ev) {
    const live = S.live;
    switch (ev.type) {
      case 'weak': live.alertAt = Date.now(); hud('off', 'locate-fixed', `Weak GPS (±${Math.round(ev.accuracy)} m)`, 'Ignored for off-route decisions'); break;
      case 'warn': {
        live.warnings++; live.alertAt = Date.now();
        const what = ev.target === 'nogo' ? 'No-go area or dunes' : (test() ? 'Test area' : 'Critical Habitat');
        alertUser('warn', test() ? `${what} close: ${Math.round(ev.dist)} m<small>Move away from it now</small>` : `${what} ahead: ${Math.round(ev.dist)} m<small>Change direction now</small>`);
        hud('warn', 'triangle-alert', `${what} ${test() ? 'close' : 'ahead'} · ${Math.round(ev.dist)} m`, test() ? 'Move away from it now' : 'Change direction now');
        break;
      }
      case 'inside': {
        live.alertAt = Date.now();
        const what = ev.target === 'nogo' ? 'a no-go area' : habNameOne();
        if ('wayOut' in ev) { live.reroutes++; if (ev.wayOut) drawGuide([ev.wayOut, ev.backToRoute]); }
        const sub = ev.onTrack ? 'On an existing track: low added impact. Stay on the track.' : ev.wayOut ? 'Leave by the shortest way out (cyan line)' + (ev.backToRoute ? ', then back to the route' : '') : 'Leave it now, the way you came in';
        alertUser('urgent', `Inside ${what}!<small>${sub}</small>`);
        hud('urgent', 'shield-alert', `Inside ${what}`, sub);
        break;
      }
      case 'offroute':
        live.reroutes++; live.alertAt = Date.now();
        drawGuide([ev.returnPath]);
        alertUser('offroute', `Off route: ${Math.round(ev.dist)} m<small>${ev.returnPath ? 'Return to route: follow the cyan line' : 'Return to the route'}</small>`);
        hud('off', 'route-off', `Off route · ${Math.round(ev.dist)} m`, ev.returnPath ? 'Follow the cyan line back' : 'Return to the route');
        break;
      case 'backOnRoute': banner('Back on route', 'info', 2500); S.live.guide.clearLayers(); hud('', 'navigation', 'Back on route', tripSub()); break;
      case 'arrived': stopTrip(); hud('done', 'flag', 'Arrived', 'Trip finished'); banner('Arrived: trip finished', 'info', 4000); break;
      case 'status':
        live.done = ev.done || 0; live.total = ev.total || 0;
        $('hudProg').style.width = live.total ? Math.min(100, live.done / live.total * 100) + '%' : '0';
        // an alert stays in the status bar for 4 s before it returns to "On route"
        if (!ev.weak && Date.now() - (live.alertAt || 0) > 4000) hud('', 'navigation', live.total ? 'On route' : 'Free roaming', tripSub());
        else if (!$('hud').className.match(/warn|urgent|off/)) $('hudSub').textContent = tripSub();
        if (S.view === 'trip') renderTripStats();
        break;
      default: break;
    }
  }
  function renderTrip() {
    const l = S.live; if (!l) return;
    $('sheetTitle').textContent = l.replay ? (l.replay.preview ? 'Preview' : 'Replay') : 'Trip';
    let h = '<div class="tripstats" id="tripStats"></div>';
    if (l.replay) h += `<div class="speeds" style="margin-bottom:12px">${[1, 5, 10, 30, 60, 120].map((v) => `<button type="button" data-sp="${v}" class="${v === (l.mult || 1) ? 'on' : ''}">${v}×</button>`).join('')}</div>`;
    h += `<button type="button" class="btn danger block" id="stopTripBtn">${icon('square')}Stop trip</button>`;
    $('sheetBody').innerHTML = h;
    renderTripStats();
    // stop on the first touch, not on release: a busy phone can lose the click
    ['pointerdown', 'click'].forEach((ev) => $('stopTripBtn').addEventListener(ev, () => stopTrip()));
    $('sheetBody').querySelectorAll('[data-sp]').forEach((b) => b.addEventListener('click', () => { setReplaySpeed(Number(b.dataset.sp)); renderTrip(); }));
  }
  function renderTripStats() {
    const l = S.live, el = $('tripStats'); if (!l || !el) return;
    el.innerHTML = `<div><b>${l.total ? (l.done / 1000).toFixed(test() ? 2 : 1) : (l.points.length)}</b><small>${l.total ? 'km done' : 'GPS points'}</small></div><div><b>${l.warnings}</b><small>Warnings</small></div><div><b>${l.reroutes}</b><small>Reroutes</small></div>`;
  }
  ['pointerdown', 'click'].forEach((ev) => $('hudStop').addEventListener(ev, (e) => { e.stopPropagation(); stopTrip(); }));
  async function stopTrip() {
    const live = S.live;
    if (!live || live.stopping) return;
    // stop at once: no more positions, no more warnings, back to the route; the summary follows when the engine answers
    live.stopping = true;
    if (live.watch !== null) navigator.geolocation.clearWatch(live.watch);
    if (live.timer) { clearInterval(live.timer); live.timer = null; }
    S.live = null;
    document.body.classList.remove('trip');
    $('banner').hidden = true;
    hud('done', 'square', 'Trip stopped', '');
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    const summary = await Promise.race([rpc('liveStop').then((r) => r && r.summary).catch(() => null), new Promise((r) => setTimeout(() => r(null), 4000))]);
    if (S.live) return; // a new trip started while waiting
    setTimeout(() => { if (!S.live) $('hud').hidden = true; }, 2500);
    liveLayer.clearLayers();
    drawRouteBase();
    showView(S.analysis ? 'route' : 'home');
    if (summary) showSummary(summary, live); else toast('Trip stopped.');
    if (window.Athar.view3d) window.Athar.view3d.setMarker(null);
  }
  function showSummary(s, live) {
    if (!s) return;
    const tt = test();
    const sparse = s.spacing && s.spacing.median > SPARSE_M;
    $('modalBody').innerHTML = `<h2>Trip summary</h2>` +
      `<div class="tripstats"><div><b>${fmtM(s.distance)}</b><small>Travelled</small></div><div><b>${Math.round(s.insideHabitat)} m</b><small>Inside ${tt ? 'test areas' : 'habitat'}</small></div><div><b>${s.warnings}</b><small>Warnings</small></div></div>` +
      `<div class="figs">${s.insideNogo > 0 ? `<div>Inside no-go areas</div><div>${Math.round(s.insideNogo)} m</div>` : ''}<div>Reroutes</div><div>${s.reroutes}</div>` +
      `<div>GPS points recorded</div><div>${s.fixes}</div><div>Finished at the end of the route</div><div>${s.arrived ? 'yes' : 'no'}</div></div>` +
      (sparse ? `<div class="note">${icon('triangle-alert')}<div>Sparse GPS track: one point every ~${Math.round(s.spacing.median)} m. Crossing figures are approximate.</div></div>` : '') +
      `<div class="note info" style="margin:12px 0">${icon('info')}<div>For display only. The official figure comes from running <code>analysis/route_habitat_check.py</code> on the exported GPX${tt ? ' (with the test-area GeoJSON as the habitat input).' : '.'}</div></div>` +
      `<button type="button" class="btn primary block" id="dlTrack">${icon('download')}Download recorded track (GPX)</button>`;
    openModal();
    $('dlTrack').addEventListener('click', () => {
      const pts = live.points.map((p) => ({ lon: p.lon, lat: p.lat, time: p.time }));
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      download(`athar-${live.replay ? 'replay' : 'trip'}-${stamp}.gpx`, geo.toGPX([pts], live.replay ? 'Athar replay' : 'Athar recorded trip',
        `Recorded by Athar (${tt ? 'test area mode' : 'Al Dhafra mode'}). Warnings: ${s.warnings}, reroutes: ${s.reroutes}.`), 'application/gpx+xml');
    });
  }

  // ------------------------------------------------------------------ replay / preview (section 6, item 9)
  function replayPositions(parts, times, speedKmh) {
    const out = [];
    let tBase = 0;
    parts.forEach((pts, pi) => {
      const utm = pts.map((p) => geo.toUTM(p));
      const cum = geo.cumulative(utm), L_ = cum[cum.length - 1];
      const tt = times && times[pi];
      const timed = tt && tt.every((x) => x) && tt[tt.length - 1] > tt[0];
      if (timed) {
        const T = (tt[tt.length - 1] - tt[0]) / 1000;
        let j = 0;
        for (let s = 0; s <= T; s += 1) {
          const tm = tt[0] + s * 1000;
          while (j < tt.length - 2 && tt[j + 1] < tm) j++;
          const f = tt[j + 1] > tt[j] ? Math.min(1, Math.max(0, (tm - tt[j]) / (tt[j + 1] - tt[j]))) : 0;
          out.push({ xy: [utm[j][0] + f * (utm[j + 1][0] - utm[j][0]), utm[j][1] + f * (utm[j + 1][1] - utm[j][1])], t: tBase + s * 1000 });
        }
        tBase += T * 1000 + 1000;
      } else {
        const v = speedKmh / 3.6;
        for (let d = 0, s = 0; d <= L_; d += v, s++) out.push({ xy: geo.pointAt(utm, cum, d), t: tBase + s * 1000 });
        tBase += (L_ / v) * 1000 + 1000;
      }
    });
    return out;
  }
  const gauss = () => Math.sqrt(-2 * Math.log(Math.random() + 1e-12)) * Math.cos(2 * Math.PI * Math.random());
  function runReplay(src) {
    const live = S.live;
    const speedKmh = Number(S.settings[S.mode].speed) || 40;
    live.pos = replayPositions(src.parts, src.times, speedKmh);
    live.noisy = S.replayNoise; live.ea = Math.random() * 2 * Math.PI; live.em = 5 + 5 * Math.random();
    live.t0 = Date.now(); live.idx = 0;
    setReplaySpeed(src.preview || src.parts ? S.replaySpeed[S.mode] : 5);
  }
  function setReplaySpeed(mult) {
    const live = S.live; if (!live || !live.pos) return;
    live.mult = mult;
    if (live.timer) clearInterval(live.timer);
    live.timer = setInterval(() => {
      if (S.live !== live || live.stopping) return;
      if (live.inflight) return; // wait for the engine: on a slow phone the preview slows down instead of queueing work
      if (live.idx >= live.pos.length) { clearInterval(live.timer); live.timer = null; stopTrip(); banner('Preview finished', 'info', 3000); return; }
      const p = live.pos[live.idx++];
      let xy = p.xy;
      if (live.noisy) { live.ea += 0.15 * gauss(); live.em = Math.min(10, Math.max(5, live.em + 0.3 * gauss())); xy = [xy[0] + live.em * Math.cos(live.ea), xy[1] + live.em * Math.sin(live.ea)]; }
      const ll = geo.toLonLat(xy);
      onFix(ll[0], ll[1], live.noisy ? 8 : 5, live.t0 + p.t);
    }, Math.max(8, 1000 / mult));
  }
  $('replayFile').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const parsed = geo.parseRouteText(await file.text(), file.name);
      await startTrip({ parts: parsed.parts.map((pts) => pts.map((p) => [p.lon, p.lat])), times: parsed.parts.map((pts) => pts.map((p) => p.time || null)) });
    } catch (err) { showError(err instanceof geo.RouteFileError ? err.message : 'Could not replay this file: ' + err.message); }
  });

  // ------------------------------------------------------------------ legend + base map popover
  const SWATCH = {
    hab: '<svg viewBox="0 0 34 18"><rect x="1" y="2" width="32" height="14" rx="3" fill="rgba(245,158,11,.45)" stroke="#b45309"/></svg>',
    test: '<svg viewBox="0 0 34 18"><rect x="1.5" y="2" width="31" height="14" rx="3" fill="rgba(245,158,11,.32)" stroke="#b45309" stroke-width="2" stroke-dasharray="5 3"/></svg>',
    nogo: '<svg viewBox="0 0 34 18"><defs><pattern id="lgn" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="rgba(124,58,237,.16)"/><line x1="0" y1="0" x2="0" y2="6" stroke="#7c3aed" stroke-width="2.2"/></pattern></defs><rect x="1" y="2" width="32" height="14" rx="3" fill="url(#lgn)" stroke="#7c3aed"/></svg>',
    dune: '<svg viewBox="0 0 34 18"><rect x="1" y="2" width="32" height="14" rx="3" fill="rgba(165,100,42,.3)" stroke="#7a4513"/><path d="M3 12 Q7 6 11 12 T19 12 T27 12 T33 12" fill="none" stroke="#7a4513" stroke-width="1.6"/></svg>',
    track: '<svg viewBox="0 0 34 18"><line x1="2" y1="9" x2="32" y2="9" stroke="#8e8e93" stroke-width="4" stroke-dasharray="6 4"/></svg>',
    orig: '<svg viewBox="0 0 34 18"><line x1="2" y1="9" x2="32" y2="9" stroke="#3a3a3c" stroke-width="8" stroke-linecap="round" opacity=".7"/><line x1="2" y1="9" x2="32" y2="9" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>',
    red: '<svg viewBox="0 0 34 18"><line x1="2" y1="9" x2="32" y2="9" stroke="#e5484d" stroke-width="6" stroke-linecap="round"/></svg>',
    athar: '<svg viewBox="0 0 34 18"><line x1="2" y1="9" x2="32" y2="9" stroke="#0b57d0" stroke-width="9" stroke-linecap="round"/><line x1="2" y1="9" x2="32" y2="9" stroke="#1a73e8" stroke-width="6" stroke-linecap="round"/></svg>',
    pend: '<svg viewBox="0 0 34 18"><line x1="2" y1="9" x2="32" y2="9" stroke="#1a73e8" stroke-width="6" stroke-linecap="round"/><line x1="2" y1="9" x2="32" y2="9" stroke="#fff" stroke-width="2" stroke-dasharray="5 5"/></svg>',
    rej: '<svg viewBox="0 0 34 18"><line x1="2" y1="9" x2="32" y2="9" stroke="#636366" stroke-width="3" stroke-dasharray="2 5" stroke-linecap="round"/></svg>',
    guide: '<svg viewBox="0 0 34 18"><line x1="2" y1="9" x2="32" y2="9" stroke="#22d3ee" stroke-width="5" stroke-linecap="round"/></svg>',
    gps: '<svg viewBox="0 0 34 18"><line x1="2" y1="9" x2="32" y2="9" stroke="#60a5fa" stroke-width="4" stroke-linecap="round"/></svg>',
    field: '<svg viewBox="0 0 34 18"><rect x="1.5" y="2" width="31" height="14" fill="rgba(0,0,0,.1)" stroke="#fff" stroke-width="2" stroke-dasharray="5 4"/></svg>',
  };
  function renderLegend() {
    const el = $('legend'); if (el.hidden) return;
    const tt = test(), L_ = S.layers[S.mode];
    const items = [];
    if (tt) items.push(['field', 'Test field', 'Place shapes inside it']);
    items.push(tt ? ['test', 'Test area', 'Not real habitat'] : ['hab', 'EAD Critical Habitat', 'Shrub-covered sand dunes']);
    items.push(['nogo', 'No-go area', 'Detours never enter it'], ['dune', 'Impassable dunes', 'Detours never enter them'], ['track', 'Existing track', 'Low added impact']);
    items.push(['orig', 'Original route', ''], ['red', `Inside ${tt ? 'a test area' : 'habitat'}`, 'Where the original route crosses'], ['athar', 'Athar route', 'With detours'], ['pend', 'Detour to review', 'Accept or reject it'], ['rej', 'Rejected detour', 'Route stays original'], ['guide', 'Way out / back', 'During a trip'], ['gps', 'Recorded GPS track', 'During a trip']);
    void L_;
    const bases = [['satellite', 'Satellite', 'linear-gradient(135deg,#a8875c,#6b5a3e 45%,#d9c19a)'], ['street', 'Street', 'linear-gradient(135deg,#f2efe9,#e0dcd3 50%,#aad3df)'], ['plain', 'Plain', 'linear-gradient(rgba(120,95,60,.12) 1px,transparent 1px) 0 0/10px 10px,linear-gradient(90deg,rgba(120,95,60,.12) 1px,transparent 1px) 0 0/10px 10px,#efe7d8']];
    el.innerHTML = '<h3>Map</h3><div class="bases">' + bases.map(([k, n, bg]) => `<button type="button" data-b="${k}" class="${S.basemap === k ? 'on' : ''} ${k === 'satellite' && !imagery.ok ? 'off' : ''}"><i style="background:${bg}"></i>${n}</button>`).join('') + '</div>' +
      '<h3>Legend</h3>' + items.map(([k, n, s]) => `<div class="lg">${SWATCH[k]}<div>${n}${s ? `<small>${s}</small>` : ''}</div></div>`).join('');
    el.querySelectorAll('[data-b]').forEach((b) => b.addEventListener('click', () => setBasemap(b.dataset.b)));
  }
  $('layersBtn').addEventListener('click', (e) => { e.stopPropagation(); const el = $('legend'); el.hidden = !el.hidden; $('layersBtn').classList.toggle('on', !el.hidden); renderLegend(); });
  document.addEventListener('pointerdown', (e) => { const el = $('legend'); if (!el.hidden && !el.contains(e.target) && !$('layersBtn').contains(e.target)) { el.hidden = true; $('layersBtn').classList.remove('on'); } });
  $('fitBtn').addEventListener('click', () => {
    if (S.route) fitTo(L.latLngBounds(S.route.parts.flat().map((p) => [p[1], p[0]])).pad(0.08));
    else if (test()) fitTo((allFieldsBounds() || defaultBounds()).pad(0.08));
    else fitTo(L.latLngBounds([[22.87, 54.25], [23.53, 54.60]]));
  });
  $('zoomIn').addEventListener('click', () => map.zoomIn()); $('zoomOut').addEventListener('click', () => map.zoomOut());
  $('modeSeg').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { if (b.dataset.mode !== S.mode) setMode(b.dataset.mode); }));
  window.addEventListener('resize', paintSeg);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (S.drawing) cancelDraw(), setTool(null); else if (S.tool) setTool(null); else if (S.sel) select(null); else if (S.fieldEdit) closeFieldTools(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { S.layers[S.mode][S.sel.list].splice(S.sel.idx, 1); select(null); layersChanged(); }
  });

  // ------------------------------------------------------------------ locate me
  const me = { watch: null, follow: false, last: null, dot: null, acc: null, offered: false };
  const locZoom = () => (test() ? 17 : 14);
  // centre a point in the part of the map that is not covered by the sheet and palette
  function visibleCenterFor(ll, z) {
    const sz = map.getSize();
    let dx = 0, dy = 0;
    if (isDesk()) dx = -(parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sheet-w'), 10) + 24) / 2;
    else { const pal = $('palette').getBoundingClientRect(), bottom = pal.height ? pal.top : sz.y - sheetVisible(); dy = (sz.y - (70 + bottom) ) / 2; }
    return map.unproject(map.project(ll, z).add([dx, dy]), z);
  }
  function goTo(ll, z, fly) { const c = visibleCenterFor(L.latLng(ll), z); if (fly) map.flyTo(c, z, { duration: 0.9 }); else map.setView(c, z, { animate: true }); }
  function locate() {
    if (S.live) { if (S.live.lastLL) map.panTo([S.live.lastLL[1], S.live.lastLL[0]]); return; }
    if (!window.isSecureContext) { toast('Your location needs the https link (the GitHub Pages address).', 5000); return; }
    if (!navigator.geolocation) { toast('This browser cannot share your location.'); return; }
    me.follow = true; $('locateBtn').classList.add('loc-on');
    if (me.last) goTo(me.last, Math.max(map.getZoom(), locZoom()), true);
    else $('locateBtn').classList.add('loc-wait');
    if (me.watch === null) me.watch = navigator.geolocation.watchPosition(onPos, onPosErr, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }
  function stopLocate() {
    if (me.watch !== null) navigator.geolocation.clearWatch(me.watch);
    me.watch = null; me.follow = false; $('locateBtn').classList.remove('loc-on', 'loc-wait');
    if (me.dot) { map.removeLayer(me.dot); map.removeLayer(me.acc); me.dot = me.acc = null; }
  }
  function onPos(pos) {
    const ll = [pos.coords.latitude, pos.coords.longitude], first = !me.last;
    me.last = ll; $('locateBtn').classList.remove('loc-wait');
    if (!me.dot) {
      me.acc = L.circle(ll, { radius: pos.coords.accuracy || 10, color: C.route, weight: 1, fillColor: C.route, fillOpacity: 0.12, interactive: false }).addTo(map);
      me.dot = L.marker(ll, { zIndexOffset: 1500, keyboard: false, icon: L.divIcon({ className: 'me-wrap', html: '<div class="mydot"><i></i></div>' }) })
        .bindTooltip(() => `You are here (±${Math.round(me.acc.getRadius())} m)`, { direction: 'top', offset: [0, -10] }).addTo(map);
    } else { me.dot.setLatLng(ll); me.acc.setLatLng(ll).setRadius(pos.coords.accuracy || 10); }
    if (me.follow) goTo(ll, first ? Math.max(map.getZoom(), locZoom()) : map.getZoom(), first);
    if (first) offerSetupHere();
  }
  function onPosErr(err) {
    toast(err.code === 1 ? 'Location is off for this site. Allow it in the browser settings, then tap Locate me again.' : 'Could not find your location (' + err.message + '). Try again outdoors.', 6000);
    stopLocate();
  }
  // in Test field mode, offer to bring the whole test setup (field, shapes, route) to where you are
  function offerSetupHere() {
    if (!test() || !me.last) return;
    if (!S.fields.length) { toastAction('Start testing where you are?', 'Add a test field here', () => addField([me.last[1], me.last[0]])); return; }
    if (!S.field) S.af = S.fields.length - 1;
    const a = geo.toUTM(S.field.c), b = geo.toUTM([me.last[1], me.last[0]]), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d < Math.max(S.field.w, S.field.h) / 2) return;
    toastAction(`You are ${d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'} from the test field.`, 'Move test field here', () => { moveSetup([me.last[1], me.last[0]]); fitTo(fieldBounds().pad(0.05)); });
  }
  // move the test field and everything drawn in it (shapes, tracks, route) to a new centre, keeping the layout
  function moveSetup(lonlat) {
    if (!S.field) { if (!S.fields.length) { addField(lonlat); return; } S.af = S.fields.length - 1; }
    if (S.analysis) clearAnalysis();
    setField({ c: [+lonlat[0].toFixed(6), +lonlat[1].toFixed(6)] }, true);
    toast('Test field, shapes and route moved.');
  }
  function toastAction(text, label, fn) {
    const t = $('toast'); t.innerHTML = ''; t.append(document.createTextNode(text + ' '));
    const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-btn'; b.textContent = label;
    b.addEventListener('click', () => { t.hidden = true; fn(); });
    t.append(b); t.hidden = false;
    clearTimeout(toastTimer); clearTimeout(window.__toastAct); window.__toastAct = setTimeout(() => { t.hidden = true; }, 9000);
  }
  $('locateBtn').addEventListener('click', locate);
  map.on('dragstart', () => { if (me.follow) { me.follow = false; $('locateBtn').classList.remove('loc-on'); } if (!isDesk() && detent > 0 && !S.live) setDetent(0); });

  // ------------------------------------------------------------------ help
  $('helpBtn').addEventListener('click', () => {
    const f = FIXED.dhafra, w = FIXED.walking;
    const pic = (body) => `<svg viewBox="0 0 160 70">${body}</svg>`;
    $('modalBody').innerHTML = '<h2>How Athar works</h2>' +
      '<div class="how">' +
      `<div>${pic('<rect width="160" height="70" rx="10" fill="#f5ecdc"/><path d="M60 14 Q86 6 104 22 Q118 40 98 56 Q76 66 60 52 Q46 34 60 14Z" fill="rgba(245,158,11,.5)" stroke="#b45309"/><path d="M10 40 L150 34" stroke="#3a3a3c" stroke-width="7" stroke-linecap="round" opacity=".5"/><path d="M10 40 L150 34" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/><path d="M52 37.7 L110 35.3" stroke="#e5484d" stroke-width="4"/>')}<b>1. Check</b>Upload or draw a route. Red shows where it crosses habitat.</div>` +
      `<div>${pic('<rect width="160" height="70" rx="10" fill="#f5ecdc"/><path d="M60 14 Q86 6 104 22 Q118 40 98 56 Q76 66 60 52 Q46 34 60 14Z" fill="rgba(245,158,11,.5)" stroke="#b45309"/><path d="M10 40 L40 39 Q60 66 82 64 Q112 62 122 36 L150 34" fill="none" stroke="#0b57d0" stroke-width="8" stroke-linecap="round"/><path d="M10 40 L40 39 Q60 66 82 64 Q112 62 122 36 L150 34" fill="none" stroke="#1a73e8" stroke-width="5" stroke-linecap="round"/><circle cx="62" cy="58" r="9" fill="#0891b2" stroke="#fff" stroke-width="2"/><text x="62" y="62" font-size="10" text-anchor="middle" fill="#fff" font-weight="700">1</text>')}<b>2. Review</b>Athar suggests short detours. You accept or reject each one.</div>` +
      `<div>${pic('<rect width="160" height="70" rx="10" fill="#f5ecdc"/><rect x="10" y="8" width="140" height="22" rx="6" fill="#b45309"/><text x="80" y="23" font-size="10" fill="#fff" text-anchor="middle" font-weight="700">Habitat ahead · 420 m</text><path d="M20 58 L140 50" stroke="#1a73e8" stroke-width="6" stroke-linecap="round"/><circle cx="70" cy="55" r="7" fill="#fff"/><path d="M70 50 74 59 70 57 66 59Z" fill="#1a73e8"/>')}<b>3. Drive</b>Preview the trip or follow it with GPS. You get a warning before habitat.</div>` +
      '</div>' +
      '<p><b>Every detour is a suggestion on untested ground.</b> Terrain, slope, fences and access are not checked: review each one. Draw <b>No-go</b> areas and <b>Impassable dunes</b> where a vehicle cannot or must not go; detours never enter them.</p>' +
      '<h3>Why some habitat remains</h3><p>Around each crossing, Athar lays a grid over a corridor either side of your route. Open ground costs 1, habitat costs 30, no-go areas and dunes are blocked. A detour more than about 30 times longer than the habitat it avoids is not worth it, and any detour is capped at the maximum extra distance. This is deliberate.</p>' +
      '<h3>Existing tracks</h3><p>Driving on an existing track adds little new damage, and a detour off it could create new tracks. Athar splits habitat into on-track and off-track, suggests detours only for off-track stretches, and never starts or ends a detour on an on-track stretch.</p>' +
      '<h3>Your location</h3><p>Tap <b>Locate me</b> (the target button) to go to where you are. In Test field mode, Athar offers to move the test field, its shapes and the route there.</p><h3>Trips</h3><p><b>Preview from route start</b> plays the trip from its first point, wherever you are, so you can see it before you go. <b>Navigate with my GPS</b> follows your real position. You get a sound, a screen flash and a banner (and vibration on Android) when approaching habitat or a no-go area, when off the route, and when inside habitat. iPhones cannot vibrate from a web page.</p>' +
      `<p>In <b>Test field</b> mode, detours keep ${w.planMargin} m clear of test areas, because phone GPS is only accurate to 5–10 m. The warning comes within ${w.warnDist} m of an area, and warnings and inside alerts need ${w.confirm} GPS readings in a row.</p>` +
      `<details class="more"><summary>Engine settings ${icon('chevron-down')}</summary><div><p class="small">Al Dhafra: cell ${f.cell} m, corridor ${f.corridor} m, max extra ${f.maxExtra} m, merge gap ${f.mergeGap} m, margin ${f.margin} m, warning ${f.warnDist} m, off-route ${f.offRouteDist} m for ${f.offRouteTime} s, accuracy limit ${f.accuracyLimit} m, cooldown ${f.cooldown} s, arrival ${f.arrivalDist} m.<br>` +
      `Walking test: cell ${w.cell} m, corridor ${w.corridor} m, max extra ${w.maxExtra} m, merge gap ${w.mergeGap} m, margin ${w.margin} m, warning ${w.warnDist} m, off-route ${w.offRouteDist} m for ${w.offRouteTime} s, accuracy limit ${w.accuracyLimit} m, cooldown ${w.cooldown} s, arrival ${w.arrivalDist} m, planning margin ${w.planMargin} m, ${w.confirm} readings in a row for alerts.</p></div></details>` +
      '<h3>Data</h3><p class="small">' + esc(EAD_CREDIT) + ' Habitat edges are not accurate to the metre: use the data at the scale it was mapped. Satellite imagery: Esri (Basemap Styles service). Map: © OpenStreetMap contributors. 3D view: a sketch drawn in code, not to scale. Icons: Lucide (ISC). Built by Team TriplePoint for the Tatweer Hackathon (Track 1: Environment).</p>';
    openModal();
  });

  // ------------------------------------------------------------------ bottom sheet (phones): drag with momentum, three heights
  const sheet = $('sheet');
  let detent = 1;
  const detentsY = () => { const H = sheet.offsetHeight; return [H - 76, Math.round(H * 0.5), 0]; };
  function sheetVisible() { if (isDesk()) return 0; const y = detentsY()[detent]; return sheet.offsetHeight - y; }
  function applySheet(y) {
    sheet.style.setProperty('--sheet-y', y + 'px');
    document.documentElement.style.setProperty('--sheet-vis', Math.min(sheet.offsetHeight - y, window.innerHeight * 0.55) + 'px');
    document.body.classList.toggle('sheet-full', !isDesk() && sheet.offsetHeight - y > window.innerHeight * 0.6);
  }
  function setDetent(i) {
    if (isDesk()) return;
    detent = Math.max(0, Math.min(2, i)); applySheet(detentsY()[detent]);
    const t = $('sheetToggle'); t.innerHTML = icon(detent ? 'chevron-down' : 'chevron-up');
    t.setAttribute('aria-expanded', detent ? 'true' : 'false'); t.setAttribute('aria-label', detent ? 'Close the panel' : 'Open the panel');
    sheet.classList.toggle('peek', detent === 0);
  }
  $('sheetToggle').addEventListener('click', () => setDetent(detent ? 0 : 1));
  (function sheetDrag() {
    let st = null;
    const down = (e) => {
      if (isDesk() || (e.target.closest('button') && !e.target.closest('.grip'))) return;
      st = { y0: e.clientY, base: detentsY()[detent], hist: [[e.clientY, performance.now()]], id: e.pointerId, moved: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
      if (!st || e.pointerId !== st.id) return;
      const dy = e.clientY - st.y0;
      if (!st.moved && Math.abs(dy) < 6) return;
      st.moved = true; sheet.classList.add('dragging');
      const ys = detentsY(), lo = ys[2], hi = ys[0];
      let y = st.base + dy;
      if (y < lo) y = lo - Math.sqrt(lo - y) * 4; // rubber-band past the top
      if (y > hi) y = hi + Math.sqrt(y - hi) * 4;
      applySheet(y);
      st.hist.push([e.clientY, performance.now()]); if (st.hist.length > 6) st.hist.shift();
    };
    const up = (e) => {
      if (!st || e.pointerId !== st.id) return;
      sheet.classList.remove('dragging');
      if (!st.moved) { st = null; setDetent(detent ? 0 : 1); return; }
      const h = st.hist, a = h[0], b = h[h.length - 1];
      const v = (b[0] - a[0]) / Math.max(1, b[1] - a[1]) * 1000; // px/s
      const cur = st.base + (e.clientY - st.y0);
      const projected = cur + (v / 1000) * 0.998 / (1 - 0.998); // Apple's momentum projection
      const ys = detentsY();
      let best = 0; ys.forEach((y, i) => { if (Math.abs(y - projected) < Math.abs(ys[best] - projected)) best = i; });
      st = null; setDetent(best);
    };
    [$('grip'), sheet.querySelector('.sheet-head')].forEach((el) => { el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); });
    window.addEventListener('resize', () => setDetent(detent));
  })();

  // ------------------------------------------------------------------ 3D view hookup (app/js/view3d.js, an ES module)
  function scene3d() {
    if (!window.Athar.view3d || $('card3d').hidden) return;
    clearTimeout(scene3d.t);
    scene3d.t = setTimeout(() => { try { window.Athar.view3d.update(sceneSpec()); } catch (e) { console.warn('3D view:', e); } }, 120);
  }
  function sceneSpec() {
    const L_ = S.layers[S.mode];
    let center, half;
    const st = S.analysis && S.focus ? S.analysis.stretches.find((s) => s.id === S.focus) : null;
    const Fa = S.field || S.fields[S.fields.length - 1];
    if (test() && !Fa) { const c = map.getCenter(); center = [c.lng, c.lat]; half = 600; }
    else if (test()) { const F = Fa; center = F.c; const r = Math.abs((F.rot || 0) * Math.PI / 180); half = Math.max(Math.abs(F.w * Math.cos(r)) + Math.abs(F.h * Math.sin(r)), Math.abs(F.w * Math.sin(r)) + Math.abs(F.h * Math.cos(r))) / 2 * 1.04; }
    else if (st) { const b = L.latLngBounds(LL(st.sectionLL.concat(st.detourLL || []))); const c = b.getCenter(); center = [c.lng, c.lat]; half = Math.max(500, Math.min(2500, b.getNorthEast().distanceTo(b.getSouthWest()) * 0.75)); }
    else if (S.route) { const b = L.latLngBounds(DEMO_BOX); const rb = L.latLngBounds(S.route.parts.flat().map((p) => [p[1], p[0]])); const use = S.mode === 'dhafra' && rb.intersects(b) ? b : rb; const c = use.getCenter(); center = [c.lng, c.lat]; half = Math.min(3000, use.getNorthEast().distanceTo(use.getSouthWest()) / 2.4); }
    else { const c = map.getCenter(); center = [c.lng, c.lat]; half = 1500; }
    const box = (() => { const u = geo.toUTM(center), a = geo.toLonLat([u[0] - half, u[1] - half]), b = geo.toLonLat([u[0] + half, u[1] + half]); return L.latLngBounds([a[1], a[0]], [b[1], b[0]]); })();
    const ringOf = (f) => { const g = f.geometry; return g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : []; };
    const habitat = [];
    if (test()) L_.testAreas.forEach((f) => ringOf(f).forEach((r) => habitat.push({ kind: LIST_KIND(f, 'testAreas'), ring: r })));
    else if (S.habitatData) nearHabitat(box).forEach(([t, f]) => { if (t === 'h') ringOf(f).forEach((r) => habitat.push({ kind: 'habitat', ring: r })); });
    const lines = (parts) => (parts || []).map((p) => p.slice());
    return {
      mode: S.mode, center, half,
      habitat, nogo: L_.nogo.flatMap(ringOf), dunes: (L_.dunes || []).flatMap(ringOf), tracks: (S.mode === 'dhafra' ? S.teamTracks : []).concat(L_.tracks).map((f) => f.geometry.coordinates),
      orig: S.route ? lines(S.route.parts) : [], athar: S.athar && S.analysis && S.analysis.stretches.some((s) => s.status === 'suggested') ? lines(S.athar.parts) : [],
      red: S.analysis ? S.analysis.parts.flatMap((p) => p.redOff) : [], option: S.option,
      field: test() && Fa ? ringOfField(Fa) : null,
      title: test() ? 'Test field' : st ? `Detour ${st.id}` : S.route ? 'Crossing zone north of Asab' : 'Al Dhafra',
    };
  }
  function show3d(on) {
    $('card3d').hidden = !on; $('view3dBtn').classList.toggle('on', on);
    if (on) { if (window.Athar.view3d) { window.Athar.view3d.mount($('view3d')); scene3d(); } else $('view3d').innerHTML = '<div class="v3msg">Loading the 3D view…</div>'; }
    else if (window.Athar.view3d) window.Athar.view3d.pause();
  }
  $('view3dBtn').addEventListener('click', () => show3d($('card3d').hidden));
  $('c3close').addEventListener('click', () => show3d(false));
  $('c3expand').addEventListener('click', () => { $('card3d').classList.toggle('big'); setTimeout(() => window.Athar.view3d && window.Athar.view3d.resize(), 280); });
  document.addEventListener('athar:3d-ready', () => {
    renderPalette(); renderLayers(); renderInspector();
    if (!$('card3d').hidden) { window.Athar.view3d.mount($('view3d')); scene3d(); }
  });
  window.AtharApp = { openSaved, loadSaved, addField, deleteField, select, locate, moveSetup, setField, openFieldTools, inField, sceneSpec, state: S, map, show3d, setDetent, chooseOption, focusDetour, decide, openDetourPop, setTool, placeStamp, routeFromField, fitTo, fieldBounds };

  // ------------------------------------------------------------------ start
  setBasemap(S.basemap, true);
  setDetent(0);
  requestAnimationFrame(paintSeg);
  if (!isDesk() || URLP.get('3d') === '0') { /* 3D opens from its button on phones */ } else show3d(true);
  loadData();
})();
