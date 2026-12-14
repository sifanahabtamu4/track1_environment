/* Athar main UI (BUILD_SPEC.md sections 6-8). The route engine and live logic run in app/js/worker.js. */
(function () {
  'use strict';
  const geo = window.Athar.geo;
  const $ = (id) => document.getElementById(id);

  // ------------------------------------------------------------------ constants
  const COLORS = { amber: '#f59e0b', amberDark: '#b45309', red: '#ef4444', purple: '#7c3aed', grey: '#9ca3af', cyan: '#06b6d4', blue: '#2563eb', track: '#60a5fa' };
  const EAD_CREDIT = 'Critical Habitat data: Environment Agency – Abu Dhabi (EAD), Abu Dhabi Baseline Habitat Mapping project, via Abu Dhabi Spatial Data Infrastructure (layer 147). Based on 2011–2013 imagery.';
  const FIXED = {
    dhafra: { cell: 25, habitatCost: 30, corridor: 1000, maxExtra: 2000, mergeGap: 500, margin: 150, warnDist: 500, offRouteDist: 75, offRouteTime: 10, accuracyLimit: 30, cooldown: 15, arrivalDist: 50 },
    walking: { cell: 2, habitatCost: 30, corridor: 60, maxExtra: 150, mergeGap: 30, margin: 10, warnDist: 15, offRouteDist: 20, offRouteTime: 5, accuracyLimit: 15, cooldown: 5, arrivalDist: 12, planMargin: 25, confirm: 3 },
  };
  const DEMO_BOX = [[23.33, 54.49], [23.43, 54.54]]; // S03-S10 of the Asab to Hameem route (Update 3)
  const SPARSE_M = 50; // [ASSUMPTION] see DECISIONS.md
  const STORE = 'athar.v1';

  // ------------------------------------------------------------------ state
  const S = {
    mode: 'dhafra',
    layers: { dhafra: { nogo: [], tracks: [] }, walking: { testAreas: [], nogo: [], tracks: [], markers: [] } },
    settings: { dhafra: { speed: 40, fuel: 20, price: '', trackWidth: 15, start: '', fuelAvail: '' }, walking: { speed: 4.5, fuel: 20, price: '', trackWidth: 2, start: '', fuelAvail: '' } },
    teamTracks: [],
    habitatData: null,
    route: null,       // {name, format, parts: [[[lon, lat]...]], times: [[ms|null]]}
    analysis: null,
    decisions: {},     // stretch id -> 'accepted' | 'rejected'
    revised: null,
    live: null,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && saved.layers) Object.keys(S.layers).forEach((m) => Object.assign(S.layers[m], saved.layers[m] || {}));
    if (saved && saved.settings) Object.keys(S.settings).forEach((m) => Object.assign(S.settings[m], saved.settings[m] || {}));
    if (saved && (saved.mode === 'walking' || saved.mode === 'dhafra')) S.mode = saved.mode;
  } catch (e) { /* ignore broken storage */ }
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify({ mode: S.mode, layers: S.layers, settings: S.settings })); } catch (e) { /* storage full or blocked */ } };
  const habName = () => (S.mode === 'walking' ? 'test areas' : 'Critical Habitat');
  const habNameOne = () => (S.mode === 'walking' ? 'a test area' : 'Critical Habitat');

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
  worker.onerror = (e) => showRouteError('The route engine failed to start: ' + (e.message || 'unknown error') + '. Reload the page.');
  function rpc(type, payload) {
    return new Promise((resolve, reject) => {
      const id = ++rpcId;
      pending.set(id, { resolve, reject });
      worker.postMessage(Object.assign({ type, id }, payload || {}));
    });
  }

  // ------------------------------------------------------------------ formatting
  // habitat figures: km to 2 decimals in Al Dhafra; metres in walking test mode (test areas are tens of metres)
  const km = (m) => (S.mode === 'walking' ? (m < 10 ? m.toFixed(1) : String(Math.round(m))) + ' m' : (m / 1000).toFixed(2) + ' km');
  const len = (m) => (S.mode === 'walking' ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km');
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

  // ------------------------------------------------------------------ map
  // Satellite imagery: Esri Basemap Styles service ("arcgis/imagery") through esri-leaflet-vector, with the API key
  // from app/config.js (Update 4). esri-leaflet adds the Esri attribution itself. If the key is missing or a request
  // fails (invalid key, wrong referrer, free tier used up), the app switches to OpenStreetMap and says so.
  const CFG = window.ATHAR_CONFIG || {};
  const ESRI_KEY = typeof CFG.esriApiKey === 'string' && CFG.esriApiKey.length > 20 && !/PASTE|YOUR[_ ]/i.test(CFG.esriApiKey) ? CFG.esriApiKey : null;
  const IMAGERY_OFF_MSG = 'Satellite imagery unavailable; showing street map';
  const imagery = { ok: !!(ESRI_KEY && window.L && L.esri && L.esri.Vector), why: null, notified: false };
  const osmLayer = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 21, maxNativeZoom: 19, attribution: '© OpenStreetMap contributors' });
  function imageryLayer(onFail) {
    const layer = L.esri.Vector.vectorBasemapLayer('arcgis/imagery', { token: ESRI_KEY });
    let failed = false, timer = null;
    const fail = (why) => { if (failed) return; failed = true; clearTimeout(timer); onFail(why); };
    const hook = () => {
      const gl = layer._maplibreGL && layer._maplibreGL.getMaplibreMap && layer._maplibreGL.getMaplibreMap();
      if (!gl) return false;
      // style or tile request failed (a missing tile, HTTP 404, is not a failure of the service)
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
  const map = L.map('map', { zoomControl: true }).setView([23.30, 54.42], 10);
  const base = { osm: osmLayer(), imagery: null };
  const layerControl = L.control.layers({ 'Street map (OpenStreetMap)': base.osm }, null, { position: 'topright' }).addTo(map);
  function imageryOff(why) {
    imagery.ok = false; imagery.why = why || imagery.why;
    if (base.imagery) {
      if (map.hasLayer(base.imagery)) map.removeLayer(base.imagery);
      layerControl.removeLayer(base.imagery);
      base.imagery = null;
    }
    if (!map.hasLayer(base.osm)) base.osm.addTo(map);
    if (!imagery.notified) { imagery.notified = true; setTimeout(() => banner(IMAGERY_OFF_MSG, 'info', 6000), 0); }
    if (why) console.warn('Satellite imagery off:', why);
  }
  if (imagery.ok) {
    try {
      base.imagery = imageryLayer(imageryOff);
      layerControl.addBaseLayer(base.imagery, 'Satellite (Esri)');
      base.imagery.addTo(map);
    } catch (e) { imageryOff(e.message); }
  } else {
    imageryOff(ESRI_KEY ? 'imagery library not loaded' : 'no API key in app/config.js');
  }
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  // EAD credit on its own line (bottom right, above the imagery/street-map attribution), so the imagery provider's
  // attribution, which esri-leaflet truncates to one line, starts with its own "Powered by Esri".
  const EAD_CREDIT_SHORT = 'Habitat: EAD via ADSDI layer 147 (2011–13 imagery)';
  const EadCredit = L.Control.extend({ options: { position: 'bottomright' }, onAdd() { const d = L.DomUtil.create('div', 'ead-credit leaflet-control'); d.textContent = EAD_CREDIT_SHORT; d.title = EAD_CREDIT; return d; } });
  const eadCredit = new EadCredit();
  L.control.scale({ metric: true, imperial: false, position: 'bottomright' }).addTo(map);
  const NorthArrow = L.Control.extend({ options: { position: 'topleft' }, onAdd() { const d = L.DomUtil.create('div', 'north leaflet-control'); d.innerHTML = '<span class="arrow">▲</span>N'; d.title = 'North is up'; return d; } });
  new NorthArrow().addTo(map);

  function legendHtml(mode) {
    const sw = (style) => `<span class="sw" style="${style}"></span>`;
    const hab = mode === 'walking'
      ? `${sw(`background:${COLORS.amber}55;border:2px dashed ${COLORS.amberDark}`)}Test area (not real habitat)<br>`
      : `${sw(`background:${COLORS.amber}88;border:1px solid ${COLORS.amberDark}`)}EAD Critical Habitat<br>`;
    return '<div class="hdr">Legend ▾</div><div class="items">' + hab +
      `${sw('background:repeating-linear-gradient(45deg,#7c3aed 0 3px,#ede9fe 3px 7px)')}No-go area<br>` +
      `${sw(`border-top:3px dashed ${COLORS.grey};height:0`)}Existing track<br>` +
      `${sw('background:#fff;border:1px solid #111')}Route<br>` +
      `${sw(`background:${COLORS.red}`)}Route inside ${mode === 'walking' ? 'test area' : 'habitat'}<br>` +
      `${sw(`border-top:3px dashed ${COLORS.red};height:0`)}Inside, on existing track<br>` +
      `${sw(`border-top:3px dashed ${COLORS.cyan};height:0`)}Suggested detour<br>` +
      `${sw(`background:${COLORS.blue}`)}Accepted detour<br>` +
      `${sw(`background:${COLORS.track}`)}Recorded GPS track</div>`;
  }
  const Legend = L.Control.extend({
    options: { position: 'bottomleft' },
    onAdd() {
      // Collapsed on screens narrower than 600 px (it would hide about half a phone's map), open on wider screens.
      // Re-applied when the width crosses 600 px (rotation, resized window); a tap toggles it in between.
      const narrow = window.matchMedia('(max-width: 599.98px)');
      const d = L.DomUtil.create('div', 'legend leaflet-control' + (narrow.matches ? ' collapsed' : ''));
      d.innerHTML = legendHtml(S.mode);
      L.DomEvent.disableClickPropagation(d);
      d.addEventListener('click', () => d.classList.toggle('collapsed'));
      const apply = () => d.classList.toggle('collapsed', narrow.matches);
      if (narrow.addEventListener) narrow.addEventListener('change', apply); else narrow.addListener(apply);
      this._div = d;
      return d;
    },
    refresh() { if (this._div) this._div.innerHTML = legendHtml(S.mode); },
  });
  const legend = new Legend().addTo(map);
  const zoomClass = () => map.getContainer().classList.toggle('labels-off', map.getZoom() < 18);
  map.on('zoomend', zoomClass); zoomClass();

  // renderers: canvas for the large habitat layer, SVG (with a hatch pattern) for drawn layers
  const canvasR = L.canvas({ padding: 0.3 });
  const svgR = L.svg({ padding: 0.3 });
  map.addLayer(svgR);
  function addHatch(renderer) {
    const svg = renderer._container;
    if (!svg || svg.querySelector('#nogoHatch')) return;
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    defs.innerHTML = '<pattern id="nogoHatch" patternUnits="userSpaceOnUse" width="9" height="9" patternTransform="rotate(45)">' +
      '<rect width="9" height="9" fill="rgba(124,58,237,0.15)"/><line x1="0" y1="0" x2="0" y2="9" stroke="#7c3aed" stroke-width="3.5"/></pattern>';
    svg.insertBefore(defs, svg.firstChild);
  }
  addHatch(svgR);

  const habitatLayer = L.geoJSON(null, { renderer: canvasR, interactive: false, style: { color: COLORS.amberDark, weight: 1, fillColor: COLORS.amber, fillOpacity: 0.35 } });
  const drawnLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  const detourLayer = L.layerGroup().addTo(map);
  const liveLayer = L.layerGroup().addTo(map);
  const nogoStyle = { renderer: svgR, color: COLORS.purple, weight: 2, fillColor: 'url(#nogoHatch)', fillOpacity: 1 };
  const testStyle = { renderer: svgR, color: COLORS.amberDark, weight: 2.5, dashArray: '7 5', fillColor: COLORS.amber, fillOpacity: 0.3 };
  const trackStyle = { renderer: svgR, color: COLORS.grey, weight: 4, dashArray: '9 7', opacity: 0.95 };

  // ------------------------------------------------------------------ busy / errors
  let busyCount = 0;
  function busy(on, text) { busyCount += on ? 1 : -1; $('busy').textContent = text || 'Working…'; $('busy').hidden = busyCount <= 0; }
  function showRouteError(msg) { const e = $('routeError'); e.textContent = msg; e.hidden = !msg; }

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
      showRouteError('Could not load the habitat data (' + e.message + '). Check your connection and reload.');
    } finally { busy(false); }
    try {
      const res = await fetch('data/asab_tracks.geojson', { cache: 'no-cache' });
      if (res.ok) {
        const d = await res.json();
        S.teamTracks = (d.features || []).filter((f) => f.geometry && /LineString/.test(f.geometry.type));
      }
    } catch (e) { /* no team-traced tracks yet */ }
    await setMode(S.mode, true);
  }

  // ------------------------------------------------------------------ mode
  async function setMode(mode, initial) {
    if (S.live) { alert('Stop the trip before switching mode.'); return; }
    // Update 5: a route belongs to one mode; switching mode clears it (after asking), with its detours, results and live display
    if (!initial && S.route && !confirm('Switching mode clears the current route. Continue?')) return;
    S.mode = mode;
    persist();
    document.body.classList.toggle('mode-dhafra', mode === 'dhafra');
    document.body.classList.toggle('mode-walking', mode === 'walking');
    document.querySelectorAll('.mode-switch button').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    if (mode === 'dhafra') { habitatLayer.addTo(map); eadCredit.addTo(map); }
    else { map.removeLayer(habitatLayer); eadCredit.remove(); }
    $('modeNote').innerHTML = mode === 'dhafra'
      ? '<b>Al Dhafra mode.</b> EAD Critical Habitat (amber) for the Asab demo area: 54.25–54.60°E, 22.87–23.53°N. Routes outside it are not checked there.'
      : '<b>Test area mode.</b> Draw test protected areas and no-go areas, or load a saved file so every tester has the same areas. Test areas are <b>not real habitat</b>. Walking settings are used.';
    legend.refresh();
    fillSettings();
    renderLayers();
    if (!initial) clearRoute(); else clearAnalysis();
    await pushLayers();
  }
  function clearRoute() {
    checkSeq++; // ignore a check still running for the old route
    S.route = null;
    $('routeInfo').textContent = '';
    $('routeFile').value = '';
    $('checkBtn').disabled = true;
    showRouteError('');
    liveLayer.clearLayers();
    clearAnalysis();
  }
  async function pushLayers() {
    const L_ = S.layers[S.mode];
    const tracks = (S.mode === 'dhafra' ? S.teamTracks : []).concat(L_.tracks);
    await rpc('setLayers', { mode: S.mode, testAreas: L_.testAreas || [], nogo: L_.nogo, tracks, overrides: { trackHalfWidth: Number(S.settings[S.mode].trackWidth) || 0 } });
  }

  // ------------------------------------------------------------------ settings
  function fillSettings() {
    const st = S.settings[S.mode];
    $('setSpeed').value = st.speed; $('setFuel').value = st.fuel; $('setPrice').value = st.price; $('setTrackWidth').value = st.trackWidth; $('setStart').value = st.start || ''; $('setFuelAvail').value = st.fuelAvail;
    const f = FIXED[S.mode];
    $('fixedSettings').innerHTML = `Fixed engine settings (${S.mode === 'walking' ? 'walking test' : 'Al Dhafra'}): cell ${f.cell} m, habitat cost ${f.habitatCost}×, corridor ${f.corridor} m, max extra ${f.maxExtra} m, merge gap ${f.mergeGap} m, margin ${f.margin} m. ` +
      (f.planMargin ? `Detours keep ${f.planMargin} m clear of test areas and no-go areas. ` : '') +
      `Live: warning ${f.warnDist} m${f.planMargin ? ' (distance only)' : ' (when heading toward)'}, off-route ${f.offRouteDist} m for ${f.offRouteTime} s, GPS accuracy limit ${f.accuracyLimit} m, cooldown ${f.cooldown} s, arrival ${f.arrivalDist} m` +
      (f.confirm ? `; warnings and inside alerts need ${f.confirm} readings in a row.` : '.');
  }
  ['setSpeed', 'setFuel', 'setPrice', 'setStart', 'setFuelAvail'].forEach((id) => $(id).addEventListener('change', () => {
    const st = S.settings[S.mode];
    st.speed = Math.max(0.5, Number($('setSpeed').value) || st.speed);
    st.fuel = Math.max(0.1, Number($('setFuel').value) || st.fuel);
    st.price = $('setPrice').value === '' ? '' : Math.max(0, Number($('setPrice').value));
    st.start = $('setStart').value || '';
    st.fuelAvail = $('setFuelAvail').value === '' ? '' : Math.max(0, Number($('setFuelAvail').value));
    persist(); renderDetours(); if (S.analysis) renderCheck();
  }));
  $('setTrackWidth').addEventListener('change', async () => {
    S.settings[S.mode].trackWidth = Math.max(0, Number($('setTrackWidth').value) || 0);
    persist(); await pushLayers(); if (S.route) runCheck();
  });

  // ------------------------------------------------------------------ drawn layers
  function layerSummary() {
    const L_ = S.layers[S.mode];
    const parts = [];
    if (S.mode === 'walking') parts.push(`${L_.testAreas.length} test area(s)`);
    parts.push(`${L_.nogo.length} no-go area(s)`);
    const team = S.mode === 'dhafra' ? S.teamTracks.length : 0;
    parts.push(`${L_.tracks.length + team} existing track(s)${team ? ` (${team} traced by the team)` : ''}`);
    $('layerInfo').textContent = 'On the map: ' + parts.join(', ') + '. Tap a drawn shape to delete it.';
  }
  function deletable(layer, list, idx, label) {
    const btn = document.createElement('button');
    btn.className = 'btn small danger'; btn.textContent = 'Delete ' + label;
    btn.addEventListener('click', async () => { list.splice(idx, 1); persist(); map.closePopup(); renderLayers(); await pushLayers(); if (S.route) runCheck(); });
    const div = document.createElement('div');
    div.innerHTML = `<b>${esc(label)}</b><br>`; div.appendChild(btn);
    layer.bindPopup(div);
  }
  function renderLayers() {
    drawnLayer.clearLayers();
    const L_ = S.layers[S.mode];
    if (S.mode === 'walking') {
      L_.testAreas.forEach((f, i) => {
        const l = L.geoJSON(f, { style: testStyle }).addTo(drawnLayer);
        l.bindTooltip((f.properties && f.properties.name ? esc(f.properties.name) + '<br>' : '') + 'Test area (not real habitat)', { permanent: true, direction: 'center', className: 'test-label' });
        deletable(l, L_.testAreas, i, 'test area');
      });
      (L_.markers || []).forEach((f) => {
        const c = f.geometry.coordinates;
        L.circleMarker([c[1], c[0]], { radius: 7, color: '#111', weight: 2, fillColor: '#fff', fillOpacity: 1 }).bindTooltip(esc(f.properties.name || 'Marker'), { permanent: true, direction: 'right', className: 'marker-label' }).addTo(drawnLayer);
      });
    }
    L_.nogo.forEach((f, i) => { const l = L.geoJSON(f, { style: nogoStyle }).addTo(drawnLayer); deletable(l, L_.nogo, i, 'no-go area'); });
    (S.mode === 'dhafra' ? S.teamTracks : []).forEach((f) => L.geoJSON(f, { style: trackStyle }).bindTooltip('Existing track (traced by the team)').addTo(drawnLayer));
    L_.tracks.forEach((f, i) => { const l = L.geoJSON(f, { style: trackStyle }).addTo(drawnLayer); deletable(l, L_.tracks, i, 'existing track'); });
    layerSummary();
  }
  $('saveLayersBtn').addEventListener('click', async () => {
    if (S.mode === 'walking' && dropAccidental()) { persist(); renderLayers(); await pushLayers(); if (S.route) runCheck(); }
    const L_ = S.layers[S.mode];
    const features = [].concat(L_.testAreas || [], L_.nogo, L_.tracks, L_.markers || []);
    const fc = { type: 'FeatureCollection', name: `Athar layers (${S.mode === 'walking' ? 'test area mode' : 'Al Dhafra'})`,
      athar: { kind: 'athar-layers', mode: S.mode, saved: new Date().toISOString(), note: S.mode === 'walking' ? 'Test areas are not real habitat.' : 'User-drawn layers.' }, features };
    download(`athar-layers-${S.mode === 'walking' ? 'test-areas' : 'al-dhafra'}.geojson`, JSON.stringify(fc, null, 1), 'application/geo+json');
  });
  async function importLayers(data, sourceName) {
    let features = [];
    if (data && data.type === 'FeatureCollection') features = data.features || [];
    else if (data && data.type === 'Feature') features = [data];
    else if (data && data.type && data.coordinates) features = [{ type: 'Feature', properties: {}, geometry: data }];
    else throw new Error('This file is not GeoJSON.');
    const hasTest = features.some((f) => f.properties && f.properties.layer === 'test_area') || (data.athar && data.athar.mode === 'walking');
    if (hasTest && S.mode !== 'walking') {
      if (!confirm('This file contains test areas. Switch to Test area mode to load it?')) return;
      await setMode('walking');
      if (S.mode !== 'walking') return;
    }
    const L_ = S.layers[S.mode];
    const existing = (L_.testAreas || []).length + L_.nogo.length + L_.tracks.length;
    if (existing && !confirm(`Replace the ${existing} shape(s) you have now with the ones in ${sourceName}?`)) return;
    const next = { testAreas: [], nogo: [], tracks: [], markers: [] };
    let skipped = 0;
    for (const f of features) {
      const g = f && f.geometry;
      if (!g) { skipped++; continue; }
      const props = Object.assign({}, f.properties || {});
      const layer = props.layer;
      if (/Polygon/.test(g.type)) {
        if (layer === 'nogo' || (S.mode === 'dhafra' && layer !== 'test_area')) { props.layer = 'nogo'; next.nogo.push({ type: 'Feature', properties: props, geometry: g }); }
        else if (S.mode === 'walking') { props.layer = 'test_area'; next.testAreas.push({ type: 'Feature', properties: props, geometry: g }); }
        else skipped++;
      } else if (/LineString/.test(g.type)) { props.layer = 'track'; next.tracks.push({ type: 'Feature', properties: props, geometry: g }); }
      else if (g.type === 'Point' && S.mode === 'walking') next.markers.push({ type: 'Feature', properties: props, geometry: g });
      else skipped++;
    }
    if (S.mode === 'walking') { L_.testAreas = next.testAreas; L_.markers = next.markers; }
    L_.nogo = next.nogo; L_.tracks = next.tracks;
    if (S.mode === 'walking') dropAccidental();
    persist(); renderLayers(); await pushLayers();
    const b = L.featureGroup(drawnLayer.getLayers()).getBounds();
    if (b.isValid()) map.fitBounds(b.pad(0.3));
    if (skipped) alert(`${skipped} feature(s) in the file were not used (unsupported type for this mode).`);
    if (S.route) runCheck();
  }
  $('layersFile').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try { await importLayers(JSON.parse(await file.text()), file.name); }
    catch (err) { alert('Could not load that file: ' + err.message); }
  });
  $('exampleAreasBtn').addEventListener('click', async () => {
    try { const r = await fetch('data/test_areas/example_test_areas.geojson'); await importLayers(await r.json(), 'the example file'); }
    catch (err) { alert('Could not load the example: ' + err.message); }
  });
  $('clearLayersBtn').addEventListener('click', async () => {
    if (!confirm('Delete all shapes you drew in this mode?')) return;
    const L_ = S.layers[S.mode];
    L_.nogo = []; L_.tracks = []; if (S.mode === 'walking') { L_.testAreas = []; L_.markers = []; }
    persist(); renderLayers(); await pushLayers(); if (S.route) runCheck();
  });

  // ------------------------------------------------------------------ drawing tool
  const draw = { kind: null, pts: [], temp: L.layerGroup().addTo(map) };
  const DRAW_HINT = { route: 'Tap the map to add route points in order', nogo: 'Tap the corners of the no-go area', testarea: 'Tap the corners of the test area', track: 'Tap along the existing track' };
  const DRAW_BTN = { route: 'drawRouteBtn', nogo: 'drawNogoBtn', testarea: 'drawTestAreaBtn', track: 'drawTrackBtn' };
  function startDraw(kind) {
    if (S.live) return;
    stopDraw();
    draw.kind = kind; draw.pts = [];
    $('drawHint').textContent = DRAW_HINT[kind];
    $('drawbar').hidden = false;
    $(DRAW_BTN[kind]).classList.add('active-tool');
    map.doubleClickZoom.disable();
    map.getContainer().style.cursor = 'crosshair';
    if (window.innerWidth < 900) document.body.classList.add('panel-min'), setTimeout(() => map.invalidateSize(), 50);
  }
  function stopDraw() {
    if (draw.kind) $(DRAW_BTN[draw.kind]).classList.remove('active-tool');
    draw.kind = null; draw.pts = []; draw.temp.clearLayers();
    $('drawbar').hidden = true;
    map.doubleClickZoom.enable();
    map.getContainer().style.cursor = '';
  }
  function redrawTemp() {
    draw.temp.clearLayers();
    const ll = draw.pts.map((p) => [p[1], p[0]]);
    const polygon = draw.kind === 'nogo' || draw.kind === 'testarea';
    const color = draw.kind === 'nogo' ? COLORS.purple : draw.kind === 'testarea' ? COLORS.amberDark : draw.kind === 'track' ? COLORS.grey : '#fff';
    if (ll.length >= 2) (polygon ? L.polygon(ll, { color, weight: 3, dashArray: '6 4', fillOpacity: 0.15, interactive: false }) : L.polyline(ll, { color, weight: 4, interactive: false })).addTo(draw.temp);
    ll.forEach((p) => L.circleMarker(p, { radius: 5, color: '#111', weight: 2, fillColor: color, fillOpacity: 1, interactive: false }).addTo(draw.temp));
  }
  map.on('click', (e) => {
    if (!draw.kind) return;
    draw.pts.push([+e.latlng.lng.toFixed(7), +e.latlng.lat.toFixed(7)]);
    redrawTemp();
  });
  $('drawUndo').addEventListener('click', () => { draw.pts.pop(); redrawTemp(); });
  $('drawCancel').addEventListener('click', () => { stopDraw(); document.body.classList.remove('panel-min'); setTimeout(() => map.invalidateSize(), 50); });
  $('drawFinish').addEventListener('click', async () => {
    const kind = draw.kind, pts = draw.pts.slice();
    const polygon = kind === 'nogo' || kind === 'testarea';
    if (pts.length < (polygon ? 3 : 2)) { alert(polygon ? 'Tap at least 3 corners.' : 'Tap at least 2 points.'); return; }
    if (polygon) {
      const ring = pts.concat([pts[0]]);
      const f = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
      if (window.turf && turf.kinks(f).features.length) { alert('The outline crosses itself. Undo some points or redraw it.'); return; }
      const L_ = S.layers[S.mode];
      if (kind === 'nogo') { f.properties = { layer: 'nogo', name: `No-go area ${L_.nogo.length + 1}` }; L_.nogo.push(f); }
      else {
        f.properties = { layer: 'test_area', name: `Test area ${String.fromCharCode(65 + (L_.testAreas.length % 26))}` };
        if (window.turf && Math.sqrt(turf.area(f)) < 20) alert('Note: this test area is small. Section 10 asks for areas at least about 20–30 m across, because phone GPS error is 5–10 m.');
        L_.testAreas.push(f);
      }
    } else if (kind === 'track') {
      const L_ = S.layers[S.mode];
      L_.tracks.push({ type: 'Feature', properties: { layer: 'track', name: `Existing track ${L_.tracks.length + 1}` }, geometry: { type: 'LineString', coordinates: pts } });
    }
    stopDraw();
    document.body.classList.remove('panel-min'); setTimeout(() => map.invalidateSize(), 50);
    if (kind === 'route') { setRoute({ name: 'Drawn route', format: 'drawn', parts: [pts], times: [pts.map(() => null)] }); return; }
    persist(); renderLayers(); await pushLayers(); if (S.route) runCheck();
  });
  $('drawRouteBtn').addEventListener('click', () => startDraw('route'));
  $('drawNogoBtn').addEventListener('click', () => startDraw('nogo'));
  $('drawTestAreaBtn').addEventListener('click', () => startDraw('testarea'));
  $('drawTrackBtn').addEventListener('click', () => startDraw('track'));

  // ------------------------------------------------------------------ route
  $('routeFile').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    showRouteError('');
    try {
      const parsed = geo.parseRouteText(await file.text(), file.name);
      setRoute({ name: parsed.name || file.name, file: file.name, format: parsed.format,
        parts: parsed.parts.map((pts) => pts.map((p) => [p.lon, p.lat])), times: parsed.parts.map((pts) => pts.map((p) => p.time || null)) });
    } catch (err) {
      showRouteError(err instanceof geo.RouteFileError ? err.message : 'Could not read this file: ' + err.message);
    }
  });
  function setRoute(route) {
    S.route = route;
    showRouteError('');
    const n = route.parts.reduce((a, p) => a + p.length, 0);
    $('routeInfo').textContent = `${route.name} · ${route.format.toUpperCase()} · ${route.parts.length} part(s), ${n} points`;
    $('checkBtn').disabled = false;
    clearAnalysis();
    drawRoute();
    // Demo default (Update 3): a route through S03-S10 of the Asab drive opens on that zone
    const b = L.latLngBounds(route.parts.flat().map((p) => [p[1], p[0]]));
    const demo = L.latLngBounds(DEMO_BOX);
    const passes = S.mode === 'dhafra' && route.parts.some((pts) => pts.some((p) => demo.contains([p[1], p[0]])));
    map.fitBounds(passes ? demo : b.pad(0.15));
    runCheck();
  }
  function drawRoute() {
    routeLayer.clearLayers();
    if (!S.route) return;
    for (const pts of S.route.parts) {
      const ll = pts.map((p) => [p[1], p[0]]);
      L.polyline(ll, { color: '#111827', weight: 7, opacity: 0.7, interactive: false }).addTo(routeLayer);
      L.polyline(ll, { color: '#ffffff', weight: 3.5, interactive: false }).addTo(routeLayer);
    }
    const a = S.analysis;
    if (!a) return;
    for (const p of a.parts) {
      p.redOff.forEach((l) => L.polyline(l.map((q) => [q[1], q[0]]), { color: COLORS.red, weight: 6, interactive: false }).addTo(routeLayer));
      p.redOn.forEach((l) => L.polyline(l.map((q) => [q[1], q[0]]), { color: COLORS.red, weight: 6, dashArray: '8 7', interactive: false })
        .bindTooltip('On existing track: low added impact', { sticky: true }).addTo(routeLayer));
      p.nogo.forEach((l) => L.polyline(l.map((q) => [q[1], q[0]]), { color: COLORS.purple, weight: 7, interactive: false }).addTo(routeLayer));
    }
  }
  function clearAnalysis() {
    S.analysis = null; S.decisions = {}; S.revised = null;
    detourLayer.clearLayers();
    $('checkResults').hidden = true; $('checkEmpty').hidden = false;
    $('detourList').innerHTML = ''; $('detourSummary').innerHTML = ''; $('detourEmpty').hidden = false;
    $('responsibility').checked = false; $('exportBtn').disabled = true;
    $('exportSummary').textContent = 'Check a route and review its detours first.';
    drawRoute();
  }
  $('checkBtn').addEventListener('click', () => runCheck());

  let checkSeq = 0;
  async function runCheck() {
    if (!S.route) return;
    const seq = ++checkSeq;
    busy(true, 'Checking route and finding detours…');
    try {
      const a = await rpc('analyse', { parts: S.route.parts });
      if (seq !== checkSeq) return;
      S.analysis = a; S.decisions = {};
      drawRoute(); renderCheck(); renderDetours(); await updateRevised();
      selectTab('check');
    } catch (err) {
      showRouteError('The check failed: ' + err.message);
    } finally { busy(false); }
  }

  // ------------------------------------------------------------------ sunset and fuel range (section 6, optional extras)
  // Sunset from the standard low-precision solar position formulas (NOAA / Meeus), apparent sunset at -0.833 deg.
  function sunsetAt(date, lat, lon) {
    const rad = Math.PI / 180, J2000 = 2451545;
    const d = date.valueOf() / 86400000 + 2440587.5 - J2000; // days since J2000.0
    const lw = -lon * rad, phi = lat * rad;
    const n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
    const ds = 0.0009 + lw / (2 * Math.PI) + n;
    const M = rad * (357.5291 + 0.98560028 * ds);
    const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    const Lsun = M + C + rad * 102.9372 + Math.PI;
    const dec = Math.asin(Math.sin(rad * 23.4397) * Math.sin(Lsun));
    const cosW = (Math.sin(rad * -0.833) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
    if (cosW < -1 || cosW > 1) return null;
    const a = 0.0009 + (Math.acos(cosW) + lw) / (2 * Math.PI) + n;
    const Jset = J2000 + a + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * Lsun);
    return new Date((Jset - 2440587.5) * 86400000);
  }
  function tripChecks() {
    if (!S.route || !S.analysis) return '';
    const st = S.settings.dhafra;
    const parts = S.revised && S.revised.accepted.length ? S.revised.parts : S.route.parts;
    const lengthM = S.revised && S.revised.accepted.length ? S.revised.after.length : S.analysis.totals.length;
    const which = S.revised && S.revised.accepted.length ? 'revised route' : 'route';
    const hours = lengthM / 1000 / st.speed;
    const drive = `Driving time for the ${which}: about ${hours < 1 ? Math.round(hours * 60) + ' min' : hours.toFixed(1) + ' h'} at ${st.speed} km/h (estimate).`;
    let h;
    if (!st.start) {
      h = `<div class="small">${drive} Enter a planned start time under Trip settings to check it against sunset.</div>`;
    } else {
      const start = new Date();
      const [hh, mm] = st.start.split(':').map(Number);
      start.setHours(hh, mm, 0, 0);
      const finish = new Date(start.valueOf() + hours * 3600000);
      const lastPart = parts[parts.length - 1], end = lastPart[lastPart.length - 1];
      const sunset = sunsetAt(start, end[1], end[0]);
      const hm = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      h = `<div class="small">${drive} Start ${hm(start)}, finish about ${hm(finish)}${sunset ? `; sunset at the end point about ${hm(sunset)}` : ''}.</div>`;
      if (sunset && start >= sunset) h += `<div class="warn-box"><b>Starts after sunset</b> (${hm(sunset)}): the whole trip would be in the dark.</div>`;
      else if (sunset && finish > sunset) h += `<div class="warn-box"><b>Likely to finish after dark.</b> At ${st.speed} km/h the ${which} probably ends about ${Math.round((finish - sunset) / 60000)} min after sunset (${hm(sunset)}). Start earlier or shorten the trip.</div>`;
    }
    if (st.fuelAvail !== '' && Number(st.fuelAvail) > 0) {
      const need = lengthM / 1000 * st.fuel / 100, usable = Number(st.fuelAvail) * 0.75;
      h += need > usable
        ? `<div class="warn-box"><b>Fuel range:</b> the ${which} needs about ${need.toFixed(1)} L at ${st.fuel} L/100 km (estimate), more than the ${usable.toFixed(1)} L available after a 25% reserve.</div>`
        : `<div class="small">Fuel: about ${need.toFixed(1)} L needed (estimate); ${usable.toFixed(1)} L usable after a 25% reserve.</div>`;
    }
    return h;
  }

  // ------------------------------------------------------------------ Test area guards (Update 6)
  // Warnings, not blocks: a test that cannot work (ends inside a planning zone, tiny areas, a very short walk),
  // and test areas that look drawn by accident (very large, or far from all the others).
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
    const sets = [['test area', W.testAreas || []], ['no-go area', W.nogo || []]].filter(([, fs]) => fs.length).map(([k, fs]) => [k, geo.polySetFromFeatures(fs)]);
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
  /** Test areas that look accidental: more than 1 km across, or more than 5 km from the main group of areas.
   *  Sizes and gaps use each area's convex outline, so a large imported file stays fast; an outline can only
   *  make an area look closer than it is, never farther, so this adds no false "far" flags. */
  function accidentalAreas(feats) {
    const info = feats.map((f, i) => {
      const hull = geo.convexHull(ringsUTM(f).flat());
      const xs = hull.map((p) => p[0]), ys = hull.map((p) => p[1]);
      return { i, name: areaName(f, i), hull, ring: hull.concat(hull.slice(0, 1)), bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], across: geo.diameter(hull) };
    }).filter((a) => a.hull.length);
    const gap = (a, b) => Math.hypot(Math.max(0, b.bb[0] - a.bb[2], a.bb[0] - b.bb[2]), Math.max(0, b.bb[1] - a.bb[3], a.bb[1] - b.bb[3])); // never more than the true distance
    const dist = (a, b) => (a.hull.length < 3 || b.hull.length < 3 ? Math.min(...a.hull.map((p) => Math.min(...b.hull.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))))) : geo.ringDistance(a.ring, b.ring));
    const within = (a, b, d) => gap(a, b) <= d && (Math.hypot(a.hull[0][0] - b.hull[0][0], a.hull[0][1] - b.hull[0][1]) <= d || dist(a, b) <= d);
    const nearest = (a, others) => { // smallest distance from a to any of others, checking the closest boxes first
      let best = Infinity;
      for (const o of others.map((o) => [gap(a, o), o]).sort((p, q) => p[0] - q[0])) { if (o[0] >= best) break; best = Math.min(best, dist(a, o[1])); }
      return best;
    };
    const big = info.filter((a) => a.across > 1000), rest = info.filter((a) => a.across <= 1000);
    // group the other areas, linking any two within 5 km (union-find); the largest group is the main one (none on a tie)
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
  /** Ask about each accidental-looking test area (one question for all when there are more than 3); delete the ones confirmed. Returns how many were deleted. */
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

  // ------------------------------------------------------------------ check results
  function renderCheck() {
    const a = S.analysis, t = a.totals, sp = a.spacing, test = S.mode === 'walking';
    // a drawn route is the plan itself (straight lines between taps), so point spacing says nothing about accuracy
    const sparse = sp.median > SPARSE_M && S.route.format !== 'drawn';
    const approx = sparse ? '≈ ' : '';
    const pct = t.length ? (100 * t.total / t.length).toFixed(1) : '0.0';
    const noAreas = test && !(S.layers.walking.testAreas || []).length;
    let h = '';
    if (noAreas && t.total === 0 && !t.nogoEntered) {
      h += '<div class="info-box"><b>No test areas yet.</b> Draw test areas or load the example (Plan tab), then check again.</div>';
    } else if (t.total === 0 && !t.nogoEntered && t.outsideCoverage > 1) {
      h += `<div class="info-box"><b>No habitat crossed inside the data area</b>, but ${len(t.outsideCoverage)} of the route is outside it and was not checked.</div>`;
    } else if (t.total === 0 && !t.nogoEntered) {
      h += `<div class="ok-box">✓ Checked: no ${test ? 'test area' : 'habitat'} crossed</div>`;
    } else if (t.total === 0) {
      h += `<div class="headline bad">Route enters a no-go area</div><div class="small">No ${test ? 'test area' : 'habitat'} crossed.</div>`;
    } else if (!t.tracksLoaded) {
      h += `<div class="headline bad">${km(t.total)} inside ${habName()}</div>`;
      h += '<div class="muted small">Existing tracks: none loaded, so the on/off-track split is not available.</div>';
    } else {
      h += `<div class="headline bad">${approx}${km(t.off)} of ${habName()} crossed off existing tracks</div>`;
      h += '<div class="split3">' +
        `<div><span class="lbl">Total inside</span><b>${km(t.total)}</b><span class="lbl">${pct}% of route</span></div>` +
        `<div><span class="lbl">On existing tracks</span><b>${approx}${km(t.on)}</b><span class="lbl">${sparse ? 'unreliable' : 'low added impact'}</span></div>` +
        `<div class="head"><span class="lbl">Off tracks</span><b>${approx}${km(t.off)}</b><span class="lbl">${sparse ? 'unreliable' : 'headline'}</span></div></div>`;
    }
    if (test) walkingGuards(t).forEach((w) => { h += `<div class="warn-box">${esc(w)}</div>`; });
    if (sparse) h += `<div class="warn-box">Sparse GPS track: one point every ~${Math.round(sp.median)} m. Crossing figures are approximate, and the on-track/off-track split is unreliable.</div>`;
    if (t.outsideCoverage > 1) h += `<div class="warn-box">${len(t.outsideCoverage)} of this route is outside the area Athar has habitat data for (the Asab demo area). Habitat there is <b>not checked</b>.</div>`;
    if (t.startsOrEndsInside) h += `<div class="warn-box">The route starts or ends inside ${habNameOne()}. No detour can avoid crossing it there; the shortest crossing is suggested.</div>`;
    if (t.nogoEntered) h += '<div class="warn-box">The route enters a no-go area (purple on the map). A detour around it is suggested where possible.</div>';
    if (t.on > 0) h += `<div class="info-box"><b>On existing track: low added impact.</b> ${approx}${km(t.on)} of the crossings run along existing tracks (dashed red). No detours are suggested there.</div>`;
    h += '<div class="figs">' +
      `<div>Route length</div><div>${len(t.length)}</div>` +
      `<div>Inside ${habName()}</div><div>${km(t.total)} (${pct}%)</div>` +
      `<div>${test ? 'Test areas' : 'Habitat patches'} crossed</div><div>${t.patches}</div>` +
      `<div>Within ${t.nearDist} m of ${test ? 'test areas' : 'habitat'}</div><div>${len(t.withinNear)}</div>` +
      (S.route.parts.length > 1 ? `<div>Route parts (gaps not counted)</div><div>${S.route.parts.length}</div>` : '') +
      `<div>GPS point spacing (median / 90%)</div><div>${Math.round(sp.median)} m / ${Math.round(sp.p90)} m</div></div>`;
    const sug = a.stretches.filter((s) => s.status === 'suggested').length;
    if (a.stretches.length) h += `<button type="button" class="btn primary big" id="goDetours">Review detours (${sug} suggested, ${a.stretches.length - sug} without a safe detour)</button>`;
    if (!test) h += tripChecks();
    if (!test) {
      h += '<div class="info-box">EAD habitat map based on 2011–2013 imagery. Habitat edges are not accurate to the metre: use the data at the scale it was mapped.</div>';
    }
    h += '<div class="muted small">A GPS track cannot show whether a vehicle followed an existing track. Figures here are for planning; the official figure comes from <code>analysis/route_habitat_check.py</code>.</div>';
    $('checkResults').innerHTML = h;
    $('checkResults').hidden = false; $('checkEmpty').hidden = true;
    const g = $('goDetours'); if (g) g.addEventListener('click', () => selectTab('detours'));
  }

  // ------------------------------------------------------------------ detours
  function costLine(extraM) {
    const st = S.settings[S.mode];
    const hours = extraM / 1000 / st.speed;
    const litres = extraM / 1000 * st.fuel / 100;
    if (S.mode === 'walking') return `Extra time: <b>${fmtTime(hours)}</b> at ${st.speed} km/h`;
    let s = `Extra time: <b>${fmtTime(hours)}</b> at ${st.speed} km/h · Extra fuel: <b>${litres >= 0 ? '+' : '−'}${Math.abs(litres).toFixed(2)} L</b> <span class="tag">estimate</span>`;
    if (st.price !== '' && st.price !== undefined && !isNaN(Number(st.price)) && Number(st.price) > 0) s += ` (${litres >= 0 ? '+' : '−'}${Math.abs(litres * Number(st.price)).toFixed(2)} AED)`;
    return s;
  }
  // Update 6: flag a detour much longer than the stretch it replaces (display only; the engine is unchanged)
  function longDetourLine(st) {
    const ratio = st.sectionLength > 0 && st.detourLength ? st.detourLength / st.sectionLength : 0;
    return ratio > 2 ? `<div class="warn-box">This detour is ${ratio.toFixed(1)} times longer than the stretch it replaces. Check it carefully before accepting.</div>` : '';
  }
  function renderDetours() {
    const a = S.analysis;
    const list = $('detourList');
    list.innerHTML = '';
    detourLayer.clearLayers();
    if (!a) return;
    $('detourEmpty').hidden = true;
    if (!a.stretches.length) { $('detourSummary').innerHTML = `<div class="ok-box">✓ No ${habName()} crossed${a.totals.tracksLoaded ? ' off existing tracks' : ''}: no detours needed.</div>`; return; }
    const sug = a.stretches.filter((s) => s.status === 'suggested');
    const acc = sug.filter((s) => S.decisions[s.id] === 'accepted').length, rej = sug.filter((s) => S.decisions[s.id] === 'rejected').length;
    let sh = `<div class="small">${sug.length} detour(s) suggested · <b>${acc} accepted</b> · ${rej} rejected · ${sug.length - acc - rej} not reviewed yet</div>`;
    if (S.revised) {
      const b = a.totals, r = S.revised.after, extra = r.length - b.length;
      sh += `<div class="figs"><div>Revised route length</div><div>${len(r.length)} (${signed(extra)})</div>` +
        `<div>Inside ${habName()} after</div><div>${km(r.total)}</div>` +
        (b.tracksLoaded ? `<div>Off existing tracks after</div><div>${km(r.off)}</div>` : '') + `</div><div class="small">${costLine(extra)}</div>`;
    }
    sh += `<div class="muted small">Why some crossings remain: with ${S.mode === 'walking' ? 'test areas' : 'habitat'} costing 30× open ground, a detour more than about 30 times longer than the stretch it avoids is not worth it, and every detour is capped at the maximum extra distance (${FIXED[S.mode].maxExtra} m). This is deliberate.</div>`;
    $('detourSummary').innerHTML = sh;
    for (const st of a.stretches) {
      const li = document.createElement('li');
      const dec = S.decisions[st.id];
      li.className = st.status !== 'suggested' ? 'none' : dec || 'pending';
      const where = `from route km ${(st.start / 1000).toFixed(2)}` + (S.route.parts.length > 1 ? ` (part ${st.part + 1})` : '');
      if (st.status === 'suggested') {
        const avoided = st.insideBefore - st.insideAfter;
        li.innerHTML = `<div class="t">Detour ${st.id} <span class="status ${dec || 'pending'}">${dec || 'not reviewed'}</span></div>` +
          `<div class="muted small">${where}</div>` +
          (avoided >= 0 ? `<div>${S.mode === 'walking' ? 'Test area' : 'Habitat'} avoided: <b>${fmtM(avoided)}</b> (${fmtM(st.insideBefore)} → ${fmtM(st.insideAfter)})</div>`
            : `<div>Adds <b>${fmtM(-avoided)}</b> of ${habName()} (${fmtM(st.insideBefore)} → ${fmtM(st.insideAfter)})</div>`) +
          (st.nogoBefore > 0 ? `<div>Takes the route out of a no-go area (${fmtM(st.nogoBefore)} inside it now)</div>` : '') +
          (st.clearanceAfter !== undefined ? `<div>Closest approach to a test area or no-go area: ${Math.round(st.clearanceBefore)} m → <b>${Math.round(st.clearanceAfter)} m</b></div>` : '') +
          `<div>Extra distance: <b>${signed(st.extra)}</b></div><div class="small">${costLine(st.extra)}</div>` + longDetourLine(st) +
          (st.insideAfter > 0.5 ? `<div class="small">Still crosses ${fmtM(st.insideAfter)}: no way round within the corridor there.</div>` : '') +
          '<span class="untested">Untested ground: check terrain</span>' +
          '<div class="actions"><button type="button" class="btn small" data-act="review">Review side by side</button>' +
          '<button type="button" class="btn small" data-act="reject">Reject</button><button type="button" class="btn small primary" data-act="accept">Accept</button></div>';
        li.querySelector('[data-act=review]').addEventListener('click', () => openReview(st.id));
        li.querySelector('[data-act=accept]').addEventListener('click', () => decide(st.id, 'accepted'));
        li.querySelector('[data-act=reject]').addEventListener('click', () => decide(st.id, 'rejected'));
        const style = dec === 'accepted' ? { color: COLORS.blue, weight: 5 } : dec === 'rejected' ? { color: COLORS.grey, weight: 2, dashArray: '3 6' } : { color: COLORS.cyan, weight: 5, dashArray: '10 7' };
        L.polyline(st.detourLL.map((q) => [q[1], q[0]]), style).bindTooltip(`Detour ${st.id}: ${dec || 'not reviewed'}`).on('click', () => openReview(st.id)).addTo(detourLayer);
      } else {
        li.innerHTML = `<div class="t">Stretch ${st.id}: No safe detour found</div><div class="muted small">${where}</div>` +
          `<div>${st.nogoBefore > 0 ? 'No-go area and habitat' : (S.mode === 'walking' ? 'Test area' : 'Habitat')} on this stretch: ${fmtM(st.insideBefore + (st.nogoBefore || 0))}. Reason: ${esc(st.reason || 'no path')}. Route unchanged here.</div>`;
      }
      list.appendChild(li);
    }
  }
  async function decide(id, d) {
    S.decisions[id] = d;
    await updateRevised();
    renderDetours();
    if (!$('modal').hidden && review.id === id) renderReviewInfo();
  }
  async function updateRevised() {
    if (!S.analysis) return;
    const accepted = Object.keys(S.decisions).filter((k) => S.decisions[k] === 'accepted').map(Number);
    S.revised = await rpc('revise', { accepted });
    S.revised.accepted = accepted;
    if (S.mode === 'dhafra') renderCheck();
    const r = S.revised.after;
    $('exportSummary').innerHTML = `${esc(S.route.name)}: <b>${accepted.length}</b> accepted detour(s). Revised route ${len(r.length)}, ${km(r.total)} inside ${habName()}${S.analysis.totals.tracksLoaded ? ` (${km(r.off)} off existing tracks)` : ''}.`;
    $('exportBtn').disabled = !$('responsibility').checked;
  }

  // side-by-side review (section 6, item 4)
  const review = { id: null, maps: [] };
  function miniMap(el, bounds) {
    // set the view before adding anything, so no layer is added to a map that has no view yet
    const m = L.map(el, { zoomControl: false, attributionControl: true });
    m.fitBounds(bounds);
    if (imagery.ok) {
      const lay = imageryLayer((why) => { if (m.hasLayer(lay)) { m.removeLayer(lay); osmLayer().addTo(m); } imageryOff(why); });
      try { lay.addTo(m); } catch (e) { osmLayer().addTo(m); }
    } else osmLayer().addTo(m);
    m.attributionControl.setPrefix(false);
    if (S.mode === 'dhafra') new EadCredit().addTo(m);
    L.control.scale({ metric: true, imperial: false, position: 'bottomright' }).addTo(m);
    new NorthArrow({ position: 'topright' }).addTo(m);
    const r = L.svg(); m.addLayer(r);
    return { m, r };
  }
  function openReview(id) {
    const st = S.analysis.stretches.find((s) => s.id === id);
    if (!st || st.status !== 'suggested') return;
    review.id = id;
    review.maps.forEach((x) => x.m.remove()); review.maps = [];
    $('modalBody').innerHTML = `<h2 style="margin:0 40px 6px 0">Detour ${id}: review</h2>` +
      '<div class="review-maps"><div><div class="cap">Original route</div><div class="rmap" id="rmapA"></div></div>' +
      '<div><div class="cap">Suggested detour</div><div class="rmap" id="rmapB"></div></div></div>' +
      '<div id="reviewInfo"></div>' +
      '<div class="row wrap"><button type="button" class="btn" id="revPrev">← Previous</button><button type="button" class="btn" id="revReject">Reject</button>' +
      '<button type="button" class="btn primary" id="revAccept">Accept</button><button type="button" class="btn" id="revNext">Next →</button></div>' +
      `<div class="muted small">${S.mode === 'walking' ? 'Amber dashed: test areas (not real habitat).' : 'Amber: EAD Critical Habitat.'} Red: route inside. Cyan: suggested detour. Purple hatching: no-go. Grey dashed: existing tracks.</div>`;
    $('modal').hidden = false;
    const bounds = L.latLngBounds(st.sectionLL.concat(st.detourLL).map((q) => [q[1], q[0]])).pad(0.25);
    const A = miniMap($('rmapA'), bounds), B = miniMap($('rmapB'), bounds);
    review.maps = [A, B];
    const feats = S.mode === 'dhafra' && S.habitatData ? S.habitatData.features.filter((f) => L.geoJSON(f).getBounds().intersects(bounds.pad(1))) : [];
    for (const x of review.maps) {
      addHatch(x.r);
      if (feats.length) L.geoJSON({ type: 'FeatureCollection', features: feats }, { interactive: false, style: { renderer: x.r, color: COLORS.amberDark, weight: 1, fillColor: COLORS.amber, fillOpacity: 0.35 } }).addTo(x.m);
      const L_ = S.layers[S.mode];
      (L_.testAreas || []).forEach((f) => L.geoJSON(f, { style: Object.assign({}, testStyle, { renderer: x.r }) }).addTo(x.m));
      L_.nogo.forEach((f) => L.geoJSON(f, { style: Object.assign({}, nogoStyle, { renderer: x.r }) }).addTo(x.m));
      (S.mode === 'dhafra' ? S.teamTracks : []).concat(L_.tracks).forEach((f) => L.geoJSON(f, { style: Object.assign({}, trackStyle, { renderer: x.r }) }).addTo(x.m));
    }
    const sec = st.sectionLL.map((q) => [q[1], q[0]]), det = st.detourLL.map((q) => [q[1], q[0]]);
    const ra = { renderer: A.r }, rb = { renderer: B.r };
    L.polyline(sec, Object.assign({ color: '#111827', weight: 7, opacity: 0.7 }, ra)).addTo(A.m);
    L.polyline(sec, Object.assign({ color: '#fff', weight: 3.5 }, ra)).addTo(A.m);
    for (const p of S.analysis.parts) {
      p.redOff.forEach((l) => L.polyline(l.map((q) => [q[1], q[0]]), Object.assign({ color: COLORS.red, weight: 6 }, ra)).addTo(A.m));
      p.redOn.forEach((l) => L.polyline(l.map((q) => [q[1], q[0]]), Object.assign({ color: COLORS.red, weight: 6, dashArray: '8 7' }, ra)).addTo(A.m));
    }
    L.polyline(sec, Object.assign({ color: '#fff', weight: 2, opacity: 0.7, dashArray: '4 6' }, rb)).addTo(B.m);
    L.polyline(det, Object.assign({ color: '#111827', weight: 8, opacity: 0.6 }, rb)).addTo(B.m);
    L.polyline(det, Object.assign({ color: COLORS.cyan, weight: 5 }, rb)).addTo(B.m);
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
    $('reviewInfo').innerHTML = `<div class="figs"><div>${S.mode === 'walking' ? 'Test area' : 'Habitat'} ${avoided >= 0 ? 'avoided' : 'added'}</div><div>${fmtM(Math.abs(avoided))}</div>` +
      `<div>Extra distance</div><div>${signed(st.extra)}</div><div>Decision</div><div>${dec || 'not reviewed'}</div></div>` +
      `<div class="small">${costLine(st.extra)}</div>` + longDetourLine(st) + `<span class="untested" style="display:inline-block;margin:6px 0;font-weight:700;color:#92400e;background:#fef3c7;border-radius:4px;padding:2px 8px">Untested ground: check terrain</span>`;
  }
  function closeModal() {
    $('modal').hidden = true;
    review.maps.forEach((x) => x.m.remove()); review.maps = []; review.id = null;
    $('modalBody').innerHTML = '';
  }
  $('modalClose').addEventListener('click', closeModal);
  $('modal').addEventListener('click', (e) => { if (e.target === $('modal')) closeModal(); });

  // ------------------------------------------------------------------ export
  $('responsibility').addEventListener('change', () => { $('exportBtn').disabled = !($('responsibility').checked && S.revised); });
  $('exportBtn').addEventListener('click', () => {
    if (!$('responsibility').checked || !S.revised) return;
    const parts = S.revised.parts.map((pts) => pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]).map((p) => ({ lon: p[0], lat: p[1] })));
    const desc = `Suggested route from Athar (${S.mode === 'walking' ? 'test area mode' : 'Al Dhafra mode'}): ${S.revised.accepted.length} accepted detour(s). ` +
      'Detours have not been checked for terrain, slope, fences or access: the convoy leader confirmed they reviewed every detour.';
    const base = (S.route.file || S.route.name || 'route').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-').slice(0, 60);
    download(`athar-revised-${base}.gpx`, geo.toGPX(parts, 'Revised route (Athar suggestion)', desc), 'application/gpx+xml');
  });

  // ------------------------------------------------------------------ tabs and panel
  function selectTab(name) {
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.tab').forEach((t) => { t.hidden = t.id !== 'tab-' + name; });
    document.body.classList.remove('panel-min');
    setTimeout(() => map.invalidateSize(), 60);
  }
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => selectTab(b.dataset.tab)));
  $('panelToggle').addEventListener('click', () => { document.body.classList.toggle('panel-min'); setTimeout(() => map.invalidateSize(), 60); });
  document.querySelectorAll('.mode-switch button').forEach((b) => b.addEventListener('click', () => { if (b.dataset.mode !== S.mode) setMode(b.dataset.mode); }));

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

  // ------------------------------------------------------------------ live mode (section 7)
  let wakeLock = null;
  async function keepAwake() {
    if ('wakeLock' in navigator) {
      try { wakeLock = await navigator.wakeLock.request('screen'); $('wakeNote').textContent = 'Screen is kept on during the trip.'; return; }
      catch (e) { /* fall through */ }
    }
    $('wakeNote').textContent = 'This browser cannot keep the screen on: set the phone’s auto-lock to Never during the trip.';
  }
  document.addEventListener('visibilitychange', () => { if (S.live && document.visibilityState === 'visible') keepAwake(); });

  function followedParts() {
    const choice = (document.querySelector('input[name=liveRoute]:checked') || {}).value;
    if (choice === 'free') return null;
    if (!S.route) return undefined;
    if (choice === 'revised' && S.revised) return S.revised.parts;
    return S.route.parts;
  }
  async function startTrip(replay) {
    if (S.live) return;
    const parts = followedParts();
    if (parts === undefined) { alert('Load or draw a route first, or choose Free roaming.'); return; }
    if (!replay && !window.isSecureContext) { alert('GPS needs HTTPS. Open the app from its GitHub Pages (https://) link.'); return; }
    if (!replay && !navigator.geolocation) { alert('This browser has no GPS access.'); return; }
    unlockAudio();
    if (!replay) await keepAwake();
    await rpc('liveStart', { parts });
    liveLayer.clearLayers();
    S.live = { parts, points: [], replay: !!replay, watch: null, timer: null, warnings: 0, reroutes: 0,
      trackLine: L.polyline([], { color: COLORS.track, weight: 4 }).addTo(liveLayer),
      me: L.marker([0, 0], { icon: L.divIcon({ className: '', html: '<div class="me-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), interactive: false }),
      acc: L.circle([0, 0], { radius: 1, color: COLORS.blue, weight: 1, fillOpacity: 0.1, interactive: false }), guide: L.layerGroup().addTo(liveLayer) };
    if (parts) parts.forEach((pts) => L.polyline(pts.map((p) => [p[1], p[0]]), { color: COLORS.blue, weight: 4, opacity: 0.8 }).addTo(liveLayer));
    $('liveIdle').hidden = true; $('liveRunning').hidden = false;
    $('liveWarn').textContent = '0'; $('liveReroute').textContent = '0'; $('livePts').textContent = '0';
    $('liveGps').textContent = replay ? 'Replay running…' : 'GPS: waiting for a position…';
    selectTab('live');
    if (replay) runReplay(replay);
    else {
      S.live.watch = navigator.geolocation.watchPosition(
        (pos) => onFix(pos.coords.longitude, pos.coords.latitude, pos.coords.accuracy, pos.timestamp || Date.now()),
        (err) => { $('liveGps').textContent = err.code === 1 ? 'GPS permission denied: allow location for this site in the browser settings.' : 'GPS error: ' + err.message; },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    }
  }
  async function onFix(lon, lat, accuracy, t) {
    const live = S.live;
    if (!live) return;
    live.points.push({ lon, lat, time: t, accuracy });
    live.trackLine.addLatLng([lat, lon]);
    if (!map.hasLayer(live.me)) { live.me.addTo(liveLayer); live.acc.addTo(liveLayer); }
    live.me.setLatLng([lat, lon]); live.acc.setLatLng([lat, lon]); live.acc.setRadius(accuracy || 1);
    if (live.points.length === 1) map.setView([lat, lon], Math.max(map.getZoom(), S.mode === 'walking' ? 19 : 15), { animate: false });
    else if (live.replay || !map.getBounds().pad(-0.2).contains([lat, lon])) map.panTo([lat, lon], { animate: false });
    $('livePts').textContent = live.points.length;
    let res;
    try { res = await rpc('fix', { lon, lat, accuracy, t }); } catch (e) { return; }
    if (!S.live) return;
    for (const ev of res.events) handleEvent(ev);
  }
  function drawGuide(lines) {
    S.live.guide.clearLayers();
    lines.filter(Boolean).forEach((l) => {
      L.polyline(l.map((q) => [q[1], q[0]]), { color: '#111827', weight: 8, opacity: 0.6 }).addTo(S.live.guide);
      L.polyline(l.map((q) => [q[1], q[0]]), { color: COLORS.cyan, weight: 5 }).addTo(S.live.guide);
    });
  }
  function handleEvent(ev) {
    const live = S.live;
    switch (ev.type) {
      case 'weak': $('liveGps').innerHTML = `<b style="color:#b45309">Weak GPS</b> (±${Math.round(ev.accuracy)} m): ignored for off-route decisions`; break;
      case 'warn': {
        live.warnings++; $('liveWarn').textContent = live.warnings;
        const what = ev.target === 'nogo' ? 'No-go area' : (S.mode === 'walking' ? 'Test area' : 'Critical Habitat');
        alertUser('warn', S.mode === 'walking' ? `${what} close: ${Math.round(ev.dist)} m<small>Move away from it now</small>` : `${what} ahead: ${Math.round(ev.dist)} m<small>Change direction now</small>`);
        break;
      }
      case 'inside': {
        const what = ev.target === 'nogo' ? 'a no-go area' : habNameOne();
        if ('wayOut' in ev) { live.reroutes++; $('liveReroute').textContent = live.reroutes; if (ev.wayOut) drawGuide([ev.wayOut, ev.backToRoute]); }
        alertUser('urgent', `Inside ${what}!` + (ev.onTrack ? '<small>On an existing track: low added impact. Stay on the track.</small>'
          : ev.wayOut ? '<small>Leave by the shortest way out (cyan line)' + (ev.backToRoute ? ', then back to the route' : '') + '</small>'
          : '<small>Leave it now, the way you came in</small>'));
        break;
      }
      case 'offroute':
        live.reroutes++; $('liveReroute').textContent = live.reroutes;
        drawGuide([ev.returnPath]);
        alertUser('offroute', `Off route: ${Math.round(ev.dist)} m<small>${ev.returnPath ? 'Return to route: follow the cyan line' : 'Return to the route'}</small>`);
        break;
      case 'backOnRoute': banner('Back on route', 'info', 2500); S.live.guide.clearLayers(); break;
      case 'arrived': banner('Arrived: trip finished', 'info', 4000); stopTrip(); break;
      case 'status':
        if (!ev.weak && !live.replay) $('liveGps').textContent = `GPS ±${Math.round(live.points[live.points.length - 1].accuracy)} m`;
        $('liveRoute').textContent = ev.total ? `Route: ${(ev.done / 1000).toFixed(2)} of ${(ev.total / 1000).toFixed(2)} km · ${Math.round(ev.distToRoute)} m from route` : 'Free roaming: warnings only';
        break;
      default: break;
    }
  }
  async function stopTrip() {
    const live = S.live;
    if (!live || live.stopping) return;
    live.stopping = true;
    if (live.watch !== null) navigator.geolocation.clearWatch(live.watch);
    if (live.timer) clearInterval(live.timer);
    if (wakeLock) { try { await wakeLock.release(); } catch (e) { /* ignore */ } wakeLock = null; }
    const { summary } = await rpc('liveStop');
    S.live = null;
    $('liveIdle').hidden = false; $('liveRunning').hidden = true;
    showSummary(summary, live);
  }
  $('startTripBtn').addEventListener('click', () => startTrip(null));
  $('stopTripBtn').addEventListener('click', () => stopTrip());

  function showSummary(s, live) {
    if (!s) return;
    const test = S.mode === 'walking';
    const sparse = s.spacing && s.spacing.median > SPARSE_M;
    $('modalBody').innerHTML = '<h2 style="margin-top:0">Trip summary</h2>' +
      `<div class="figs"><div>Distance travelled</div><div>${fmtM(s.distance)}</div>` +
      `<div>Inside ${test ? 'test areas' : 'Critical Habitat'}</div><div>${Math.round(s.insideHabitat)} m</div>` +
      (s.insideNogo > 0 ? `<div>Inside no-go areas</div><div>${Math.round(s.insideNogo)} m</div>` : '') +
      `<div>Warnings</div><div>${s.warnings}</div><div>Reroutes</div><div>${s.reroutes}</div>` +
      `<div>GPS points recorded</div><div>${s.fixes}</div><div>Finished at the end of the route</div><div>${s.arrived ? 'yes' : 'no'}</div></div>` +
      (sparse ? `<div class="warn-box">Sparse GPS track: one point every ~${Math.round(s.spacing.median)} m. Crossing figures are approximate, and the on-track/off-track split is unreliable.</div>` : '') +
      '<div class="info-box">This number is for display only. The official figure comes from running <code>analysis/route_habitat_check.py</code> on the exported GPX' +
      (test ? ' (with the test-area GeoJSON as the habitat input).' : '.') + '</div>' +
      `<button type="button" class="btn primary big" id="dlTrack">Download recorded track (GPX)</button>`;
    $('modal').hidden = false;
    $('dlTrack').addEventListener('click', () => {
      const pts = live.points.map((p) => ({ lon: p.lon, lat: p.lat, time: p.time }));
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      download(`athar-${live.replay ? 'replay' : 'trip'}-${stamp}.gpx`, geo.toGPX([pts], live.replay ? 'Athar replay' : 'Athar recorded trip',
        `Recorded by Athar (${test ? 'test area mode' : 'Al Dhafra mode'}). Warnings: ${s.warnings}, reroutes: ${s.reroutes}.`), 'application/gpx+xml');
    });
  }

  // ------------------------------------------------------------------ replay (section 6, item 9)
  function replayPositions(parts, times, speedKmh) {
    // one simulated fix per second, along each part in turn; uses timestamps when every point has one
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
  function runReplay(src) {
    const speedKmh = Number(S.settings[S.mode].speed) || 40;
    const pos = replayPositions(src.parts, src.times, speedKmh);
    const mult = Number($('replaySpeed').value) || 5;
    const noisy = $('replayNoise').checked;
    let i = 0, ea = Math.random() * 2 * Math.PI, em = 5 + 5 * Math.random();
    const t0 = Date.now();
    const gauss = () => Math.sqrt(-2 * Math.log(Math.random() + 1e-12)) * Math.cos(2 * Math.PI * Math.random());
    S.live.timer = setInterval(() => {
      if (!S.live) return;
      if (i >= pos.length) { clearInterval(S.live.timer); S.live.timer = null; banner('Replay finished', 'info', 3000); stopTrip(); return; }
      const p = pos[i++];
      let xy = p.xy;
      if (noisy) { ea += 0.15 * gauss(); em = Math.min(10, Math.max(5, em + 0.3 * gauss())); xy = [xy[0] + em * Math.cos(ea), xy[1] + em * Math.sin(ea)]; }
      const ll = geo.toLonLat(xy);
      onFix(ll[0], ll[1], noisy ? 8 : 5, t0 + p.t);
    }, Math.max(8, 1000 / mult));
  }
  $('replayFile').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const parsed = geo.parseRouteText(await file.text(), file.name);
      await startTrip({ parts: parsed.parts.map((pts) => pts.map((p) => [p.lon, p.lat])), times: parsed.parts.map((pts) => pts.map((p) => p.time || null)) });
    } catch (err) { alert(err instanceof geo.RouteFileError ? err.message : 'Could not replay this file: ' + err.message); }
  });
  $('replayRouteBtn').addEventListener('click', () => {
    const parts = followedParts();
    if (!parts) { alert('Load or draw a route first (Free roaming has no route to replay).'); return; }
    startTrip({ parts, times: null });
  });

  // ------------------------------------------------------------------ help
  $('helpBtn').addEventListener('click', () => {
    const f = FIXED.dhafra, w = FIXED.walking;
    $('modalBody').innerHTML = '<h2 style="margin-top:0">About Athar</h2>' +
      '<p>Athar checks an off-road route against EAD Critical Habitat, suggests detours that stay close to your own route, lets the convoy leader accept or reject each one, exports the revised route, and warns while driving.</p>' +
      '<h3>How detours are found</h3><p>Around each crossing, Athar lays a grid over a corridor either side of your route. Open ground costs 1, habitat costs 30, no-go areas are blocked. The cheapest path is the suggestion. ' +
      '<b>Why some habitat remains:</b> with a cost of 30, a detour more than about 30 times longer than the habitat it avoids is not worth it, and any detour is also capped at the maximum extra distance. A few crossings therefore stay. This is deliberate.</p>' +
      '<p><b>Every detour is a suggestion on untested ground.</b> Terrain, slope, fences and access are not checked: review each one.</p>' +
      '<h3>Existing tracks</h3><p>Driving on an existing track adds little new damage, and a detour off it could create new tracks. Athar splits habitat km into on-track and off-track, suggests detours only for off-track stretches, and never starts or ends a detour on an on-track stretch.</p>' +
      '<h3>Live mode</h3><p>Press <b>Start trip</b> (this also enables sound). You get a sound, a screen flash and a banner (and vibration on Android) when heading toward habitat or a no-go area, when off the route, and when inside habitat. iPhones cannot vibrate from a web page. Keep the screen on; the passenger operates the phone.</p>' +
      `<p>In <b>Test area mode</b>, detours keep ${w.planMargin} m clear of test areas, because phone GPS is only accurate to 5–10 m. The warning comes within ${w.warnDist} m of an area (by distance only; heading from phone GPS is unreliable at walking speed), and warnings and inside alerts need ${w.confirm} GPS readings in a row.</p>` +
      `<h3>Settings</h3><p class="small">Al Dhafra: cell ${f.cell} m, corridor ${f.corridor} m, max extra ${f.maxExtra} m, merge gap ${f.mergeGap} m, margin ${f.margin} m, warning ${f.warnDist} m, off-route ${f.offRouteDist} m for ${f.offRouteTime} s, accuracy limit ${f.accuracyLimit} m, cooldown ${f.cooldown} s, arrival ${f.arrivalDist} m.<br>` +
      `Walking test: cell ${w.cell} m, corridor ${w.corridor} m, max extra ${w.maxExtra} m, merge gap ${w.mergeGap} m, margin ${w.margin} m, warning ${w.warnDist} m, off-route ${w.offRouteDist} m for ${w.offRouteTime} s, accuracy limit ${w.accuracyLimit} m, cooldown ${w.cooldown} s, arrival ${w.arrivalDist} m, planning margin ${w.planMargin} m, ${w.confirm} readings in a row for alerts.</p>` +
      '<h3>Data and limits</h3><p class="small">' + esc(EAD_CREDIT) + ' Habitat edges are not accurate to the metre: the data must be used appropriately for the scale of mapping. ' +
      'A GPS track cannot show whether a vehicle followed an existing track. Sparse GPS files (points far apart) make crossing figures approximate.</p>' +
      '<p class="small">Satellite imagery: Esri (Basemap Styles service), shown with Esri\'s own attribution; if it is unavailable the app shows the OpenStreetMap street map. Map: © OpenStreetMap contributors. Built by Team TriplePoint for the Tatweer Hackathon (Track 1: Environment).</p>';
    $('modal').hidden = false;
  });

  // ------------------------------------------------------------------ start
  if (!window.isSecureContext) $('wakeNote').textContent = 'GPS needs HTTPS: open the GitHub Pages link on phones.';
  loadData();
})();
