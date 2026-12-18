/* Athar: convoy sharing (link + QR), field reports, trip impact, offline use.
 * Sits on top of app.js and uses only what app.js hands out in window.ATHAR2. */
(function () {
  'use strict';
  const A2 = window.ATHAR2, A = window.Athar; if (!A2 || !A) return;
  const G = A.geo, X = A.svc, S = A2.S, map = A2.map, $ = (i) => document.getElementById(i);
  const T = (k) => window.ATHAR_T[S.lang][k] || window.ATHAR_T.en[k] || k, ar = () => S.lang === 'ar';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = { get(k, d) { try { const v = localStorage.getItem('athar2.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('athar2.' + k, JSON.stringify(v)); } catch (e) {} } };
  const km = (m) => (m >= 1000 ? (m / 1000).toFixed(m < 10000 ? 2 : 1) + (ar() ? ' كم' : ' km') : Math.round(m) + (ar() ? ' م' : ' m'));
  const SV = { // 24 px icons, same stroke style as app.js
    flag: '<path d="M5 21V4m0 0h11l-2 4 2 4H5" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>',
    qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
    cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.500" fill="none" stroke="currentColor" stroke-width="2.200"/>',
    file: '<path d="M7 3h7l5 5v13H7zM14 3v5h5" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/>',
    x: '<path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/>',
    bin: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>',
    ok: '<path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/>',
  };
  const ic = (k) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${SV[k]}</svg>`;
  function toast(s) { const e = $('toast'); e.textContent = s; e.hidden = false; e.classList.remove('in'); clearTimeout(toast.t); toast.t = setTimeout(() => { e.classList.add('in'); setTimeout(() => (e.hidden = true), 220); }, 2800); }

  // ================================================================ bottom sheet used by every feature here
  const sh = document.createElement('div'); sh.id = 'fx'; sh.hidden = true; sh.innerHTML = '<div class="fx-back"></div><section class="fx-sheet glass" role="dialog" aria-modal="true"><button class="fx-x" aria-label="Close">' + ic('x') + '</button><div class="fx-body"></div></section>'; document.body.appendChild(sh);
  const body = sh.querySelector('.fx-body'); let onClose = null;
  function openSheet(html, after) { sh.dir = ar() ? 'rtl' : 'ltr'; body.innerHTML = html; sh.hidden = false; sh.querySelector('.fx-x').setAttribute('aria-label', T('close')); if (after) after(body); const f = body.querySelector('button,input,textarea'); if (f && matchMedia('(pointer:fine)').matches) f.focus(); }
  function closeSheet() { sh.hidden = true; body.innerHTML = ''; if (onClose) { const f = onClose; onClose = null; f(); } }
  sh.querySelector('.fx-back').onclick = closeSheet; sh.querySelector('.fx-x').onclick = closeSheet; addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sh.hidden) closeSheet(); });

  // ================================================================ 1. convoy sharing: the route in a link and a QR code
  /* The route travels inside the link itself (after #), so nothing is uploaded anywhere. Each part is simplified until the
   * link is short enough for a phone camera to read the QR code, then written as an encoded polyline (5 decimals). */
  /* Polyline characters are 64 symbols (63 to 126); they are swapped for URL-safe base64 letters so no link app or QR reader alters them. */
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', toSafe = (s) => s.replace(/[\s\S]/g, (c) => B64[c.charCodeAt(0) - 63]), fromSafe = (s) => s.replace(/[\s\S]/g, (c) => { const i = B64.indexOf(c); if (i < 0) throw new Error('bad'); return String.fromCharCode(i + 63); });
  function encPart(pts) { let lat = 0, lon = 0, o = ''; const put = (v) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 0x20) { o += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } o += String.fromCharCode(v + 63); }; pts.forEach((p) => { const a = Math.round(p[1] * 1e5), b = Math.round(p[0] * 1e5); put(a - lat); put(b - lon); lat = a; lon = b; }); return o; }
  function decPart(s) { const out = []; let i = 0, lat = 0, lon = 0; const get = () => { let r = 0, sh_ = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh_; sh_ += 5; } while (b >= 0x20 && i <= s.length); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { lat += get(); lon += get(); out.push([lon / 1e5, lat / 1e5]); } return out; }
  function simplify(pts, tol) { if (pts.length < 3 || tol <= 0) return pts; const k = Math.cos((pts[0][1] * Math.PI) / 180), keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
    while (st.length) { const [a, b] = st.pop(); let best = -1, bi = -1; const ax = pts[a][0] * k, ay = pts[a][1], bx = pts[b][0] * k, by = pts[b][1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      for (let i = a + 1; i < b; i++) { const px = pts[i][0] * k, py = pts[i][1]; let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); const d = Math.hypot(px - ax - t * dx, py - ay - t * dy); if (d > best) { best = d; bi = i; } }
      if (best > tol) { keep[bi] = 1; st.push([a, bi], [bi, b]); } }
    return pts.filter((_, i) => keep[i]); }
  const LIMIT = 1500; // characters after # : keeps the QR code at a size a phone reads from a screen
  function routeCode(lines) { let tol = 0.00002, code = '', used = 0; for (let n = 0; n < 30; n++) { code = lines.map((l) => toSafe(encPart(simplify(l, tol)))).join('.'); used = tol; if (code.length <= LIMIT) break; tol *= 1.25; } return { code, tol: used }; }
  function shareLink(p) { const { code, tol } = routeCode(A2.finalLines(p)); const u = location.origin + location.pathname + '#r=' + code; return { url: u, metres: Math.round(tol * 111320) }; }
  function qrSvg(text) { const q = window.qrcode(0, 'L'); q.addData(text, 'Byte'); q.make(); const n = q.getModuleCount(), m = 2; let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`; return `<svg class="fx-qr" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`; }

  function shareSheet() {
    const p = A2.cur(); if (!p) return; let L; try { L = shareLink(p); } catch (e) { return A2.share(); }
    const qr = window.qrcode ? qrSvg(L.url) : '';
    openSheet(`<h3>${T('convoyT')}</h3><p class="fx-sub">${T('convoyS')}</p>${qr}<p class="fx-fine">${T('convoyFine')}${L.metres > 3 ? ' ' + T('simpl').replace('{m}', L.metres) : ''}</p>
      <div class="fx-row"><button class="pill" data-a="copy">${ic('link')}${T('copyLink')}</button>${navigator.share ? `<button class="pill p" data-a="send">${ic('link')}${T('sendLink')}</button>` : ''}</div>
      <div class="fx-row"><button class="pill" data-a="gpx">${ic('file')}${T('gpxFile')}</button></div>`, (b) => {
      b.querySelector('[data-a=copy]').onclick = async () => { try { await navigator.clipboard.writeText(L.url); toast(T('copied')); } catch (e) { prompt(T('copyLink'), L.url); } };
      const s = b.querySelector('[data-a=send]'); if (s) s.onclick = async () => { try { await navigator.share({ title: 'Athar', text: T('convoyMsg'), url: L.url }); } catch (e) {} };
      b.querySelector('[data-a=gpx]').onclick = () => { closeSheet(); A2.share(); };
    });
  }
  function openShared() {
    const m = location.hash.match(/^#r=([A-Za-z0-9_.-]+)$/); if (!m) return;
    let parts; try { parts = m[1].split('.').map((x) => decPart(fromSafe(x))).filter((l) => l.length > 1 && l.every((v) => Math.abs(v[0]) <= 180 && Math.abs(v[1]) <= 90)); } catch (e) { parts = []; }
    history.replaceState(null, '', location.pathname + location.search); if (!parts.length) return toast(T('badLink'));
    A2.readyP.then(() => setTimeout(() => { if (S.mode !== 'dhafra') A2.setMode('dhafra'); A2.checkLine(parts, { name: 'Shared route' }); toast(T('sharedOpen')); }, 400));
  }

  // ================================================================ 2. field reports: what drivers see, with photo and place
  /* Kept on the phone (IndexedDB), shown on the map, and exported as one GeoJSON file that the team or EAD can open in any GIS. */
  const KINDS = [['dmg', '#d1273f'], ['track', '#b86e00'], ['litter', '#6b5b95'], ['animal', '#0b7a5c'], ['hazard', '#12231f']];
  const db = (() => { let P; const open = () => P || (P = new Promise((y, n) => { const r = indexedDB.open('athar-reports', 1); r.onupgradeneeded = () => r.result.createObjectStore('r', { keyPath: 'id' }); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); }));
    const tx = (mode, f) => open().then((d) => new Promise((y, n) => { const t = d.transaction('r', mode), s = t.objectStore('r'), q = f(s); t.oncomplete = () => y(q && q.result); t.onerror = () => n(t.error); }));
    return { all: () => tx('readonly', (s) => s.getAll()), put: (o) => tx('readwrite', (s) => s.put(o)), del: (id) => tx('readwrite', (s) => s.delete(id)) }; })();
  let REPS = [];
  const repFC = () => ({ type: 'FeatureCollection', features: REPS.map((r) => ({ type: 'Feature', properties: { id: r.id, c: (KINDS.find((k) => k[0] === r.kind) || KINDS[4])[1] }, geometry: { type: 'Point', coordinates: [r.lon, r.lat] } })) });
  function repLayer() { const s = map.getSource('fxrep'); try { if (s) return s.setData(repFC()); map.addSource('fxrep', { type: 'geojson', data: repFC() }); map.addLayer({ id: 'fxrep', type: 'circle', source: 'fxrep', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 5, 14, 9], 'circle-color': ['get', 'c'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 } }); } catch (err) {} }
  map.on('styledata', () => { if (!map.getSource('fxrep')) repLayer(); });
  map.on('click', 'fxrep', (e) => { const f = e.features && e.features[0]; if (f) showRep(f.properties.id); });
  map.on('mouseenter', 'fxrep', () => (map.getCanvas().style.cursor = 'pointer')); map.on('mouseleave', 'fxrep', () => (map.getCanvas().style.cursor = ''));
  const load = () => db.all().then((a) => { REPS = (a || []).sort((x, y) => y.t - x.t); A2.readyP.then(repLayer); badge(); }).catch(() => {});

  function shrink(file) { return new Promise((y) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { const s = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); y(c.toDataURL('image/jpeg', 0.72)); }; im.onerror = () => { URL.revokeObjectURL(u); y(null); }; im.src = u; }); }
  function where() { return new Promise((y) => { if (S.me) return y({ p: S.me, gps: true }); const c = map.getCenter(), fb = { p: [c.lng, c.lat], gps: false }; if (!navigator.geolocation) return y(fb); navigator.geolocation.getCurrentPosition((g) => y({ p: [g.coords.longitude, g.coords.latitude], gps: true, acc: g.coords.accuracy }), () => y(fb), { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }); }); }
  const when = (t) => new Date(t).toLocaleString(ar() ? 'ar-AE' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  async function newReport() {
    let kind = null, photo = null; const loc = await where();
    openSheet(`<h3>${T('repT')}</h3><p class="fx-sub">${T('repS')}</p><div class="fx-kinds">${KINDS.map(([k, c]) => `<button class="fx-kind" data-k="${k}" aria-pressed="false"><i style="background:${c}"></i>${T('k_' + k)}</button>`).join('')}</div>
      <label class="pill fx-cam">${ic('cam')}<span>${T('addPhoto')}</span><input type="file" accept="image/*" capture="environment" hidden></label><img class="fx-prev" alt="" hidden>
      <textarea class="fx-note" rows="2" maxlength="300" placeholder="${esc(T('notePh'))}"></textarea>
      <p class="fx-fine">${loc.gps ? T('atGps') : T('atMap')} · ${loc.p[1].toFixed(5)}, ${loc.p[0].toFixed(5)}</p>
      <div class="fx-row"><button class="pill" data-a="list">${ic('list')}${T('myReps')}</button><button class="pill p" data-a="save" disabled>${ic('ok')}${T('saveRep')}</button></div>`, (b) => {
      const save = b.querySelector('[data-a=save]');
      b.querySelectorAll('.fx-kind').forEach((e) => (e.onclick = () => { kind = e.dataset.k; b.querySelectorAll('.fx-kind').forEach((x) => x.setAttribute('aria-pressed', x === e)); save.disabled = false; }));
      b.querySelector('.fx-cam input').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; photo = await shrink(f); const im = b.querySelector('.fx-prev'); if (photo) { im.src = photo; im.hidden = false; b.querySelector('.fx-cam span').textContent = T('newPhoto'); } };
      b.querySelector('[data-a=list]').onclick = listReports;
      save.onclick = async () => { if (!kind) return; const r = { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind, lon: +loc.p[0].toFixed(6), lat: +loc.p[1].toFixed(6), gps: loc.gps, acc: loc.acc ? Math.round(loc.acc) : null, note: b.querySelector('.fx-note').value.trim(), photo, t: Date.now() };
        try { await db.put(r); } catch (e) { return toast(T('repFail')); } REPS.unshift(r); repLayer(); badge(); if (navigator.vibrate) navigator.vibrate(18); closeSheet(); toast(T('repSaved')); };
    });
  }
  function showRep(id) { const r = REPS.find((x) => x.id === id); if (!r) return;
    openSheet(`<h3><i class="fx-dot" style="background:${(KINDS.find((k) => k[0] === r.kind) || KINDS[4])[1]}"></i>${T('k_' + r.kind)}</h3><p class="fx-sub">${when(r.t)} · ${r.lat.toFixed(5)}, ${r.lon.toFixed(5)}${r.gps ? '' : ' · ' + T('mapPt')}</p>${r.photo ? `<img class="fx-prev" src="${r.photo}" alt="">` : ''}${r.note ? `<p>${esc(r.note)}</p>` : ''}
      <div class="fx-row"><button class="pill" data-a="del">${ic('bin')}${T('delete')}</button><button class="pill" data-a="list">${ic('list')}${T('myReps')}</button></div>`, (b) => {
      b.querySelector('[data-a=del]').onclick = async () => { await db.del(r.id).catch(() => {}); REPS = REPS.filter((x) => x.id !== r.id); repLayer(); badge(); closeSheet(); };
      b.querySelector('[data-a=list]').onclick = listReports; });
    map.easeTo({ center: [r.lon, r.lat], zoom: Math.max(map.getZoom(), 13), duration: RMo ? 0 : 600 }); }
  function listReports() {
    openSheet(`<h3>${T('myReps')} (${REPS.length})</h3>${REPS.length ? `<div class="fx-list">${REPS.map((r) => `<button class="fx-item" data-id="${r.id}"><i class="fx-dot" style="background:${(KINDS.find((k) => k[0] === r.kind) || KINDS[4])[1]}"></i><span><b>${T('k_' + r.kind)}</b><small>${when(r.t)}${r.photo ? ' · 📷' : ''}</small></span></button>`).join('')}</div>` : `<p class="fx-sub">${T('noReps')}</p>`}
      <p class="fx-fine">${T('repKept')}</p><div class="fx-row"><button class="pill" data-a="new">${ic('flag')}${T('repNew')}</button>${REPS.length ? `<button class="pill p" data-a="exp">${ic('file')}${T('exportReps')}</button>` : ''}</div>`, (b) => {
      b.querySelectorAll('[data-id]').forEach((e) => (e.onclick = () => showRep(e.dataset.id)));
      b.querySelector('[data-a=new]').onclick = newReport; const x = b.querySelector('[data-a=exp]'); if (x) x.onclick = exportReports; });
  }
  async function exportReports() {
    const fc = { type: 'FeatureCollection', name: 'athar_field_reports', features: REPS.map((r) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [r.lon, r.lat] }, properties: { id: r.id, type: r.kind, type_en: window.ATHAR_T.en['k_' + r.kind], time: new Date(r.t).toISOString(), note: r.note, location_from: r.gps ? 'gps' : 'map', accuracy_m: r.acc, photo_jpeg_base64: r.photo || null } })) };
    const f = new File([JSON.stringify(fc)], 'athar-reports-' + new Date().toISOString().slice(0, 10) + '.geojson', { type: 'application/geo+json' });
    try { if (navigator.canShare && navigator.canShare({ files: [f] }) && matchMedia('(pointer:coarse)').matches) return await navigator.share({ files: [f], title: 'Athar reports' }); } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

  const orb = document.createElement('button'); orb.id = 'cRep'; orb.className = 'orb glass'; orb.innerHTML = ic('flag') + '<em hidden></em>'; $('ctl').appendChild(orb);
  orb.onclick = () => (REPS.length && !S.trip ? listReports() : newReport());
  function badge() { const e = orb.querySelector('em'); e.hidden = !REPS.length; e.textContent = REPS.length > 99 ? '99+' : REPS.length; orb.setAttribute('aria-label', T('repT')); }
  const RMo = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ================================================================ 3. trip report: how closely the route was followed, and totals
  function adherence(track, lines) { const U = lines.map((l) => X.utm(l)).filter((u) => u.length > 1); if (!U.length || track.length < 2) return null; const P = X.utm(track.map((t) => [t.lon, t.lat])); let on = 0;
    P.forEach((p) => { let best = Infinity; for (const u of U) for (let i = 1; i < u.length && best > 60; i++) { const a = u[i - 1], b = u[i], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; let t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)); } if (best <= 60) on++; });
    return Math.round((100 * on) / P.length); }
  function onReport(tr, s, bad, saved) {
    const box = $('cardBody'), pct = adherence(tr.track, A2.finalLines(tr.p)), real = !tr.pre; let tot = store.get('impact', { trips: 0, km: 0, saved: 0, onPlants: 0 });
    if (real && !tr.counted) { tr.counted = true; tot = { trips: tot.trips + 1, km: tot.km + s.distance / 1000, saved: tot.saved + saved / 1000, onPlants: tot.onPlants + bad }; store.set('impact', tot); }
    const h = `${pct != null ? `<div class="fx-adh"><div><b>${T('stayed')}</b><small>${T('stayedS')}</small></div><span class="${pct >= 90 ? 'g' : pct >= 70 ? 'a' : 'r'}">${pct}%</span></div><div class="fx-bar"><i style="width:${pct}%"></i></div>` : ''}
      ${tot.trips ? `<div class="fx-tot"><h3>${T('allTrips')}</h3><div class="big"><div><b>${tot.trips}</b><small>${T('trips')}</small></div><div><b>${km(tot.km * 1000)}</b><small>${T('driven')}</small></div><div><b class="g">${km(tot.saved * 1000)}</b><small>${T('protectedKm')}</small></div></div>${real ? '' : `<p class="fx-fine">${T('notCounted')}</p>`}</div>` : real ? '' : `<p class="fx-fine">${T('notCounted')}</p>`}`;
    const cv = saved > 1 ? `<p class="fx-fine"><b>${T('convoy')}:</b> ${vkm(saved, store.get('cars', 10))} ${T('avoidedTrip')} (${store.get('cars', 10)} ${T('cars')})</p>` : '';
    const two = box.querySelector('.two'); if (two) two.insertAdjacentHTML('beforebegin', h + cv); else box.insertAdjacentHTML('beforeend', h + cv);
  }

  // ================================================================ 3b. convoy impact: one leader's route is driven by every car behind
  /* (km on plants without Athar - km on plants with Athar) x cars. Assumes every car follows the same line: an exposure
   * estimate, not measured damage. The number of cars is remembered on the phone. */
  const vnum = (m, n) => { const v = (m / 1000) * n; return v >= 100 ? String(Math.round(v)) : v >= 10 ? v.toFixed(1) : v.toFixed(2); }, vkm = (m, n) => vnum(m, n) + ' ' + T('vkm');
  function convoyHtml(before, after) { const n = store.get('cars', 10);
    return `<div class="fx-convoy" data-b="${before}" data-a="${after}"><div class="fx-cv-top"><b>${T('convoy')}</b><span class="fx-step"><button data-d="-1" aria-label="${T('fewer')}">−</button><output>${n}</output><button data-d="1" aria-label="${T('more')}">+</button></span><small>${T('cars')}</small></div>
      <p class="fx-unit">${T('vkmLong')}</p><div class="big"><div><b class="r">${vnum(before, n)}</b><small>${T('withoutA')}</small></div><div><b class="g">${vnum(after, n)}</b><small>${T('withA')}</small></div>${before - after > 1 ? `<div><b class="g">${vnum(before - after, n)}</b><small>${T('avoided')}</small></div>` : ''}</div><p class="fx-fine">${T('convoyNote')}</p></div>`; }
  function convoyWire(root) { const e = root.querySelector('.fx-convoy'); if (!e) return; e.querySelectorAll('[data-d]').forEach((btn) => (btn.onclick = (ev) => { ev.stopPropagation(); const n = Math.max(1, Math.min(99, store.get('cars', 10) + +btn.dataset.d)); store.set('cars', n); const neu = document.createElement('div'); neu.innerHTML = convoyHtml(+e.dataset.b, +e.dataset.a); e.replaceWith(neu.firstElementChild); convoyWire(root); })); }
  function onCard(p, b, pen) { setTimeout(shareOrb, 0); if (!p) return; try { groundCard(p, b, pen); } catch (e) {} if (p.offIn < 1) return; const after = pen ? p.after.ins : p.acc.size ? A2.revised(p, p.acc).ins : p.offIn, sh_ = b.querySelector('[data-a=share]'), row = sh_ && sh_.closest('.two'); if (!row) return; row.insertAdjacentHTML('beforebegin', convoyHtml(p.offIn, Math.max(0, after))); convoyWire(b); }

  function groundCard(p, b, pen) { terrainRows(p, b); steepNote(p, b, pen); const sh_ = b.querySelector('[data-a=share]'), row = sh_ && sh_.closest('.two'); if (!row) return; const h = mapCheckHtml(p) + checklistHtml(p); if (h) { row.insertAdjacentHTML('beforebegin', h); checklistWire(p, b); } }
  // ================================================================ 3c. ground: terrain of each detour, satellite check of the old map, leader checklist
  /* Terrain: slope along each suggested detour from the same 30 m elevation tiles as the height profile. Small dunes can be
   * missed at 30 m, so "flat" means "no large slopes found", not "safe". Steep detours are not accepted by "Use all". */
  const SLOPE = 12;   // degrees over a 30 m step counts as steep (30 m data smooths dune faces, so real slopes are steeper)
  async function slopeOf(u) { const cum = G.cumulative(u), L = cum[cum.length - 1]; if (L < 60) return { L, steep: 0, max: 0 };
    const n = Math.max(2, Math.floor(L / 30)), pts = []; for (let i = 0; i <= n; i++) pts.push(G.pointAt(u, cum, (L * i) / n)); const h = await X.heights(X.ll(pts), 13); if (!h) throw new Error('no heights');
    const d = L / n; let steep = 0, mx = 0; for (let i = 1; i < h.length; i++) { const sl = Math.atan(Math.abs(h[i] - h[i - 1]) / d) * 57.3; mx = Math.max(mx, sl); if (sl > SLOPE) steep += d; } return { L, steep, max: mx }; }
  /* Compared with the stretch of the original route it replaces: the convoy was going to drive that ground anyway, so a detour
   * is held back only when it has clearly more steep ground than the original stretch. */
  function terrainOf(q) { if (!q.terrP) q.terrP = (async () => { try { const [d, o] = await Promise.all([slopeOf(q.detour), q.section && q.section.length > 1 ? slopeOf(q.section) : Promise.resolve(null)]);
      return (q.terr = { L: d.L, steep: d.steep, max: d.max, orig: o ? o.steep : null, more: Math.max(0, d.steep - (o ? o.steep : 0)) }); } catch (e) { return (q.terr = null); } })(); return q.terrP; }
  const tClass = (t) => (!t ? 'unk' : t.more >= 60 ? 'steep' : t.steep === 0 && t.max <= 8 ? 'flat' : t.orig !== null ? 'same' : 'slopes');
  const terrChip = (q) => { const c = tClass(q.terr); return q.terr === undefined ? '' : `<span class="fx-terr t-${c}">⛰ ${T('t_' + c)}${c === 'steep' ? ' +' + km(q.terr.more) : ''}</span>`; };
  const holdBack = (q) => tClass(q.terr) === 'steep';
  function afterUse(p) { const n = p.sug.filter(holdBack).length; if (n) setTimeout(() => toast(T('heldBack').replace('{n}', n)), 400); }
  function terrainRows(p, b) { const rows = b.querySelectorAll('.dts .dt'); if (!rows.length || rows.length !== p.sug.length) return;
    rows.forEach((r, k) => { const q = p.sug[k], who = r.querySelector('.who'); if (!who || who.querySelector('.fx-terr')) return; if (q.terr !== undefined) who.insertAdjacentHTML('beforeend', terrChip(q)); });
    const todo = p.sug.filter((q) => q.terr === undefined); if (todo.length) Promise.all(todo.map(terrainOf)).then(() => { if (A2.cur() === p && !S.trip) A2.card(); }); }
  function steepNote(p, b, pen) { const n = p.sug.filter(holdBack).length; if (!n) return; const use = b.querySelector('[data-a=use]'), at = (pen && use && use.parentElement) || b.querySelector('.dts') || b.querySelector('.more'); if (at) at.insertAdjacentHTML('beforebegin', `<p class="fx-warnline">⛰ ${T(pen ? 'steepPen' : 'steepNote').replace('{n}', n)}</p>`); }

  /* Satellite check of the 2011-13 map: for each mapped patch the original route crosses, is it still greener than the sand around it
   * (latest two Feb-Apr seasons, Sentinel-2)? Asab area only, from the monthly run. A plant signal is likely plant cover, not proof. */
  let PIDX = null, PATCH = null, PATCHP = null; const PBOX = [54.2, 22.82, 54.66, 23.58]; // Asab area covered by the monthly run
  function loadPatches() { if (!PATCHP) PATCHP = fetch(MON.patches_file).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && Array.isArray(d.features)) PATCH = d; return PATCH; }).catch(() => null); return PATCHP; }
  function patchIndex() { if (PIDX || !PATCH) return PIDX; PIDX = PATCH.features.map((f) => { const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates; let b = [180, 90, -180, -90]; polys.forEach((pl) => pl[0].forEach(([x, y]) => { b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; })); return { b, polys, p: f.properties }; }); return PIDX; }
  const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const inPoly = (x, y, pl) => inRing(x, y, pl[0]) && !pl.slice(1).some((h) => inRing(x, y, h));
  function mapCheck(p) { const I = patchIndex(); if (!I) return null; const lines = p.parts.filter((q) => !q.road).map((q) => q.pts); if (!lines.length) return null; const hit = new Set();
    lines.forEach((l) => { const u = X.utm(l), cum = G.cumulative(u), L = cum[cum.length - 1], n = Math.max(1, Math.floor(L / 25)); for (let i = 0; i <= n; i++) { const [x, y] = G.toLonLat(G.pointAt(u, cum, (L * i) / n)); I.forEach((e, k) => { if (!hit.has(k) && x >= e.b[0] && x <= e.b[2] && y >= e.b[1] && y <= e.b[3] && e.polys.some((pl) => inPoly(x, y, pl))) hit.add(k); }); } });
    const H = [...hit].map((k) => I[k].p), min = Math.max(0.01, PATCH.contrast_min || 0); return { n: H.length, sig: H.filter((q) => q.c > min).length, dec: H.filter((q) => q.s === 'd').length, season: PATCH.season }; }
  function mapCheckHtml(p) { if (!MON || !MON.patches_file) return ''; const lines = p.parts.filter((q) => !q.road).map((q) => q.pts); if (!lines.length) return ''; const bb = X.boxOf(lines, 0);
    if (bb[2] < PBOX[0] || bb[0] > PBOX[2] || bb[3] < PBOX[1] || bb[1] > PBOX[3]) return '';
    if (!PATCH) { loadPatches().then((d) => { if (d && A2.cur() === p && !S.trip) A2.card(); }); return ''; }
    if (p.mc === undefined) p.mc = mapCheck(p); const m = p.mc; if (!m || !m.n) return '';
    return `<div class="fx-mapcheck"><b>${T('mcT')}</b><p>${T(m.sig === m.n ? 'mcAll' : 'mcLine').replace('{n}', m.n).replace('{s}', m.sig).replace('{u}', m.n - m.sig)}${m.dec ? ' ' + T('mcDec').replace('{d}', m.dec) : ''}</p><p class="fx-fine">${T('mcNote')}</p></div>`; }

  /* Leader's ground checklist for the accepted detours: kept per route on this phone; Start reminds, never blocks. */
  const GC = ['gc1', 'gc2', 'gc3', 'gc4'];
  function checklistHtml(p) { if (!p.acc || !p.acc.size) return ''; p.gc = p.gc || new Set(); const done = GC.filter((k) => p.gc.has(k)).length;
    return `<div class="fx-gc"><div class="fx-gc-top"><b>${T('gcT')}</b><small>${done}/${GC.length}</small></div>${GC.map((k) => `<label class="fx-gci"><input type="checkbox" data-gc="${k}" ${p.gc.has(k) ? 'checked' : ''}><span>${T(k)}</span></label>`).join('')}<button class="pill fx-wide" data-a="gcLook">${T('gcLook')}</button></div>`; }
  function checklistWire(p, b) { b.querySelectorAll('[data-gc]').forEach((e) => (e.onchange = (ev) => { ev.stopPropagation(); e.checked ? p.gc.add(e.dataset.gc) : p.gc.delete(e.dataset.gc); const sm = b.querySelector('.fx-gc-top small'); if (sm) sm.textContent = GC.filter((k) => p.gc.has(k)).length + '/' + GC.length; }));
    const lk = b.querySelector('[data-a=gcLook]'); if (lk) lk.onclick = (ev) => { ev.stopPropagation(); const i = p.sug.findIndex((q) => p.acc.has(q.id)); if (i >= 0 && A2.look) A2.look(i); }; }
  document.addEventListener('click', (e) => { const g = e.target.closest && e.target.closest('#go'); if (!g || S.trip) return; const p = A2.cur(); if (p && p.acc && p.acc.size && (!p.gc || p.gc.size < GC.length)) toast(T('gcRemind')); }, true);

  // ================================================================ 4. offline: keep the app, the plant maps and visited map tiles on the phone
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !window.ATHAR_ONEFILE) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').then((r) => { if (!store.get('offOk', false)) { const done = () => { store.set('offOk', true); toast(T('offReady')); }; if (r.active) store.set('offOk', true); else navigator.serviceWorker.ready.then(done); } }).catch(() => {}));
  }
  const net = () => { document.body.classList.toggle('offline', !navigator.onLine); if (!navigator.onLine) toast(T('offNow')); };
  addEventListener('offline', net); addEventListener('online', () => { document.body.classList.remove('offline'); toast(T('onNow')); });

  // ================================================================ 5. satellite flags (features 9 and 10), from monitor_data.json
  /* Made outside the app with the Earth Engine scripts in /monitor. Shown only when the file exists. Every flag is a place
   * to check on the ground, never confirmed damage, and the sheet says so. */
  let MON = null;
  function monLayers() { if (!MON || map.getSource('fxveg')) return; try {
    map.addSource('fxveg', { type: 'geojson', data: { type: 'FeatureCollection', features: MON.veg } }); map.addSource('fxtrk', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }); // track flags are not shown: checked against 2026 imagery, 10 m images pick up dune ripples, not tracks
    const vis = store.get('mon', true) ? 'visible' : 'none', col = ['match', ['get', 'status'], 'decline', '#d1273f', '#1769ff'];
    map.addLayer({ id: 'fxveg', type: 'line', source: 'fxveg', layout: { visibility: vis }, paint: { 'line-color': col, 'line-width': 2.500, 'line-dasharray': [2, 1.200] } });
    map.addLayer({ id: 'fxvegF', type: 'fill', source: 'fxveg', layout: { visibility: vis }, paint: { 'fill-color': col, 'fill-opacity': 0.1 } });
    map.addLayer({ id: 'fxtrk', type: 'circle', source: 'fxtrk', layout: { visibility: vis }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 3, 14, 8], 'circle-color': '#fff', 'circle-stroke-color': '#12231f', 'circle-stroke-width': 2.500 } });
    if (map.getLayer('fxrep')) map.moveLayer('fxrep'); } catch (e) { MON._wait = true; } }
  function monShow(on) { store.set('mon', on); ['fxveg', 'fxvegF', 'fxtrk'].forEach((l) => map.getLayer(l) && map.setLayoutProperty(l, 'visibility', on ? 'visible' : 'none')); const o = $('cMon'); if (o) o.classList.toggle('on', on); }
  function monSheet(kind, p) { const v = kind === 'veg', dec = v && p.status === 'decline';
    openSheet(`<h3><i class="fx-dot" style="background:${v ? (dec ? '#d1273f' : '#1769ff') : '#fff'};${v ? '' : 'border-color:#12231f'}"></i>${T(v ? (dec ? 'm_dec' : 'm_rec') : 'm_trk')}</h3>
      <p class="fx-sub">${v ? `${T('m_green')} ${p.early} → ${p.late} (${p.years})` : `${T('m_len')} ~${Math.round(p.len || 0)} m · ${esc(String(p.before || '').slice(0, 4))} → ${esc(String(p.after || '').slice(0, 4))}`}</p>
      <p class="fx-fine">${T('m_check')}</p><div class="fx-row"><button class="pill p" data-a="rep">${ic('flag')}${T('repT')}</button></div>`, (b) => (b.querySelector('[data-a=rep]').onclick = newReport)); }
  map.on('click', 'fxtrk', (e) => e.features[0] && monSheet('trk', e.features[0].properties));
  map.on('click', 'fxvegF', (e) => { if (map.queryRenderedFeatures(e.point, { layers: ['fxtrk', 'fxrep'].filter((l) => map.getLayer(l)) }).length) return; e.features[0] && monSheet('veg', e.features[0].properties); });
  map.on('styledata', monLayers);
  fetch('monitor_data.json').then((r) => (r.ok ? r.json() : null)).then((d) => { if (!d || !Array.isArray(d.veg) || !Array.isArray(d.tracks)) return; MON = d;
    const o = document.createElement('button'); o.id = 'cMon'; o.className = 'orb glass'; o.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14l6-6 4 4-6 6zM14 8l3-3 3 3-3 3M8 20a6 6 0 0 1-4-4" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>'; o.setAttribute('aria-label', T('m_layer')); $('ctl').insertBefore(o, orb); o.onclick = () => { const on = !store.get('mon', true); monShow(on); toast(T(on ? 'm_on' : 'm_off')); }; A2.readyP.then(() => { monLayers(); monShow(store.get('mon', true)); }); }).catch(() => {});

  // ================================================================ 6. lead or follow: asked after the falcon intro
  /* Leading: plan the route (for a convoy or alone). Following: get the leader's route by QR code, link or GPX file.
   * Asked on each launch, with the last answer marked; skipped when the app was opened from a shared route link. */
  let sharedOnLoad = /^#r=/.test(location.hash);
  const SVR = { lead: '<path d="M12 2.500l5.500 9.500h-11z" fill="currentColor"/><circle cx="12" cy="16" r="1.800" fill="currentColor"/><circle cx="12" cy="21" r="1.800" fill="currentColor" opacity=".55"/>',
    follow: '<circle cx="6" cy="17" r="2.500" fill="none" stroke="currentColor" stroke-width="2.200"/><circle cx="18" cy="7" r="2.500" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M8.500 17H14a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h5.500" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-dasharray="2.500 2.500"/>' };
  const ic2 = (k) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${SVR[k]}</svg>`;
  function roleSheet() { const last = store.get('role', '');
    openSheet(`<h3>${T('roleT')}</h3><p class="fx-sub">${T('roleS')}</p><div class="fx-roles">
      <button class="fx-role${last === 'lead' ? ' last' : ''}" data-r="lead">${ic2('lead')}<span><b>${T('lead')}</b><small>${T('leadS')}</small></span></button>
      <button class="fx-role${last === 'follow' ? ' last' : ''}" data-r="follow">${ic2('follow')}<span><b>${T('follow')}</b><small>${T('followS')}</small></span></button></div>`, (b) => {
      b.querySelectorAll('[data-r]').forEach((e) => (e.onclick = () => setRole(e.dataset.r))); }); }
  const rb = document.createElement('button'); rb.id = 'roleBtn'; rb.className = 'txt'; const lbx = $('langBtn'); if (lbx) lbx.parentNode.insertBefore(rb, lbx);
  function roleBtn() { const r = store.get('role', ''); rb.hidden = !r; if (r) { rb.innerHTML = ic2(r); rb.setAttribute('aria-label', T('roleT') + ' ' + T(r)); rb.title = T(r); } }
  rb.onclick = roleSheet;
  function setRole(r) { store.set('role', r); document.body.classList.toggle('role-follow', r === 'follow'); document.body.classList.toggle('role-lead', r === 'lead'); roleBtn(); if (r === 'follow') followSheet(); else { closeSheet(); toast(T('leadGo')); } }
  function takeLink(text) { const m = String(text || '').match(/#r=([A-Za-z0-9_.-]+)/); if (!m) return toast(T('badLink')), false; closeSheet(); location.hash = 'r=' + m[1]; return true; }
  function followSheet() {
    const cam = 'BarcodeDetector' in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    openSheet(`<h3>${T('followT')}</h3><p class="fx-sub">${T('followS2')}</p>
      ${cam ? `<button class="pill p fx-wide" data-a="scan">${ic('qr')}${T('scanQr')}</button><div class="fx-cam-box" hidden></div>` : `<p class="fx-tip">${ic('qr')}<span>${T('scanTip')}</span></p>`}
      <div class="fx-paste"><input type="url" inputmode="url" placeholder="${esc(T('pastePh'))}" aria-label="${esc(T('pastePh'))}"><button class="pill" data-a="open">${T('openLink')}</button></div>
      <div class="fx-row"><button class="pill" data-a="gpx">${ic('file')}${T('openGpx')}</button><button class="pill" data-a="lead">${ic2('lead')}${T('lead')}</button></div>`, (b) => {
      const inp = b.querySelector('.fx-paste input');
      b.querySelector('[data-a=open]').onclick = () => takeLink(inp.value);
      inp.onkeydown = (e) => { if (e.key === 'Enter') takeLink(inp.value); };
      b.querySelector('[data-a=gpx]').onclick = () => { closeSheet(); const fi = $('file'); if (fi) fi.click(); };
      b.querySelector('[data-a=lead]').onclick = () => setRole('lead');
      const sc = b.querySelector('[data-a=scan]'); if (sc) sc.onclick = () => scan(b.querySelector('.fx-cam-box'), sc);
    });
  }
  async function scan(box, btn) {
    let st; try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch (e) { return toast(T('noCam')); }
    const v = document.createElement('video'); v.playsInline = true; v.muted = true; v.srcObject = st; box.innerHTML = ''; box.appendChild(v); box.hidden = false; btn.hidden = true;
    let on = true; const stop = () => { on = false; st.getTracks().forEach((t) => t.stop()); }; onClose = stop;
    try { await v.play(); } catch (e) {}
    const det = new window.BarcodeDetector({ formats: ['qr_code'] });
    (async function loop() { if (!on) return; try { const r = await det.detect(v); if (r.length && /#r=/.test(r[0].rawValue)) { stop(); onClose = null; if (navigator.vibrate) navigator.vibrate(30); takeLink(r[0].rawValue); return; } } catch (e) {} setTimeout(loop, 250); })();
  }
  addEventListener('hashchange', () => { if (/^#r=/.test(location.hash)) { store.set('role', 'follow'); document.body.classList.add('role-follow'); document.body.classList.remove('role-lead'); roleBtn(); } });
  function afterIntro(fn) { if (!$('intro')) return fn(); const o = new MutationObserver(() => { if (!$('intro')) { o.disconnect(); fn(); } }); o.observe(document.body, { childList: true, subtree: true }); }
  { const r0 = store.get('role', ''); if (r0) document.body.classList.add('role-' + r0); } roleBtn(); if (lbx) lbx.addEventListener('click', () => setTimeout(roleBtn, 0));
  /* Language first (only until it has been chosen once; the language button changes it later), then lead or follow.
   * The tap on a language also plays a short greeting: it checks the voice and unlocks speech on iPhones. */
  function langSheet(next) {
    openSheet(`<h3 class="fx-bi">Choose your language<span dir="rtl">اختر لغتك</span></h3><div class="fx-langs"><button class="fx-lang" data-l="en" lang="en">English</button><button class="fx-lang" data-l="ar" lang="ar" dir="rtl">العربية</button></div>`, (b) => {
      b.querySelectorAll('[data-l]').forEach((e) => (e.onclick = () => { const l = e.dataset.l; if (S.lang !== l) $('langBtn').click(); store.set('lang', l); store.set('langAsked', true); roleBtn(); badge();
        try { A2.say(() => T('hello')); } catch (err) {} closeSheet(); setTimeout(next, 250); })); }); }
  function firstScreens() {
    const role = () => { if (sharedOnLoad) { store.set('role', 'follow'); document.body.classList.add('role-follow'); roleBtn(); return; } if (!S.trip && sh.hidden) roleSheet(); };
    if (!store.get('langAsked', false)) langSheet(role); else role(); }
  if (new URLSearchParams(location.search).get('role') !== '0') afterIntro(() => A2.readyP.then(() => setTimeout(firstScreens, 350)));


  const lb = $('langBtn'); if (lb) lb.addEventListener('click', () => setTimeout(badge, 0));
  // ================================================================ 7. names on hover (mouse), and Share route always in reach
  /* Laptops: resting the mouse on an icon button for a moment shows its name, in the app's language. Keyboard focus shows it
   * too. Phones have no hover, so nothing changes there. */
  const TIP = { cCompass: 'tip_compass', c3d: 'tip_3d', cBox: 'tip_box', cLayers: 'tip_layers', cNight: 'tip_night', cLoc: 'tip_loc', cRep: 'repT', cMon: 'm_layer', cShare: 'share',
    modeOrb: 'tip_mode', addOrb: 'tip_add', roleBtn: 'roleT', langBtn: 'tip_lang', guideBtn: 'tip_guide', recenter: 'recenter', swap: 'tip_swap' };
  const tipEl = document.createElement('div'); tipEl.id = 'fxTip'; tipEl.setAttribute('role', 'tooltip'); tipEl.hidden = true; document.body.appendChild(tipEl);
  let tipT = 0, tipFor = null; const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const iconOnly = (b) => (b.textContent || '').trim().length <= 3;
  function tipText(b) { const k = TIP[b.id]; const t = k && window.ATHAR_T[S.lang][k] ? T(k) : b.getAttribute('aria-label') || b.getAttribute('title') || ''; return t.trim(); }
  function showTip(b) { const t = tipText(b); if (!t) return; tipEl.textContent = t; tipEl.dir = ar() ? 'rtl' : 'ltr'; tipEl.hidden = false; const r = b.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    let x, y; if (r.left > innerWidth * 0.6) { x = r.left - w - 10; y = r.top + r.height / 2 - h / 2; } else if (r.top > innerHeight * 0.6) { x = r.left + r.width / 2 - w / 2; y = r.top - h - 10; } else { x = r.right + 10; y = r.top + r.height / 2 - h / 2; }
    tipEl.style.left = Math.max(6, Math.min(innerWidth - w - 6, x)) + 'px'; tipEl.style.top = Math.max(6, Math.min(innerHeight - h - 6, y)) + 'px'; tipFor = b; }
  const hideTip = () => { clearTimeout(tipT); tipEl.hidden = true; tipFor = null; };
  const tipTarget = (e) => { const b = e.target && e.target.closest && e.target.closest('button, [role=button]'); return b && (TIP[b.id] || (iconOnly(b) && (b.getAttribute('aria-label') || b.getAttribute('title')))) ? b : null; };
  document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse' || !fine.matches) return; const b = tipTarget(e); if (!b || b === tipFor) return; hideTip(); tipT = setTimeout(() => showTip(b), 450); });
  document.addEventListener('pointerout', (e) => { const b = tipTarget(e); if (b && !b.contains(e.relatedTarget)) hideTip(); });
  document.addEventListener('focusin', (e) => { const b = tipTarget(e); if (b && b.matches(':focus-visible')) showTip(b); });
  ['focusout', 'pointerdown', 'scroll', 'keydown', 'wheel'].forEach((ev) => document.addEventListener(ev, hideTip, { capture: true, passive: true }));

  /* Share route: a button in the right-hand column whenever a route is on the map (not during a trip). If detours still
   * wait for a decision, it says so and opens the card, so followers only ever get the route the leader approved. */
  const so = document.createElement('button'); so.id = 'cShare'; so.className = 'orb glass'; so.hidden = true;
  so.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5.500" r="2.600" fill="none" stroke="currentColor" stroke-width="2.200"/><circle cx="6" cy="12" r="2.600" fill="none" stroke="currentColor" stroke-width="2.200"/><circle cx="18" cy="18.500" r="2.600" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M8.300 10.800l7.400-4.100M8.300 13.200l7.400 4.100" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>';
  $('ctl').insertBefore(so, orb);
  function shareOrb() { const p = A2.cur(), c = $('card'); so.hidden = !p || !c || c.hidden || !!S.trip; so.setAttribute('aria-label', T('share')); }
  so.onclick = () => { const p = A2.cur(); if (!p) return shareOrb(); if (A2.pending && A2.pending(p)) { toast(T('shareFirst')); S.min = false; A2.card(); return; } shareSheet(); };
  new MutationObserver(shareOrb).observe($('card'), { attributes: true, attributeFilter: ['hidden', 'class'] }); shareOrb();
  if (lb) lb.addEventListener('click', () => setTimeout(shareOrb, 0));

  window.ATHAR_FX = { holdBack, afterUse, mapCheck, terrainOf, shareSheet, onReport, onCard, roleSheet, followSheet, langSheet, newReport, listReports, routeCode, decPart };
  addEventListener('hashchange', openShared); load(); openShared(); if (!navigator.onLine) document.body.classList.add('offline');
})();
